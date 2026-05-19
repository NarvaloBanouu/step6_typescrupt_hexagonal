import type Database from 'better-sqlite3'
import type { IConversationRepository } from '../../domain/ports/IConversationRepository.js'
import type { Conversation, Message } from '../../domain/model.js'

export class SQLiteConversationRepository implements IConversationRepository {
  private readonly stmts: ReturnType<typeof this.prepareStatements>

  constructor(private readonly db: Database.Database) {
    this.stmts = this.prepareStatements()
  }

  private prepareStatements() {
    return {
      create: this.db.prepare<[string], Conversation>(
        'INSERT INTO conversations (title) VALUES (?) RETURNING *'
      ),
      list: this.db.prepare<[], Conversation>(`
        SELECT c.id, c.title, c.createdAt, COUNT(m.id) AS messageCount
        FROM conversations c
        LEFT JOIN messages m ON m.conversationId = c.id
        GROUP BY c.id ORDER BY c.createdAt DESC
      `),
      getById: this.db.prepare<[number], Conversation>(
        'SELECT * FROM conversations WHERE id = ?'
      ),
      delete: this.db.prepare<[number]>(
        'DELETE FROM conversations WHERE id = ?'
      ),
      updateTitle: this.db.prepare<[string, number]>(
        'UPDATE conversations SET title = ? WHERE id = ?'
      ),
      getMessages: this.db.prepare<[number], Message>(
        'SELECT * FROM messages WHERE conversationId = ? ORDER BY id'
      ),
      addMessage: this.db.prepare<[number, string, string], Message>(
        'INSERT INTO messages (conversationId, role, content) VALUES (?, ?, ?) RETURNING *'
      )
    }
  }

  create(title: string): Conversation {
    return this.stmts.create.get(title) as Conversation
  }

  list(): Conversation[] {
    return this.stmts.list.all() as Conversation[]
  }

  getById(id: number): Conversation | undefined {
    return this.stmts.getById.get(id) as Conversation | undefined
  }

  delete(id: number): boolean {
    return this.stmts.delete.run(id).changes > 0
  }

  updateTitle(id: number, title: string): void {
    this.stmts.updateTitle.run(title, id)
  }

  getMessages(conversationId: number): Message[] {
    return this.stmts.getMessages.all(conversationId) as Message[]
  }

  addMessage(conversationId: number, role: Message['role'], content: string): Message {
    return this.stmts.addMessage.get(conversationId, role, content) as Message
  }
}
