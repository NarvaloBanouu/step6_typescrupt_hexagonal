import type { IConversationRepository } from '../ports/IConversationRepository.js'
import type { ILLMPort } from '../ports/ILLMPort.js'
import type { Conversation, Message, StreamToken } from '../model.js'

export class ConversationService {
  constructor(
    private readonly repo: IConversationRepository,
    private readonly llmPort: ILLMPort
  ) {}

  create(): Conversation {
    return this.repo.create('Nouvelle conversation')
  }

  list(): Conversation[] {
    return this.repo.list()
  }

  getById(id: number): Conversation | undefined {
    return this.repo.getById(id)
  }

  getMessages(id: number): Message[] {
    return this.repo.getMessages(id)
  }

  delete(id: number): boolean {
    return this.repo.delete(id)
  }

  async *sendMessage(conversationId: number, userMessage: string, signal?: AbortSignal): AsyncIterable<StreamToken> {
    const history = this.repo.getMessages(conversationId)

    if (history.length === 0) {
      this.repo.updateTitle(conversationId, userMessage.slice(0, 60))
    }

    this.repo.addMessage(conversationId, 'user', userMessage)

    const messages = this.repo
      .getMessages(conversationId)
      .map(m => ({ role: m.role, content: m.content }))

    let fullResponse = ''

    for await (const token of this.llmPort.chatStream(messages, { signal })) {
      if (token.type === 'token') fullResponse += token.value
      if (token.type === 'done') {
        this.repo.addMessage(conversationId, 'assistant', fullResponse)
      }
      yield token
    }
  }
}
