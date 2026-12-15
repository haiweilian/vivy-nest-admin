import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cancel, confirm, intro, isCancel, note, outro, text } from '@clack/prompts'

interface NameForms {
  lower: string
  pascal: string
  upper: string
}

interface TextRange {
  start: number
  end: number
}

interface TextEdit {
  rel: string
  content: string
  count: number
}

interface PathRename {
  from: string
  to: string
  type: 'file' | 'directory'
}

interface ScanResult {
  edits: TextEdit[]
  renames: PathRename[]
  replacements: number
  protectedRanges: number
  skippedBinary: number
}

interface CliOptions {
  name?: string
  dryRun: boolean
  yes: boolean
}

const SOURCE_NAME = 'vivy'
const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const RENAME_SCRIPT_DIR = 'scripts/rename'
const LOCKFILE = 'pnpm-lock.yaml'
const NAME_PATTERN = /^[a-z]+$/
const CASE_PATTERN = /vivy|Vivy|VIVY/g
const HAS_SOURCE_NAME = /vivy|Vivy|VIVY/

/** 只替换源码与文档里的项目名，作者相关片段由保护规则原样保留。 */
const PROTECTED_RULES: Array<{ pattern: RegExp; accept?: (value: string) => boolean }> = [
  // 作者仓库链接整段保护：链接路径里本身就带旧项目名和目录名。
  { pattern: /https?:\/\/[^\s<>"'`)\]}]+/g, accept: (value) => value.includes('haiweilian') },
  // 作者邮箱。
  { pattern: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, accept: (value) => value.includes('haiweilian') },
]

const EXCLUDED_DIR_NAMES = new Set([
  '.git',
  '.workbuddy',
  '.cache',
  '.vitest',
  '.umi',
  '.umi-production',
  'coverage',
  'dist',
  'logs',
  'node_modules',
])

const BINARY_FILE_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.ico',
  '.webp',
  '.bmp',
  '.woff',
  '.woff2',
  '.ttf',
  '.eot',
  '.otf',
  '.mp3',
  '.mp4',
  '.mov',
  '.webm',
  '.pdf',
  '.zip',
  '.gz',
  '.tgz',
  '.tar',
  '.jar',
  '.sqlite',
  '.db',
  '.wasm',
])

function parseCliArgs(argv: string[]): CliOptions {
  const options: CliOptions = { dryRun: false, yes: false }
  for (const arg of argv) {
    if (arg === '--') continue
    if (arg === '--dry-run') options.dryRun = true
    else if (arg === '--yes' || arg === '-y') options.yes = true
    else if (arg.startsWith('-')) throw new Error(`未知参数：${arg}`)
    else if (options.name) throw new Error('只能指定一个项目名。')
    else options.name = arg
  }
  return options
}

function validateName(value: string): string | undefined {
  if (!value) return '项目名不能为空。'
  if (!NAME_PATTERN.test(value)) return '项目名只能包含小写字母 a-z，不允许大写、数字、符号、空格或中文。'
  if (value === SOURCE_NAME) return '新项目名不能与原项目名相同。'
  return undefined
}

function createNameForms(name: string): NameForms {
  return {
    lower: name,
    pascal: name[0].toUpperCase() + name.slice(1),
    upper: name.toUpperCase(),
  }
}

function mapCase(value: string, forms: NameForms): string {
  if (value === 'vivy') return forms.lower
  if (value === 'Vivy') return forms.pascal
  return forms.upper
}

function collectProtectedRanges(content: string): TextRange[] {
  const ranges: TextRange[] = []
  for (const { pattern, accept } of PROTECTED_RULES) {
    pattern.lastIndex = 0
    for (const match of content.matchAll(pattern)) {
      const value = match[0]
      if (!value || (accept && !accept(value))) continue
      const start = match.index
      ranges.push({ start, end: start + value.length })
    }
  }
  ranges.sort((a, b) => a.start - b.start)

  const merged: TextRange[] = []
  for (const range of ranges) {
    const last = merged[merged.length - 1]
    if (last && range.start <= last.end) {
      last.end = Math.max(last.end, range.end)
    } else {
      merged.push({ ...range })
    }
  }
  return merged
}

function replaceSegment(source: string, forms: NameForms): { content: string; count: number } {
  let count = 0
  const content = source.replace(CASE_PATTERN, (value) => {
    count += 1
    return mapCase(value, forms)
  })
  return { content, count }
}

function replaceFileContent(
  content: string,
  ranges: TextRange[],
  forms: NameForms
): { content: string; count: number; protectedRanges: number } {
  if (!ranges.length) {
    const replaced = replaceSegment(content, forms)
    return { ...replaced, protectedRanges: 0 }
  }

  let result = ''
  let cursor = 0
  let count = 0
  for (const { start, end } of ranges) {
    const segment = replaceSegment(content.slice(cursor, start), forms)
    result += segment.content + content.slice(start, end)
    count += segment.count
    cursor = end
  }
  const tail = replaceSegment(content.slice(cursor), forms)
  result += tail.content
  count += tail.count

  return { content: result, count, protectedRanges: ranges.length }
}

function renamePath(rel: string, forms: NameForms): string {
  return rel.replace(CASE_PATTERN, (value) => mapCase(value, forms))
}

function renameEntryName(rel: string, name: string, forms: NameForms): string {
  const parent = rel.slice(0, rel.length - name.length)
  return parent + renamePath(name, forms)
}

function isExcludedDir(rel: string, name: string): boolean {
  if (EXCLUDED_DIR_NAMES.has(name)) return true
  if (rel === RENAME_SCRIPT_DIR) return true
  if (rel === 'docs/.vitepress/cache' || rel === 'docs/.vitepress/dist') return true
  if (/^docker\/[^/]+\/(?:data|logs)$/.test(rel)) return true
  if (name === 'lib' && rel.split('/').length <= 3) return true
  return false
}

function isExcludedFile(rel: string, name: string): boolean {
  return (
    name === LOCKFILE ||
    name.endsWith('.tsbuildinfo') ||
    name.endsWith('.log') ||
    name === '.eslintcache' ||
    name === '.stylelintcache' ||
    name === '.DS_Store' ||
    // VitePress 构建临时文件可能带本机绝对路径。
    /^docs\/\.vitepress\/.+\.timestamp-[A-Za-z0-9-]+\.mjs$/.test(rel)
  )
}

function decodeText(buffer: Buffer): string | null {
  if (buffer.subarray(0, 8192).includes(0)) return null
  const content = buffer.toString('utf8')
  if (!Buffer.from(content, 'utf8').equals(buffer)) return null
  return content
}

function scanProject(root: string, forms: NameForms): ScanResult {
  const result: ScanResult = {
    edits: [],
    renames: [],
    replacements: 0,
    protectedRanges: 0,
    skippedBinary: 0,
  }

  const visit = (relDir: string) => {
    const dir = relDir ? join(root, relDir) : root
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue
      const rel = relDir ? `${relDir}/${entry.name}` : entry.name

      if (entry.isDirectory()) {
        if (isExcludedDir(rel, entry.name)) continue
        if (HAS_SOURCE_NAME.test(entry.name)) {
          result.renames.push({ from: rel, to: renameEntryName(rel, entry.name, forms), type: 'directory' })
        }
        visit(rel)
        continue
      }

      if (!entry.isFile()) continue
      if (isExcludedFile(rel, entry.name)) continue

      if (HAS_SOURCE_NAME.test(entry.name)) {
        result.renames.push({ from: rel, to: renameEntryName(rel, entry.name, forms), type: 'file' })
      }

      if (BINARY_FILE_EXTENSIONS.has(extname(entry.name).toLowerCase())) {
        result.skippedBinary += 1
        continue
      }

      const content = decodeText(readFileSync(join(root, rel)))
      if (content === null) {
        result.skippedBinary += 1
        continue
      }

      const ranges = collectProtectedRanges(content)
      const replaced = replaceFileContent(content, ranges, forms)
      result.protectedRanges += replaced.protectedRanges
      if (replaced.content !== content) {
        result.replacements += replaced.count
        result.edits.push({ rel, content: replaced.content, count: replaced.count })
      }
    }
  }

  visit('')

  // 必须自底向上重命名：先改深层路径，再改父目录。
  result.renames.sort((a, b) => {
    const depthDiff = b.from.split('/').length - a.from.split('/').length
    return depthDiff || a.from.localeCompare(b.from)
  })

  return result
}

function assertNoConflicts(root: string, renames: PathRename[]): void {
  for (const { from, to } of renames) {
    if (from === to) continue
    if (existsSync(join(root, to))) {
      throw new Error(`目标路径已存在，无法重命名：${from} → ${to}`)
    }
  }
}

function applyScan(root: string, scan: ScanResult): void {
  for (const edit of scan.edits) {
    writeFileSync(join(root, edit.rel), edit.content, 'utf8')
  }
  for (const rename of scan.renames) {
    renameSync(join(root, rename.from), join(root, rename.to))
  }
  const lockfile = join(root, LOCKFILE)
  if (existsSync(lockfile)) rmSync(lockfile)
}

function buildSummary(forms: NameForms, scan: ScanResult): string {
  const lines = [
    `新项目名：${forms.lower}（vivy → ${forms.lower}，Vivy → ${forms.pascal}，VIVY → ${forms.upper}）`,
    `文本文件修改：${scan.edits.length} 个，共 ${scan.replacements} 处替换`,
    `路径重命名：${scan.renames.length} 项`,
    `作者保护片段：${scan.protectedRanges} 处原样保留`,
    `跳过二进制文件：${scan.skippedBinary} 个`,
  ]
  if (existsSync(join(ROOT, LOCKFILE))) {
    lines.push(`删除锁文件：${LOCKFILE}（依赖需重新安装生成）`)
  }
  if (scan.renames.length) {
    lines.push('', '路径重命名清单：')
    for (const { from, to } of scan.renames) {
      lines.push(`  ${from} → ${to}`)
    }
  }
  return lines.join('\n')
}

async function main(): Promise<void> {
  const options = parseCliArgs(process.argv.slice(2))
  if (options.name) {
    const invalid = validateName(options.name)
    if (invalid) throw new Error(invalid)
  }

  const canPrompt = Boolean(process.stdin.isTTY && process.stdout.isTTY)
  const needsPrompt = !options.name || (!options.dryRun && !options.yes)
  if (needsPrompt && !canPrompt) {
    throw new Error('请在交互式终端运行，或直接传入项目名并配合 --dry-run / --yes 使用。')
  }

  intro('项目更名')

  let name = options.name
  if (!name) {
    const answer = await text({
      message: '请输入新的项目名（仅允许小写字母 a-z）',
      placeholder: '例如 acme',
      validate: (value) => validateName(value),
    })
    if (isCancel(answer)) {
      cancel('已取消')
      return
    }
    name = answer
  }
  const invalid = validateName(name)
  if (invalid) throw new Error(invalid)

  const forms = createNameForms(name)
  const scan = scanProject(ROOT, forms)

  note(buildSummary(forms, scan), '预览')

  if (options.dryRun) {
    outro('预览完成，未修改任何文件。')
    return
  }

  if (!options.yes) {
    const confirmed = await confirm({
      message: `确认把项目名从 ${SOURCE_NAME} 改为 ${forms.lower}？`,
      initialValue: false,
    })
    if (isCancel(confirmed) || !confirmed) {
      cancel('已取消')
      return
    }
  }

  assertNoConflicts(ROOT, scan.renames)
  applyScan(ROOT, scan)

  note(
    [
      `已修改 ${scan.edits.length} 个文本文件、重命名 ${scan.renames.length} 个路径。`,
      `${LOCKFILE} 已删除，node_modules 中的 workspace 链接已失效，请重新安装依赖后验证：`,
      '  find . -name node_modules -type d -prune -exec rm -rf {} +',
      '  pnpm install',
      '  pnpm build:common',
      '  pnpm build',
      '',
      `工具目录 ${RENAME_SCRIPT_DIR} 未参与替换，如不再需要可自行删除。`,
    ].join('\n'),
    '下一步'
  )
  outro(`已完成：${SOURCE_NAME} → ${forms.lower}`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
