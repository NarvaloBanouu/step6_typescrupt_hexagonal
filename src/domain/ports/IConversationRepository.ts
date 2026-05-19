import type { Conversation, Message } from '../model.js'

export interface IConversationRepository {
  create(title: string): Conversation
  list(): Conversation[]
  getById(id: number): Conversation | undefined
  delete(id: number): boolean
  updateTitle(id: number, title: string): void
  getMessages(conversationId: number): Message[]
  addMessage(conversationId: number, role: Message['role'], content: string): Message
}
