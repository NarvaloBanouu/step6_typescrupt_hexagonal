/**
 * Serveur MCP standalone (stdio) — architecture hexagonale
 *
 * Utilise InMemoryChunkRepository pour le RAG (pas de SQLite partagé).
 * Démontre le swap d'implémentation : même RagService, storage différent.
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema
} from '@modelcontextprotocol/sdk/types.js'
import { readdir, readFile } from 'node:fs/promises'
import { join, extname } from 'node:path'
import { OllamaAdapter } from '../llm/OllamaAdapter.js'
import { FileSystemDocumentLoader } from '../document/FileSystemDocumentLoader.js'
import { InMemoryChunkRepository } from '../db/InMemoryChunkRepository.js'
import { ToolRegistry } from '../tools/ToolRegistry.js'
import { RagService } from '../../domain/services/RagService.js'

const DOCS_DIR    = join(process.cwd(), 'docs')
const OLLAMA_URL  = process.env.OLLAMA_URL  ?? 'http://localhost:11434'
const MODEL       = process.env.OLLAMA_MODEL ?? 'llama3.2'
const EMBED_MODEL = process.env.EMBED_MODEL  ?? 'nomic-embed-text'

// ── Composition du domaine avec des adapters in-memory ────────────────────────
const ollamaAdapter  = new OllamaAdapter(OLLAMA_URL, MODEL, EMBED_MODEL)
const chunkRepo      = new InMemoryChunkRepository()
const documentLoader = new FileSystemDocumentLoader(DOCS_DIR)
const toolRegistry   = new ToolRegistry(DOCS_DIR)
const ragService     = new RagService(chunkRepo, ollamaAdapter, ollamaAdapter, documentLoader)

// ── Définitions MCP des tools ─────────────────────────────────────────────────
const MCP_TOOLS = [
  ...toolRegistry.getDefinitions().map(d => ({
    name: d.function.name,
    description: d.function.description,
    inputSchema: d.function.parameters
  })),
  {
    name: 'search_docs',
    description: 'Recherche les passages les plus pertinents dans la documentation Markdown.',
    inputSchema: {
      type: 'object' as const,
      required: ['query'],
      properties: {
        query: { type: 'string', description: 'Question ou sujet à rechercher' },
        k: { type: 'number', description: 'Nombre de résultats (défaut: 3)', default: 3 }
      }
    }
  }
]

// ── Serveur MCP ───────────────────────────────────────────────────────────────
const server = new Server(
  { name: 'mongpt', version: '1.0.0' },
  { capabilities: { tools: {}, resources: {} } }
)

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: MCP_TOOLS }))

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params
  process.stderr.write(`[MCP] tool_call: ${name} ${JSON.stringify(args)}\n`)

  try {
    let result: string

    if (name === 'search_docs') {
      const { query, k = 3 } = args as { query: string; k?: number }
      const chunks = await ragService.retrieve(query, k)
      result = chunks.length === 0
        ? 'Aucun document pertinent trouvé.'
        : chunks.map(r => `[${r.source}§${r.section}] (${r.similarity})\n${r.content}`).join('\n\n---\n\n')
    } else {
      result = await toolRegistry.execute(name, args)
    }

    process.stderr.write(`[MCP] tool_result: ${result.slice(0, 100)}\n`)
    return { content: [{ type: 'text', text: result }], isError: false }
  } catch (err) {
    const msg = (err as Error).message
    process.stderr.write(`[MCP] tool_error: ${msg}\n`)
    return { content: [{ type: 'text', text: `Erreur: ${msg}` }], isError: true }
  }
})

server.setRequestHandler(ListResourcesRequestSchema, async () => {
  const files = await readdir(DOCS_DIR, { recursive: true })
  const resources = files
    .filter(f => extname(f) === '.md')
    .map(f => ({
      uri: `docs://${f}`,
      name: f,
      description: `Document Markdown: ${f}`,
      mimeType: 'text/markdown'
    }))
  return { resources }
})

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const filename = request.params.uri.replace('docs://', '')
  const content = await readFile(join(DOCS_DIR, filename), 'utf8')
  return { contents: [{ uri: request.params.uri, mimeType: 'text/markdown', text: content }] }
})

// ── Démarrage : indexation puis connexion stdio ───────────────────────────────
process.stderr.write('[MCP] Indexation des documents...\n')
try {
  const { files, chunks } = await ragService.indexDocuments()
  process.stderr.write(`[MCP] ${chunks} chunks indexés depuis ${files} fichiers\n`)
} catch (err) {
  process.stderr.write(`[MCP] Indexation échouée (Ollama indisponible ?): ${(err as Error).message}\n`)
}

const transport = new StdioServerTransport()
await server.connect(transport)
process.stderr.write('[MCP] Serveur mongpt démarré — en attente sur stdin\n')
