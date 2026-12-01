export function countWords(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  return trimmed.split(/\s+/).filter(Boolean).length
}

export function formatEditedAgo(
  updatedAtMs: number,
  nowMs: number = Date.now(),
): string {
  const deltaSec = Math.max(0, Math.floor((nowMs - updatedAtMs) / 1000))
  if (deltaSec < 10) return "just now"
  if (deltaSec < 60) return `${deltaSec} sec ago`
  const deltaMin = Math.floor(deltaSec / 60)
  if (deltaMin < 60) {
    return deltaMin === 1 ? "1 min ago" : `${deltaMin} min ago`
  }
  const deltaHr = Math.floor(deltaMin / 60)
  if (deltaHr < 24) {
    return deltaHr === 1 ? "1 hr ago" : `${deltaHr} hr ago`
  }
  const deltaDay = Math.floor(deltaHr / 24)
  if (deltaDay < 7) {
    return deltaDay === 1 ? "yesterday" : `${deltaDay} days ago`
  }
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  }).format(new Date(updatedAtMs))
}