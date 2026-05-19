import type { ILLMPort, ChatOptions } from '../../domain/ports/ILLMPort.js'
import type { IEmbeddingPort } from '../../domain/ports/IEmbeddingPort.js'
import type { ChatMessage, StreamToken, ToolCall } from '../../domain/model.js'

// Un seul adapter pour Ollama qui implémente les deux ports (même système externe)
export class OllamaAdapter implements ILLMPort, IEmbeddingPort {
  constructor(
    private readonly baseUrl: string,
    private readonly model: string,
    private readonly embedModel: string
  ) {}

  async chat(messages: ChatMessage[], options?: ChatOptions): Promise<string> {
    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: options?.signal,
      body: JSON.stringify({ model: this.model, messages, stream: false })
    })
    if (!res.ok) throw new Error(`Ollama error: ${res.status}`)
    const data = await res.json() as { message: { content: string } }
    return data.message.content
  }

  async *chatStream(messages: ChatMessage[], options?: ChatOptions): AsyncIterable<StreamToken> {
    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: options?.signal,
      body: JSON.stringify({
        model: this.model,
        messages,
        tools: options?.tools,
        stream: true
      })
    })

    if (!res.ok) {
      const text = await res.text()
      yield { type: 'error', message: `Ollama error ${res.status}: ${text}` }
      return
    }

    if (!res.body) {
      yield { type: 'error', message: 'Ollama: no response body' }
      return
    }

    const toolCalls: ToolCall[] = []

    try {
      for await (const chunk of res.body) {
        const lines = Buffer.from(chunk as Uint8Array).toString('utf8').split('\n').filter(Boolean)
        for (const line of lines) {
          const parsed = JSON.parse(line) as {
            message?: { content?: string; tool_calls?: ToolCall[] }
            done?: boolean
          }

          if (parsed.message?.content) {
            yield { type: 'token', value: parsed.message.content }
          }

          if (parsed.message?.tool_calls?.length) {
            toolCalls.push(...parsed.message.tool_calls)
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        yield { type: 'error', message: (err as Error).message }
        return
      }
      return
    }

    if (toolCalls.length > 0) {
      yield { type: 'tool_calls', calls: toolCalls }
    }
    yield { type: 'done' }
  }

  async getEmbedding(text: string): Promise<number[]> {
    const res = await fetch(`${this.baseUrl}/api/embeddings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: this.embedModel, prompt: text })
    })
    if (!res.ok) throw new Error(`Ollama embeddings error: ${res.status}`)
    const data = await res.json() as { embedding: number[] }
    return data.embedding
  }
}
