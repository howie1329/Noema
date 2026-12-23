import { tool } from "ai"
import { z } from "zod"
import { makeFunctionReference } from "convex/server"
import type { ConvexHttpClient } from "convex/browser"
import { createNoteReader } from "./note-context.js"
import { countTokens } from "./token-budget.js"

type Kind = "note" | "chat" | "folder"
type Ref = { kind: Kind; id: string }
type Entry = Ref & {
  title: string
  parent?: string
  origin?: string
  anchor?: string
}
const searchWorkspace = makeFunctionReference<
  "action",
  { chatId: string; text: string },
  {
    keywordOnly: boolean
    hits: Array<
      Ref & {
        title: string
        folder?: string
        excerpt?: string
        messageId?: string
        updatedAt: number
      }
    >
  } | null
>("search:forChat")
type Page = {
  title: string
  body?: string
  revision?: number
  items?: (Ref & { title: string })[]
  messages?: { role: string; text: string }[]
  next?: string
}
const source = makeFunctionReference<
  "query",
  Ref & {
    origin?: string
    anchor?: string
    parent?: string
    read?: boolean
    phrase?: string
    cursor?: string
    collection?: "notes" | "chats"
  },
  Page | null
>("search:source")
const refSchema = z.object({
  kind: z.enum(["note", "chat", "folder"]),
  id: z
    .string()
    .regex(/^[a-zA-Z0-9_-]+$/)
    .max(128),
})
const links =
  /\[([^\]\n]*)\]\(noema:\/\/(note|chat|folder)\/([a-zA-Z0-9_-]+)\)/g
export function visibleLabels(text: string) {
  return text.replace(links, "$1")
}

// A fresh registry for each user turn. Model-visible keys are local to it.
export async function resolveSources(
  client: ConvexHttpClient,
  chatId: string,
  text: string,
  metadata: unknown,
) {
  const parsed = z.object({ mentions: z.array(refSchema) }).safeParse(metadata)
  const entries = new Map<string, Entry>()
  const handles = new Map<string, string>()
  const cursors = new Map<string, string>()
  function add(entry: Entry) {
    const key =
      entry.kind +
      ":" +
      entry.id +
      (entry.origin ? ":search:" + (entry.anchor ?? "") : "")
    let handle = handles.get(key)
    if (!handle) {
      handle = "S" + (entries.size + 1)
      handles.set(key, handle)
      entries.set(handle, entry)
    }
    return handle
  }
  const unavailable = new Set<string>()
  if (parsed.success) {
    for (const match of text.matchAll(links)) {
      const ref = parsed.data.mentions.find(
        (m) => m.kind === match[2] && m.id === match[3],
      )
      if (
        !ref ||
        ref.id === chatId ||
        handles.has(ref.kind + ":" + ref.id) ||
        unavailable.has(ref.id)
      )
        continue
      if (entries.size + unavailable.size >= 12)
        throw new RangeError("Too many references")
      const doc = await client.query(source, ref)
      if (doc) add({ ...ref, title: doc.title })
      else unavailable.add(ref.id)
    }
  }
  const request = text.replace(links, (_, label, kind, id) => {
    const handle = handles.get(kind + ":" + id)
    return handle
      ? JSON.stringify({
          source: handle,
          kind,
          title: entries.get(handle)!.title,
        })
      : unavailable.has(id)
        ? "[source unavailable]"
        : label
  })
  function tools(remaining: () => number, charge: (cost: number) => void) {
    const searches = new Set<string>()
    async function read(
      kind: Kind,
      input: {
        source: string
        page?: number
        query?: string
        startPassage?: number
      },
    ) {
      const entry = entries.get(input.source)
      if (!entry || entry.kind !== kind)
        return { error: "Source outside this request" }
      const { id, parent } = entry
      const limit = Math.min(6000, remaining())
      if (limit < 512)
        return { error: "Read budget exhausted. Report incomplete coverage." }
      const fetchPage = (collection?: "notes" | "chats") => {
        const phrase = kind === "chat" ? input.query : undefined
        const key = JSON.stringify([input.source, collection, phrase]) + ":"
        const page = input.page ?? 0
        const cursor = cursors.get(key + page)
        if (page && !cursor) return Promise.resolve(null)
        return client
          .query(source, {
            id,
            kind,
            parent,
            origin: entry.origin,
            anchor: !phrase && !page ? entry.anchor : undefined,
            read: true,
            collection,
            cursor,
            phrase,
          })
          .then((doc) => {
            if (doc?.next) cursors.set(key + (page + 1), doc.next)
            return doc
          })
      }
      let data: unknown
      let title: string
      if (kind === "folder") {
        const [notes, chats] = await Promise.all([
          fetchPage("notes"),
          fetchPage("chats"),
        ])
        if (!notes && !chats) return { error: "Folder or page unavailable" }
        title = (notes ?? chats)!.title
        const items = [...(notes?.items ?? []), ...(chats?.items ?? [])].filter(
          (item) => item.id !== chatId,
        )
        data = {
          items: items.map((item) => ({
            source: add({ ...item, parent: id, origin: entry.origin }),
            kind: item.kind,
            title: item.title.slice(0, 160),
          })),
          nextPage:
            notes?.next || chats?.next ? (input.page ?? 0) + 1 : undefined,
        }
      } else {
        const doc = await fetchPage()
        if (!doc) return { error: "Source unavailable or moved" }
        title = doc.title
        const body =
          kind === "note"
            ? (doc.body ?? "")
            : (doc.messages
                ?.map((m) => m.role + ": " + visibleLabels(m.text))
                .join("\n\n") ?? "")
        const reader = createNoteReader({
          _id: input.source,
          title,
          body,
          bodyRevision: doc.revision,
        })
        const result = reader.read(
          kind === "chat" ? { startPassage: input.startPassage } : input,
          limit - 128,
        )
        if (result.error) return { error: result.error }
        if (!result.passages.length)
          return {
            error: "No matching text on this page",
            nextPage: doc.next ? (input.page ?? 0) + 1 : undefined,
          }
        data = {
          ...result,
          nextPage: doc.next ? (input.page ?? 0) + 1 : undefined,
        }
      }
      const output = { source: { kind, id, title }, data }
      const cost = countTokens(JSON.stringify(output))
      if (cost > remaining())
        return { error: "Read budget exhausted. Report incomplete coverage." }
      charge(cost)
      return output
    }
    const handle = z.string()
    const paging = {
      source: handle,
      page: z.number().int().nonnegative().optional(),
    }
    const passage = {
      query: z.string().max(500).optional(),
      startPassage: z.number().int().nonnegative().optional(),
    }
    return {
      readNote: (input: {
        source: string
        query?: string
        startPassage?: number
        passageCount?: number
      }) => read("note", input),
      tools: {
        search_workspace: tool({
          description:
            "Find relevant notes, conversations and folders for prior work. Use short keywords or a specific topic. Read the matching sources by key to verify details. Dates refer to matched messages or last item updates.",
          inputSchema: z.object({ query: z.string().trim().min(1).max(160) }),
          execute: async ({ query }) => {
            const key = query.toLowerCase()
            if (searches.has(key))
              return { error: "Use the earlier search results." }
            if (searches.size >= 3 || remaining() < 512)
              return {
                error: "Search budget exhausted. Report incomplete coverage.",
              }
            searches.add(key)
            const result = await client
              .action(searchWorkspace, { chatId, text: query })
              .catch(() => null)
            if (!result)
              return {
                error:
                  "Search unavailable. Do not assume there are no matches.",
              }
            const hits = result.hits
              .filter((hit) => hit.id !== chatId)
              .map((hit) => ({
                source: add({
                  id: hit.id,
                  kind: hit.kind,
                  title: hit.title,
                  anchor: hit.messageId,
                  origin: chatId,
                }),
                kind: hit.kind,
                title: hit.title.slice(0, 160),
                folder: hit.folder?.slice(0, 160),
                excerpt: hit.excerpt && visibleLabels(hit.excerpt),
                date: new Date(hit.updatedAt).toISOString(),
              }))
            const output = { hits, keywordOnly: result.keywordOnly }
            const cost = countTokens(JSON.stringify(output))
            if (cost > remaining())
              return {
                error: "Read budget exhausted. Report incomplete coverage.",
              }
            charge(cost)
            return output
          },
        }),
        read_chat: tool({
          description:
            "Read the matched exchange for a search hit, otherwise newest completed messages first. Use query to find matching messages across all history. Use nextPage for older messages, nextPassage within a page.",
          inputSchema: z.object({ ...paging, ...passage }),
          execute: (args) => read("chat", args),
        }),
        list_folder: tool({
          description:
            "List direct notes and chats. Follow nextPage and read relevant source keys.",
          inputSchema: z.object(paging),
          execute: (args) => read("folder", args),
        }),
      },
    }
  }
  return { request, tools, enabled: entries.size > 0 }
}
export const sourceTool = (type: string) =>
  [
    "tool-read_chat",
    "tool-list_folder",
    "tool-read_mentioned_chat",
    "tool-read_mentioned_note",
    "tool-list_mentioned_folder",
  ].includes(type)
