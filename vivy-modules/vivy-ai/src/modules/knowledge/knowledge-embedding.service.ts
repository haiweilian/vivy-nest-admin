import { resolve } from 'node:path'
import type { FeatureExtractionPipeline } from '@huggingface/transformers'
import { Injectable } from '@nestjs/common'
import type { OnApplicationShutdown } from '@nestjs/common'

const MODEL = 'Xenova/bge-large-zh-v1.5'
const QUERY_PREFIX = '为这个句子生成表示以用于检索相关文章：'
const BATCH_SIZE = 8

/** 用本地 BGE 模型生成归一化向量。 */
@Injectable()
export class KnowledgeEmbeddingService implements OnApplicationShutdown {
  private extractor?: Promise<FeatureExtractionPipeline>

  /** 分批编码文本，保持输入顺序。 */
  async embedTexts(texts: string[]): Promise<number[][]> {
    if (!texts.length) return []
    if (texts.some((text) => !text.trim())) throw new Error('文档片段不能为空')

    const vectors: number[][] = []
    for (let offset = 0; offset < texts.length; offset += BATCH_SIZE) {
      const batch = texts.slice(offset, offset + BATCH_SIZE)
      vectors.push(...(await this.embed(batch)))
    }
    return vectors
  }

  /** 仅对查询文本添加检索指令。 */
  async embedQuery(query: string): Promise<number[]> {
    if (!query.trim()) throw new Error('查询内容不能为空')
    const [vector] = await this.embed([QUERY_PREFIX + query.trim()])
    return vector
  }

  /** 为一批文本生成归一化的 1024 维向量。 */
  private async embed(texts: string[]): Promise<number[][]> {
    this.extractor ??= this.loadModel().catch((error: unknown) => {
      this.extractor = undefined
      throw error
    })
    const extractor = await this.extractor
    if (texts.some((text) => extractor.tokenizer.encode(text).length > 512)) {
      throw new Error('嵌入文本超过模型的 512 token 上限')
    }
    const output = await extractor(texts, { pooling: 'cls', normalize: true })
    if (output.dims[1] !== 1024) throw new Error('嵌入模型输出维度应为 1024')
    return output.tolist()
  }

  /** 首次使用时下载模型，后续从启动目录的缓存加载。 */
  private async loadModel() {
    const { pipeline } = await import('@huggingface/transformers')
    return pipeline('feature-extraction', MODEL, {
      device: 'cpu',
      dtype: 'q8',
      cache_dir: resolve('.cache/huggingface'),
      revision: 'a48549b3259a6165364f226599cd91f39923d5d5',
    })
  }

  async onApplicationShutdown() {
    const extractor = await this.extractor
    await extractor?.dispose()
  }
}
