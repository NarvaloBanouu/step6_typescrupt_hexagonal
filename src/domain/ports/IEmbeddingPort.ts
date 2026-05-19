export interface IEmbeddingPort {
  getEmbedding(text: string): Promise<number[]>
}
