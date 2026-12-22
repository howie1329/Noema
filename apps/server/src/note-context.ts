import type { NoteDoc } from "./convex.js"
import { countTokens } from "./token-budget.js"

export type Passage = {
  index: number
  start: number
  end: number
  markdown: string
  tokens: number
  heading?: string
}

// Preserve source offsets even when a single block exceeds the passage limit.
export function splitNote(body: string, limit = 2000) {
  const passages: Passage[] = []
  let start = 0
  let heading: string | undefined
  function emit(end: number) {
    if (end <= start) return
    const markdown = body.slice(start, end)
    const tokens = countTokens(markdown)
    if (tokens > limit) {
      let mid = Math.floor((start + end) / 2)
      if (/[\uDC00-\uDFFF]/.test(body[mid]!)) mid++
      if (mid === end) throw new Error("Passage limit too small")
      emit(mid)
      emit(end)
      return
    }
    passages.push({
      index: passages.length,
      start,
      end,
      markdown,
      tokens,
      heading,
    })
    start = end
  }

  let fence = ""
  let size = 0
  let blockStart = 0
  for (const match of body.matchAll(/[^\n]+\n?|\n/g)) {
    const line = match[0]
    if (!line) continue
    const pos = match.index
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    const title = !fence && /^#{1,6}\s+(.+)/.exec(line)?.[1]
    if (title) {
      emit(pos)
      heading = title.slice(0, 160)
      blockStart = pos
      size = 0
    }
    if (marker) {
      if (!fence) fence = marker
      else if (marker.startsWith(fence)) fence = ""
    }
    const cost = countTokens(line)
    if (size + cost > limit) {
      emit(blockStart > start ? blockStart : pos)
      size = countTokens(body.slice(start, pos))
      if (size + cost > limit) {
        emit(pos)
        size = 0
      }
    }
    size += cost
    if (!fence && !line.trim()) blockStart = pos + line.length
  }
  emit(body.length)
  return passages
}

function plain(s: string) {
  return s
    .toLowerCase()
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

export function createNoteReader(note: Pick<NoteDoc, "_id" | "title" | "body" | "bodyRevision">) {
  const passages = splitNote(note.body)
  const total = passages.reduce((n, p) => n + p.tokens, 0)
  const meta = {
    id: note._id,
    title: note.title,
    revision: note.bodyRevision ?? 0,
    totalPassages: passages.length,
  }
  const text = passages.map((p) => plain(p.markdown))

  function search(query: string) {
    const phrase = plain(query)
    if (!phrase) return []
    const words = [...new Set(phrase.match(/[\p{L}\p{N}]+/gu) ?? [])]
      .filter(
        (w) =>
          w.length > 2 &&
          !/^(the|this|that|and|what|where|note|was|for|from|with|are)$/.test(
            w,
          ),
      )
      .slice(0, 32)
    return passages
      .map(({ index, heading }) => {
        const content = text[index]!
        const title = plain(heading ?? "")
        let score = content.includes(phrase) ? 1000 : 0
        for (const word of words)
          score +=
            (content.includes(word) ? 2 : 0) + (title.includes(word) ? 3 : 0)
        return { index, score }
      })
      .filter((p) => p.score)
      .sort((a, b) => b.score - a.score)
      .map((p) => p.index)
  }

  function pick(indices: number[], budget: number) {
    const result = []
    for (const index of new Set(indices)) {
      const p = passages[index]
      if (!p) continue
      const part = { index, markdown: p.markdown }
      const cost = countTokens(JSON.stringify(part))
      if (cost > budget) break
      result.push(part)
      budget -= cost
    }
    return result
  }

  function read(
    input: { query?: string; startPassage?: number; passageCount?: number },
    budget = 6000,
  ) {
    const start = input.startPassage ?? 0
    if (start >= passages.length && (start || passages.length))
      return {
        ...meta,
        complete: false,
        passages: [],
        nextPassage: undefined,
        error: "Passage out of range",
      }
    const indices = input.query
      ? search(input.query).filter((i) => i >= start)
      : passages.slice(start).map((p) => p.index)
    const selected = pick(
      indices.slice(0, input.passageCount),
      budget - countTokens(JSON.stringify(meta)) - 64,
    )
    const next = start + selected.length
    return {
      ...meta,
      complete: selected.length === passages.length,
      passages: selected,
      ...(indices.length && !selected.length
        ? { error: "Passage exceeds remaining read budget" }
        : {}),
      ...(!input.query && selected.length && next < passages.length
        ? { nextPassage: next }
        : {}),
    }
  }

  function context(request: string, budget: number, anchor?: string) {
    const snippet = plain(anchor ?? "")
    const matches = snippet
      ? text.flatMap((s, i) => (s.includes(snippet) ? [i] : []))
      : []
    const anchorIndex = matches.length === 1 ? matches[0] : undefined
    const local =
      /\b(above|previous|preceding|this paragraph|this block)\b/i.test(request)
    if (
      local &&
      anchor !== undefined &&
      (anchorIndex === undefined ||
        text[anchorIndex]!.split(snippet).length !== 2)
    )
      throw new Error(
        "Could not identify the preceding passage. Quote it in your request.",
      )
    const hint = anchor
      ? "Previous block (plain text): " + JSON.stringify(anchor) + "\n"
      : ""
    budget -= countTokens(hint)
    if (total <= budget)
      return { complete: true, content: hint + "Full Markdown:\n" + note.body }
    const outline = []
    let left = Math.min(1800, Math.floor(budget / 5))
    for (const p of passages) {
      if (!p.heading || passages[p.index - 1]?.heading === p.heading) continue
      const label = p.index + " " + p.heading
      left -= countTokens(JSON.stringify(label)) + 2
      if (left < 0) break
      outline.push(label)
    }
    const header =
      hint +
      "Partial note. Use read_note for missing passages. " +
      JSON.stringify({ ...meta, outline })
    const ranked = search(request)
    const indices = [
      ...(anchorIndex === undefined
        ? []
        : [anchorIndex, anchorIndex - 1, anchorIndex + 1]),
      ...ranked.slice(0, 3),
      0,
      passages.length - 1,
      ...ranked.flatMap((i) => [i, i - 1, i + 1]),
    ]
    const selected = pick(indices, budget - countTokens(header) - 128)
    return {
      complete: false,
      content: header + "\n" + JSON.stringify(selected),
    }
  }
  return { meta, passages, total, context, read }
}
export type NoteReader = ReturnType<typeof createNoteReader>
