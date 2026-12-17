export type MentionSearchHit = {
  id: string
  kind: "note" | "chat" | "folder"
  title: string
  folder?: string
}

export type MentionMenuItem =
  | { type: "ask"; title: "Ask Noema" }
  | { type: "create"; title: string }
  | ({ type: "item" } & MentionSearchHit)

export const noteEditorPlaceholder =
  "Start writing, type / for commands, @ to link, or @noema to ask…"

export function showAsk(query: string) {
  const text = query.trim().toLowerCase()
  if (!text) return true
  return ["ask noema", "noema", "ask"].some((label) => label.startsWith(text))
}

export function buildMentionMenu(
  query: string,
  hits: MentionSearchHit[],
): MentionMenuItem[] {
  const items: MentionMenuItem[] = []
  if (showAsk(query)) items.push({ type: "ask", title: "Ask Noema" })
  for (const hit of hits) items.push({ type: "item", ...hit })
  const title = query.trim()
  if (title && hits.length === 0 && !showAsk(query)) {
    items.push({ type: "create", title })
  }
  return items
}
