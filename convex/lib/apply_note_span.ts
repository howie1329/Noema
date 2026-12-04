export const NOTE_EDIT_SPAN_MAX = 16_000
export const NOTE_EDIT_REASON_MAX = 500

export type NoteSpanError = "missing" | "ambiguous" | "empty" | "too_long"

export type NoteSpanApplyResult =
  | { status: "applied"; body: string }
  | { status: NoteSpanError }

export function applyNoteSpan(
  body: string,
  oldText: string,
  newText: string,
): NoteSpanApplyResult {
  if (oldText.length > NOTE_EDIT_SPAN_MAX || newText.length > NOTE_EDIT_SPAN_MAX) {
    return { status: "too_long" }
  }
  if (oldText.length === 0 && newText.length === 0) {
    return { status: "empty" }
  }
  if (oldText.length === 0) {
    if (body.length === 0) {
      return { status: "applied", body: newText }
    }
    const separator = body.endsWith("\n") ? "\n" : "\n\n"
    return { status: "applied", body: `${body}${separator}${newText}` }
  }

  const first = body.indexOf(oldText)
  if (first === -1) {
    return { status: "missing" }
  }
  const second = body.indexOf(oldText, first + oldText.length)
  if (second !== -1) {
    return { status: "ambiguous" }
  }
  return {
    status: "applied",
    body: body.slice(0, first) + newText + body.slice(first + oldText.length),
  }
}
