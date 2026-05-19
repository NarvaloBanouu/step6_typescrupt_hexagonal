import type { Chunk } from './model.js'

const CHUNK_SIZE = 500  // tokens approx (1 token ≈ 4 chars)
const OVERLAP = 50

// Reçoit du texte déjà nettoyé (sans frontmatter) — c'est l'adapter document qui gère gray-matter
export function chunkText(body: string, title: string, source: string): Chunk[] {
  const paragraphs = body.split(/\n\n+/).map(p => p.trim()).filter(Boolean)

  const chunks: Chunk[] = []
  let currentChunk = ''
  let currentSection = title
  let position = 0

  const flush = () => {
    if (currentChunk.trim()) {
      chunks.push({ source, section: currentSection, position: position++, content: currentChunk.trim() })
    }
  }

  for (const paragraph of paragraphs) {
    const headingMatch = paragraph.match(/^#{1,3}\s+(.+)/)
    if (headingMatch) currentSection = headingMatch[1]

    const approxTokens = (currentChunk + paragraph).length / 4

    if (approxTokens > CHUNK_SIZE && currentChunk) {
      flush()
      currentChunk = currentChunk.slice(-(OVERLAP * 4)) + '\n\n' + paragraph
    } else {
      currentChunk = currentChunk ? currentChunk + '\n\n' + paragraph : paragraph
    }
  }

  flush()
  return chunks
}
