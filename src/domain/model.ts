// Entités du domaine — aucun import technique

export interface Conversation {
  id: number
  title: string
  createdAt: string
  messageCount?: number
}

export interface Message {
  id: number
  conversationId: number
  role: 'user' | 'assistant' | 'system' | 'tool'
  content: string
  createdAt: string
}

export interface Chunk {
  source: string
  section: string
  position: number
  content: string
}

export interface StoredChunk extends Chunk {
  id: number
  embedding: number[]
}

export interface ChunkWithSimilarity extends StoredChunk {
  similarity: number
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system' | 'tool'
  content: string
  tool_calls?: ToolCall[]
}

export interface ToolCall {
  function: {
    name: string
    arguments: Record<string, unknown>
  }
}

export interface ToolDefinition {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: {
      type: 'object'
      required?: string[]
      properties: Record<string, { type: string; description?: string; default?: unknown }>
    }
  }
}

export type StreamToken =
  | { type: 'token'; value: string }
  | { type: 'done' }
  | { type: 'error'; message: string }
  | { type: 'tool_calls'; calls: ToolCall[] }
  | { type: 'tool_call'; name: string; args: unknown }
  | { type: 'tool_result'; name: string; result: unknown }
  | { type: 'sources'; sources: Array<{ source: string; section: string; similarity: number }> }
