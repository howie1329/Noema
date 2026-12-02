export const AI_TITLE_MIN_BODY_CHARS = 80

const HEURISTIC_TITLE_MAX = 80

export function isUserNoteTitle(title: string): boolean {
  return title.trim().length > 0
}

export function heuristicNoteTitle(body: string): string {
  const lines = body.split(/\r?\n/)
  for (const raw of lines) {
    let line = raw.trim()
    if (!line) continue
    line = line.replace(/^#{1,6}\s+/, "")
    line = line.replace(/^[-*+]\s+/, "")
    line = line.replace(/^\d+\.\s+/, "")
    line = line.replace(/^>\s+/, "")
    line = line.trim()
    if (!line) continue
    if (line.length > HEURISTIC_TITLE_MAX) {
      return `${line.slice(0, HEURISTIC_TITLE_MAX - 1).trimEnd()}…`
    }
    return line
  }
  return "Untitled"
}

export function shouldRequestAiTitle(args: {
  title: string
  body: string
  userEditedTitle: boolean
  aiTitleAttempted: boolean
}): boolean {
  if (args.userEditedTitle) return false
  if (args.aiTitleAttempted) return false
  if (isUserNoteTitle(args.title)) return false
  return args.body.trim().length >= AI_TITLE_MIN_BODY_CHARS
}