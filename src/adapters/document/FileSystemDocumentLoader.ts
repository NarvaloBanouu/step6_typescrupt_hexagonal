import { readFile, readdir } from 'node:fs/promises'
import { join, extname } from 'node:path'
import matter from 'gray-matter'
import type { IDocumentPort, RawDocument } from '../../domain/ports/IDocumentPort.js'

// gray-matter vit ici, pas dans le domain — l'adapter isole la dépendance technique
export class FileSystemDocumentLoader implements IDocumentPort {
  constructor(private readonly docsDir: string) {}

  async loadDocuments(): Promise<RawDocument[]> {
    const files = await readdir(this.docsDir, { recursive: true })
    const markdownFiles = files.filter(f => extname(f) === '.md')

    const documents: RawDocument[] = []
    for (const file of markdownFiles) {
      const raw = await readFile(join(this.docsDir, file), 'utf8')
      const { data: frontmatter, content: body } = matter(raw)
      documents.push({
        source: file,
        body,
        title: (frontmatter.title as string | undefined) ?? file
      })
    }
    return documents
  }
}
