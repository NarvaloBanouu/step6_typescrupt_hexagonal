export interface RawDocument {
  source: string  // nom du fichier (ex: "paris.md")
  body: string    // texte brut sans frontmatter
  title: string   // titre issu du frontmatter ou du nom du fichier
}

export interface IDocumentPort {
  loadDocuments(): Promise<RawDocument[]>
}
