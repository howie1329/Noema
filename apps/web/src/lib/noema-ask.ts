export const ANCHOR_SNIPPET_MAX = 500

/** `@noema` or `@ Noema`, any capitalization, then a non-empty request. */
const ASK_LINE = /^@\s*noema\s+(\S[\s\S]*)$/i

export function parseNoemaAskLine(text: string): { requestText: string } | null {
  const match = ASK_LINE.exec(text.trim())
  if (!match) return null
  const requestText = match[1].trim()
  if (!requestText) return null
  return { requestText }
}

export function anchorSnippetFromPrevious(
  previousText: string | null | undefined,
): string {
  if (!previousText) return ""
  return previousText.trim().slice(0, ANCHOR_SNIPPET_MAX)
}

/** Index in `blockTexts` before which the chip should be inserted. */
export function noemaAskInsertIndex(
  blockTexts: string[],
  anchorSnippet: string,
): number {
  const snippet = anchorSnippet.trim()
  if (!snippet) return 0
  const index = blockTexts.findIndex((text) => text.includes(snippet))
  if (index === -1) return blockTexts.length
  return index + 1
}
