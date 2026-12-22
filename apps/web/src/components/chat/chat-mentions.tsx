import { createContext, useContext } from "react"
import { useQuery } from "convex/react"
import { api } from "@convex/_generated/api"
import type { MentionTarget } from "@/lib/open-mention"
import type { MentionSearchHit } from "../shell/editor/mention-items"
import { FileText, Folder, MessageSquare } from "lucide-react"
import type { UIMessage } from "ai"

export const MentionWorkspace = createContext<{
  draft: (
    id: string,
    initial: string,
  ) => import("./chat-composer").ComposerDraft
  search: (text: string, chatId?: string) => Promise<MentionSearchHit[]>
  open: (target: MentionTarget) => void
} | null>(null)
export const icons = { note: FileText, chat: MessageSquare, folder: Folder }

export function segments(text: string) {
  const parts: (string | MentionTarget)[] = []
  let last = 0
  for (const m of text.matchAll(
    /\[([^\]\n]*)\]\(noema:\/\/(note|chat|folder)\/([\w-]+)\)/g,
  )) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    parts.push({ title: m[1]!, kind: m[2] as MentionTarget["kind"], id: m[3]! })
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

function SourceLink({ target }: { target: MentionTarget }) {
  const workspace = useContext(MentionWorkspace)
  const doc = useQuery(api.search.source, { kind: target.kind, id: target.id })
  const Icon = icons[target.kind]
  return (
    <button
      type="button"
      disabled={!doc}
      onClick={() => doc && workspace?.open({ ...target, title: doc.title })}
      className="inline-flex max-w-full items-center gap-1 rounded-md border bg-muted px-1.5 align-middle text-[0.94em] font-medium hover:bg-accent disabled:opacity-60"
    >
      <Icon className="size-3.5 shrink-0" />
      <span className="truncate">
        {doc === null ? "Source unavailable" : (doc?.title ?? target.title)}
      </span>
    </button>
  )
}
export function LinkedText({ text }: { text: string }) {
  return (
    <>
      {segments(text).map((part, i) =>
        typeof part === "string" ? part : <SourceLink key={i} target={part} />,
      )}
    </>
  )
}
export function isSourceTool(type:string) {
 return ["tool-read_mentioned_note","tool-read_mentioned_chat","tool-list_mentioned_folder"].includes(type)
}

export function mentionMetadata(text:string){
 const mentions=segments(text).flatMap(part=>typeof part==="string"?[]:[{kind:part.kind,id:part.id,label:part.title}])
 return mentions.length?{mentions}:undefined
}

export function Sources({ message }: { message: UIMessage }) {
  const sources = new Map<string, MentionTarget>()
  for (const part of message.parts) {
    if (
      !isSourceTool(part.type) ||
      !("output" in part)
    )
      continue
    const source = (part.output as { source?: MentionTarget } | null)?.source
    if (
      source &&
      Object.hasOwn(icons, source.kind) &&
      typeof source.id === "string"
    )
      sources.set(source.id, source)
  }
  if (!sources.size) return null
  return (
    <div
      aria-label="Sources"
      className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
    >
      Sources
      {Array.from(sources.values(), (s) => (
        <SourceLink key={s.id} target={s} />
      ))}
    </div>
  )
}
