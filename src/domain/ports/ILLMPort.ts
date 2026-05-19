import type { ChatMessage, StreamToken, ToolDefinition } from '../model.js'

export interface ChatOptions {
  tools?: ToolDefinition[]
  signal?: AbortSignal
}

export interface ILLMPort {
  chat(messages: ChatMessage[], options?: ChatOptions): Promise<string>
  chatStream(messages: ChatMessage[], options?: ChatOptions): AsyncIterable<StreamToken>
}
