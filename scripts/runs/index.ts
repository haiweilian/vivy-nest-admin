import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { constants } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cancel, isCancel, select } from '@clack/prompts'

interface Workspace {
  name: string
  path: string
}

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const [script, ...scriptArgs] = process.argv.slice(2)
const pnpm = process.env.npm_execpath || 'pnpm'
const [command, ...commandArgs] = /\.[cm]?js$/.test(pnpm) ? [process.execPath, pnpm] : [pnpm]
const excludedPackages = ['docs', '@vivy/template']

try {
  if (!script) throw new Error('请指定要运行的脚本。')

  const workspaces: Workspace[] = JSON.parse(
    execFileSync(command, [...commandArgs, 'list', '--recursive', '--depth=-1', '--json'], {
      cwd: root,
      encoding: 'utf8',
    })
  )
  const options = workspaces
    .filter(({ name, path }) => {
      if (path === root || excludedPackages.includes(name)) return false
      const { scripts }: { scripts?: Record<string, string> } = JSON.parse(
        readFileSync(join(path, 'package.json'), 'utf8')
      )
      return typeof scripts?.[script] === 'string'
    })
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ name, path }) => ({ label: name, value: path }))

  if (!options.length) throw new Error(`没有可运行 ${script} 脚本的子包。`)
  if (options.length > 1 && (!process.stdin.isTTY || !process.stdout.isTTY)) {
    throw new Error(`请在交互式终端选择子包，或运行 pnpm --filter <包名> run ${script}。`)
  }

  const cwd =
    options.length === 1
      ? options[0].value
      : await select({
          message: `选择要运行 ${script} 的子包`,
          options: [...options, { label: '全部 (all)', value: root }],
        })

  if (isCancel(cwd)) {
    cancel('已取消')
  } else {
    const parallelArgs = cwd === root ? ['--parallel', ...options.flatMap(({ label }) => ['--filter', label])] : []
    const args = [...commandArgs, ...parallelArgs, 'run', script, ...scriptArgs]
    const { error, status, signal } = spawnSync(command, args, {
      cwd,
      stdio: 'inherit',
    })
    if (error) throw error
    process.exitCode = status ?? (signal ? 128 + constants.signals[signal] : 1)
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
