import type { IChunkRepository } from '../../domain/ports/IChunkRepository.js'
import type { StoredChunk } from '../../domain/model.js'

// Utilisé par le serveur MCP standalone (pas de SQLite partagé)
// Montre la puissance de l'architecture hexagonale : on peut swapper l'implémentation
export class InMemoryChunkRepository implements IChunkRepository {
  private chunks: StoredChunk[] = []
  private nextId = 1

  insertChunk(source: string, section: string, position: number, content: string, embedding: number[]): void {
    this.chunks.push({ id: this.nextId++, source, section, position, content, embedding })
  }

  getAllChunks(): StoredChunk[] {
    return this.chunks
  }

  countChunks(): number {
    return this.chunks.length
  }

  clearChunks(): void {
    this.chunks = []
    this.nextId = 1
  }
}
