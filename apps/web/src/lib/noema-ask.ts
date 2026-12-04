export const NOEMA_ASK_PREFIX = "@ Noema"
export const ANCHOR_SNIPPET_MAX = 500

export function parseNoemaAskLine(text: string): { requestText: string } | null {
  const trimmed = text.trim()
  if (!trimmed.startsWith(NOEMA_ASK_PREFIX)) return null
  const rest = trimmed.slice(NOEMA_ASK_PREFIX.length)
  if (!/^\s/.test(rest)) return null
  const requestText = rest.trim()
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
