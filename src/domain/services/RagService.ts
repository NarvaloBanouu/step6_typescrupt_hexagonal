import type { IChunkRepository } from '../ports/IChunkRepository.js'
import type { IEmbeddingPort } from '../ports/IEmbeddingPort.js'
import type { ILLMPort } from '../ports/ILLMPort.js'
import type { IDocumentPort } from '../ports/IDocumentPort.js'
import type { ChunkWithSimilarity, StreamToken } from '../model.js'
import { chunkText } from '../chunker.js'

const MIN_SIMILARITY = 0.65

const RAG_SYSTEM_PROMPT = `Tu es un assistant qui répond UNIQUEMENT à partir du contexte ci-dessous.
Si le contexte ne contient pas la réponse, réponds exactement : "Je ne trouve pas l'information dans mes documents."
Cite tes sources entre crochets, format [fichier.md§section].`

export class RagService {
  constructor(
    private readonly chunkRepo: IChunkRepository,
    private readonly embeddingPort: IEmbeddingPort,
    private readonly llmPort: ILLMPort,
    private readonly documentPort: IDocumentPort
  ) {}

  async indexDocuments(): Promise<{ files: number; chunks: number }> {
    const documents = await this.documentPort.loadDocuments()
    this.chunkRepo.clearChunks()

    let totalChunks = 0
    for (const doc of documents) {
      const chunks = chunkText(doc.body, doc.title, doc.source)
      for (const chunk of chunks) {
        const embedding = await this.embeddingPort.getEmbedding(chunk.content)
        this.chunkRepo.insertChunk(chunk.source, chunk.section, chunk.position, chunk.content, embedding)
        totalChunks++
      }
    }

    return { files: documents.length, chunks: totalChunks }
  }

  async retrieve(query: string, k = 4): Promise<ChunkWithSimilarity[]> {
    const queryEmbedding = await this.embeddingPort.getEmbedding(query)
    const allChunks = this.chunkRepo.getAllChunks()

    return allChunks
      .map(chunk => ({ ...chunk, similarity: cosineSimilarity(queryEmbedding, chunk.embedding) }))
      .filter(c => c.similarity >= MIN_SIMILARITY)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, k)
  }

  async *ragChatStream(message: string, signal?: AbortSignal): AsyncIterable<StreamToken> {
    const chunks = await this.retrieve(message)

    if (chunks.length === 0) {
      yield { type: 'token', value: "Je ne trouve pas l'information dans mes documents." }
      yield { type: 'done' }
      return
    }

    const contextBlock = chunks
      .map(c => `[${c.source}§${c.section}]\n${c.content}`)
      .join('\n\n---\n\n')

    yield {
      type: 'sources',
      sources: chunks.map(c => ({
        source: c.source,
        section: c.section,
        similarity: Math.round(c.similarity * 1000) / 1000
      }))
    }

    yield* this.llmPort.chatStream(
      [
        { role: 'system', content: `${RAG_SYSTEM_PROMPT}\n\nContexte :\n${contextBlock}` },
        { role: 'user', content: message }
      ],
      { signal }
    )
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0, normA = 0, normB = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    normA += a[i] * a[i]
    normB += b[i] * b[i]
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}
