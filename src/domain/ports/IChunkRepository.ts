import type { StoredChunk } from '../model.js'

export interface IChunkRepository {
  insertChunk(source: string, section: string, position: number, content: string, embedding: number[]): void
  getAllChunks(): StoredChunk[]
  countChunks(): number
  clearChunks(): void
}
