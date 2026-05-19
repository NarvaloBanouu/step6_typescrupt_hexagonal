import type Database from 'better-sqlite3'
import type { IChunkRepository } from '../../domain/ports/IChunkRepository.js'
import type { StoredChunk } from '../../domain/model.js'

interface RawChunkRow {
  id: number
  source: string
  section: string
  position: number
  content: string
  embedding: string  // JSON string
}

export class SQLiteChunkRepository implements IChunkRepository {
  private readonly stmts: ReturnType<typeof this.prepareStatements>

  constructor(private readonly db: Database.Database) {
    this.stmts = this.prepareStatements()
  }

  private prepareStatements() {
    return {
      insert: this.db.prepare<[string, string, number, string, string]>(
        'INSERT INTO chunks (source, section, position, content, embedding) VALUES (?, ?, ?, ?, ?)'
      ),
      getAll: this.db.prepare<[], RawChunkRow>(
        'SELECT id, source, section, position, content, embedding FROM chunks'
      ),
      count: this.db.prepare<[], { count: number }>(
        'SELECT COUNT(*) as count FROM chunks'
      ),
      clear: this.db.prepare('DELETE FROM chunks')
    }
  }

  insertChunk(source: string, section: string, position: number, content: string, embedding: number[]): void {
    this.stmts.insert.run(source, section, position, content, JSON.stringify(embedding))
  }

  getAllChunks(): StoredChunk[] {
    return (this.stmts.getAll.all() as RawChunkRow[]).map(row => ({
      ...row,
      embedding: JSON.parse(row.embedding) as number[]
    }))
  }

  countChunks(): number {
    return (this.stmts.count.get() as { count: number }).count
  }

  clearChunks(): void {
    this.stmts.clear.run()
  }
}
