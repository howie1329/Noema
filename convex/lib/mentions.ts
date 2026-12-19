export const mentionKinds = ["note", "chat", "folder"] as const

export type MentionKind = (typeof mentionKinds)[number]

export type ParsedMention = {
  kind: MentionKind
  id: string
  label: string
}

const MENTION_LINK =
  /\[([^\]\n]*)\]\(noema:\/\/(note|chat|folder)\/([^)\s]+)\)/g

const MENTION_HREF = /^noema:\/\/(note|chat|folder)\/([^)\s]+)$/

function asKind(value: string): MentionKind | null {
  if (value === "note" || value === "chat" || value === "folder") return value
  return null
}

export function mentionLabel(title: string) {
  const cleaned = title.replace(/[\[\]]/g, "").replace(/\s+/g, " ").trim()
  return cleaned || "Untitled"
}

export function mentionHref(kind: MentionKind, id: string) {
  return `noema://${kind}/${id}`
}

export function mentionMarkdown(kind: MentionKind, id: string, title: string) {
  return `[${mentionLabel(title)}](${mentionHref(kind, id)})`
}

export function parseMentionHref(
  href: string,
): { kind: MentionKind; id: string } | null {
  const match = MENTION_HREF.exec(href.trim())
  const kind = match && asKind(match[1] ?? "")
  if (!match || !kind) return null
  return { kind, id: decodeURIComponent(match[2] ?? "") }
}

export function parseMentions(body: string): ParsedMention[] {
  return Array.from(body.matchAll(MENTION_LINK), (match) => {
    const kind = asKind(match[2] ?? "")
    if (!kind) return null
    return {
      kind,
      id: decodeURIComponent(match[3] ?? ""),
      label: match[1] ?? "",
    }
  }).filter((mention): mention is ParsedMention => mention !== null)
}

/** Keep the visible title and drop the id URL before embedding. */
export function stripMentionUrls(text: string) {
  return text.replace(MENTION_LINK, "$1")
}
