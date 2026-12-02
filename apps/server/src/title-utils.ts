export function truncate(input: string, max: number): string {
  if (input.length <= max) return input
  return `${input.slice(0, max)}…`
}

export function normalizeTitle(raw: string): string | null {
  const trimmed = raw
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/\s+/g, " ")
  if (!trimmed) return null
  const singleLine = trimmed.split(/\r?\n/)[0]?.trim() ?? ""
  if (!singleLine) return null
  if (singleLine.length > 80) {
    return singleLine.slice(0, 77).trimEnd() + "…"
  }
  return singleLine
}