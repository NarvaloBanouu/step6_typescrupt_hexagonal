import fp from 'fastify-plugin'
import type { FastifyInstance } from 'fastify'
import Database from 'better-sqlite3'
import { join } from 'node:path'
import { SQLiteConversationRepository } from '../../db/SQLiteConversationRepository.js'
import { SQLiteChunkRepository } from '../../db/SQLiteChunkRepository.js'
import { OllamaAdapter } from '../../llm/OllamaAdapter.js'
import { FileSystemDocumentLoader } from '../../document/FileSystemDocumentLoader.js'
import { ToolRegistry } from '../../tools/ToolRegistry.js'
import { RagService } from '../../../domain/services/RagService.js'
import { ConversationService } from '../../../domain/services/ConversationService.js'
import { AgentService } from '../../../domain/services/AgentService.js'

// Extension du type FastifyInstance — visible dans toute l'app grâce à fp()
declare module 'fastify' {
  interface FastifyInstance {
    ragService: RagService
    conversationService: ConversationService
    agentService: AgentService
    llmPort: OllamaAdapter
  }
}

async function servicesPlugin(app: FastifyInstance) {
  const DB_PATH    = process.env.DB_PATH    ?? join(process.cwd(), 'data.db')
  const DOCS_DIR   = join(process.cwd(), 'docs')
  const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://localhost:11434'
  const MODEL      = process.env.OLLAMA_MODEL ?? 'llama3.2'
  const EMBED_MODEL = process.env.EMBED_MODEL ?? 'nomic-embed-text'

  // ── Infrastructure (SQLite) ───────────────────────────────────────────────
  const db = new Database(DB_PATH)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  db.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      title     TEXT    NOT NULL,
      createdAt TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
    );
    CREATE TABLE IF NOT EXISTS messages (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      conversationId INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      role           TEXT    NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool')),
      content        TEXT    NOT NULL,
      createdAt      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
    );
    CREATE TABLE IF NOT EXISTS chunks (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      source    TEXT    NOT NULL,
      section   TEXT    NOT NULL,
      position  INTEGER NOT NULL,
      content   TEXT    NOT NULL,
      embedding TEXT    NOT NULL
    );
  `)

  app.addHook('onClose', () => db.close())

  // ── Adapters ──────────────────────────────────────────────────────────────
  const ollamaAdapter  = new OllamaAdapter(OLLAMA_URL, MODEL, EMBED_MODEL)
  const convRepo       = new SQLiteConversationRepository(db)
  const chunkRepo      = new SQLiteChunkRepository(db)
  const documentLoader = new FileSystemDocumentLoader(DOCS_DIR)
  const toolRegistry   = new ToolRegistry(DOCS_DIR)

  // ── Domain services ───────────────────────────────────────────────────────
  const ragService          = new RagService(chunkRepo, ollamaAdapter, ollamaAdapter, documentLoader)
  const conversationService = new ConversationService(convRepo, ollamaAdapter)
  const agentService        = new AgentService(ollamaAdapter, toolRegistry)

  app.decorate('ragService', ragService)
  app.decorate('conversationService', conversationService)
  app.decorate('agentService', agentService)
  app.decorate('llmPort', ollamaAdapter)

  // ── Auto-indexation au démarrage si la collection est vide ───────────────
  app.addHook('onReady', async () => {
    if (chunkRepo.countChunks() === 0) {
      app.log.info('RAG: aucun chunk en base, indexation des documents...')
      try {
        const { files, chunks } = await ragService.indexDocuments()
        app.log.info(`RAG: ${chunks} chunks indexés depuis ${files} fichiers`)
      } catch (err) {
        app.log.warn({ err: (err as Error).message }, 'RAG: indexation échouée (docs vides ou Ollama indisponible)')
      }
    } else {
      app.log.info(`RAG: ${chunkRepo.countChunks()} chunks déjà indexés`)
    }
  })
}

export default fp(servicesPlugin, { name: 'services' })
