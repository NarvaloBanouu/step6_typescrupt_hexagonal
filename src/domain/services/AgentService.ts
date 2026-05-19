import type { ILLMPort } from '../ports/ILLMPort.js'
import type { IToolPort } from '../ports/IToolPort.js'
import type { ChatMessage, ToolCall, StreamToken } from '../model.js'

const MAX_ITERATIONS = 5

export class AgentService {
  constructor(
    private readonly llmPort: ILLMPort,
    private readonly toolPort: IToolPort
  ) {}

  async *run(userMessage: string, signal?: AbortSignal): AsyncIterable<StreamToken> {
    const messages: ChatMessage[] = [{ role: 'user', content: userMessage }]

    for (let i = 0; i < MAX_ITERATIONS; i++) {
      let assistantContent = ''
      let pendingToolCalls: ToolCall[] = []

      for await (const event of this.llmPort.chatStream(messages, {
        tools: this.toolPort.getDefinitions(),
        signal
      })) {
        if (event.type === 'token') {
          assistantContent += event.value
          yield event
        } else if (event.type === 'tool_calls') {
          pendingToolCalls = event.calls
        } else if (event.type === 'error') {
          yield event
          return
        }
        // 'done' est géré après la boucle
      }

      messages.push({
        role: 'assistant',
        content: assistantContent,
        ...(pendingToolCalls.length ? { tool_calls: pendingToolCalls } : {})
      })

      if (pendingToolCalls.length === 0) {
        yield { type: 'done' }
        return
      }

      for (const tc of pendingToolCalls) {
        yield { type: 'tool_call', name: tc.function.name, args: tc.function.arguments }

        let result: string
        try {
          result = await this.toolPort.execute(tc.function.name, tc.function.arguments)
        } catch (err) {
          result = `Erreur: ${err instanceof Error ? err.message : String(err)}`
        }

        yield { type: 'tool_result', name: tc.function.name, result }
        messages.push({ role: 'tool', content: result })
      }
    }
  }
}
