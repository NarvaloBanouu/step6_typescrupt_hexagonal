import type { ToolDefinition } from '../model.js'

export interface IToolPort {
  getDefinitions(): ToolDefinition[]
  execute(name: string, args: unknown): Promise<string>
}
