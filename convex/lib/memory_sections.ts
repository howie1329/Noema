import { v } from "convex/values"
import type { Doc } from "../_generated/dataModel"
import { MODEL } from "./embedding_config"

export const version = MODEL + ":memory-1"
export function key(doc: Doc<"memoryDocuments">) {
  return version + ":" + doc._id + ":" + doc.revision
}
export const job = {
  documentId: v.id("memoryDocuments"),
  revision: v.number(),
  generation: v.number(),
}
export type Passage = { start: number; end: number; heading: string }

// Approximate 250 English tokens. Keep short adjacent blocks together to
// bound index size even for a document made entirely of one-line bullets.
export function sections(body: string) {
  const parts: Passage[] = []
  const headings: string[] = []
  let start = 0,
    heading = ""
  function flush(end: number) {
    if (body.slice(start, end).trim()) parts.push({ start, end, heading })
    start = end
  }
  for (const match of body.matchAll(/^#{1,6} .*$|\n\s*\n/gimu)) {
    const pos = match.index
    while (pos - start > 1200) split()
    if (pos - start >= 400) {
      flush(pos)
      heading = headings.filter(Boolean).join(" / ")
    }
    if (match[0].startsWith("#")) {
      const depth = match[0].indexOf(" ")
      headings.length = depth - 1
      headings.push(
        match[0]
          .slice(depth + 1)
          .trim()
          .slice(0, 100)
      )
      if (!body.slice(start, pos).trim())
        heading = headings.filter(Boolean).join(" / ")
    }
  }
  function split() {
    const window = body.slice(start, start + 1000)
    const stop = Math.max(window.lastIndexOf(". "), window.lastIndexOf("\n"))
    let size = stop >= 500 ? stop + 1 : 1000
    if (/[\uDC00-\uDFFF]/.test(body[start + size]!)) size++
    flush(start + size)
    heading = headings.filter(Boolean).join(" / ")
  }
  while (body.length - start > 1200) split()
  flush(body.length)
  return parts
}
