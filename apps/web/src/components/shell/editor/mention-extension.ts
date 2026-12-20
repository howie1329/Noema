import { useSpaceId } from "@/components/shell/workspace-switcher"
import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import {
  mentionHref,
  mentionLabel,
  parseMentionHref,
} from "@convex/lib/mentions"
import { Extension, type Editor, type Range } from "@tiptap/core"
import { Plugin, PluginKey } from "@tiptap/pm/state"
import Suggestion from "@tiptap/suggestion"
import { useMutation, useConvex } from "convex/react"
import { useRef } from "react"

import { createMentionRenderer } from "@/components/shell/editor/mention-command-renderer"
import {
  buildMentionMenu,
  type MentionMenuItem,
  type MentionSearchHit,
} from "@/components/shell/editor/mention-items"
import { toastConvexError } from "@/lib/toast-convex-error"
import { openMentionTarget, type MentionTarget } from "@/lib/open-mention"

export type MentionContext = {
  projectId?: Id<"projects">
  excludeNoteId?: Id<"notes">
  search: (text: string) => Promise<MentionSearchHit[]>
  createNote: (title: string) => Promise<{ id: string; title: string } | null>
  open: (target: MentionTarget) => void | Promise<void>
}

const mentionKey = new PluginKey("mentionCommand")
const mentionClickKey = new PluginKey("mentionClick")

function insertMention(
  editor: Editor,
  range: Range,
  kind: MentionTarget["kind"],
  id: string,
  title: string
) {
  if (editor.isDestroyed) return
  const size = editor.state.doc.content.size
  if (range.from < 0 || range.to > size || range.from > range.to) return
  const current = editor.state.doc.textBetween(range.from, range.to, "\n", "\0")
  if (!current.startsWith("@")) return
  editor
    .chain()
    .focus()
    .insertContentAt(range, [
      {
        type: "text",
        text: mentionLabel(title),
        marks: [{ type: "link", attrs: { href: mentionHref(kind, id) } }],
      },
      { type: "text", text: " " },
    ])
    .run()
}

function hrefFromClick(
  view: { dom: HTMLElement; state: { doc: Editor["state"]["doc"] } },
  pos: number,
  event: Event
) {
  const target = event.target
  if (target instanceof Element) {
    const anchor = target.closest("a")
    if (anchor && view.dom.contains(anchor)) {
      const href = anchor.getAttribute("href")
      return href?.startsWith("noema://") ? href : null
    }
  }
  const $pos = view.state.doc.resolve(
    Math.min(Math.max(pos, 1), view.state.doc.content.size)
  )
  const marks = [
    ...$pos.marks(),
    ...($pos.nodeBefore?.marks ?? []),
    ...($pos.nodeAfter?.marks ?? []),
  ]
  for (const mark of marks) {
    if (mark.type.name !== "link") continue
    const href = mark.attrs.href
    if (typeof href === "string" && href.startsWith("noema://")) return href
  }
  return null
}

export function useMentionExtension(args: {
  projectId?: Id<"projects">
  excludeNoteId?: Id<"notes">
  onOpen?: (target: MentionTarget) => void
}) {
  const convex = useConvex()
  const workspaceId = useSpaceId()
  const createNote = useMutation(api.notes.create)
  const context = useRef<MentionContext>({
    search: async () => [],
    createNote: async () => null,
    open: () => undefined,
  })
  const projectId = args.projectId
  const excludeNoteId = args.excludeNoteId
  const onOpen = args.onOpen
  context.current = {
    projectId,
    excludeNoteId,
    search: async (text) => {
      const hits = await convex.query(api.search.mentions, {
        workspaceId,
        text,
        ...(projectId ? { projectId } : {}),
        ...(excludeNoteId ? { excludeNoteId } : {}),
      })
      return hits.map((hit) => ({
        id: hit.id,
        kind: hit.kind,
        title: hit.title,
        ...(hit.folder ? { folder: hit.folder } : {}),
      }))
    },
    createNote: async (title) => {
      try {
        const id = await createNote({
          workspaceId,
          title,
          ...(projectId ? { projectId } : {}),
        })
        return { id, title }
      } catch (error) {
        toastConvexError("Couldn't create note", error)
        return null
      }
    },
    open: (target) => {
      if (!onOpen) return
      return openMentionTarget(convex, target, onOpen)
    },
  }
  const extension = useRef(createMentionExtension(context))
  return extension.current
}

export function createMentionExtension(context: { current: MentionContext }) {
  return Extension.create({
    name: "mentionCommand",
    priority: 1100,
    addProseMirrorPlugins() {
      const editor = this.editor
      return [
        Suggestion<MentionMenuItem, MentionMenuItem>({
          editor,
          char: "@",
          allowSpaces: true,
          pluginKey: mentionKey,
          debounce: 120,
          decorationClass: "mention-query",
          items: async ({ query }) => {
            try {
              return buildMentionMenu(
                query,
                await context.current.search(query)
              )
            } catch {
              return buildMentionMenu(query, [])
            }
          },
          allow: ({ state, range }) => {
            const text = state.doc.textBetween(range.from, range.to, "\n", "\0")
            if (/^@noema\s+\S/i.test(text)) return false
            const $from = state.doc.resolve(range.from)
            for (let depth = $from.depth; depth > 0; depth -= 1) {
              if ($from.node(depth).type.name === "codeBlock") return false
            }
            const link = $from.marks().find((mark) => mark.type.name === "link")
            const href = link?.attrs.href
            return !(typeof href === "string" && href.startsWith("noema://"))
          },
          command: ({ editor: current, range, props }) => {
            if (props.type === "ask") {
              current.chain().focus().insertContentAt(range, "@noema ").run()
              return
            }
            if (props.type === "create") {
              void context.current.createNote(props.title).then((created) => {
                if (!created) return
                insertMention(current, range, "note", created.id, created.title)
              })
              return
            }
            insertMention(current, range, props.kind, props.id, props.title)
          },
          render: createMentionRenderer,
        }),
        new Plugin({
          key: mentionClickKey,
          props: {
            handleClick(view, pos, event) {
              if (event instanceof MouseEvent && event.button !== 0)
                return false
              const href = hrefFromClick(view, pos, event)
              const target = href ? parseMentionHref(href) : null
              if (!target) return false
              event.preventDefault()
              void context.current.open({ ...target, title: "" })
              return true
            },
            handleKeyDown(view, event) {
              if (
                event.key !== "Enter" ||
                event.shiftKey ||
                event.isComposing
              ) {
                return false
              }
              const active =
                event.target instanceof Element
                  ? event.target.closest("a")
                  : null
              const href = active?.getAttribute("href")
              if (!active || !href || !view.dom.contains(active)) return false
              const target = parseMentionHref(href)
              if (!target) return false
              event.preventDefault()
              void context.current.open({ ...target, title: "" })
              return true
            },
          },
          view(editorView) {
            const prepare = (view: { dom: HTMLElement }) => {
              view.dom
                .querySelectorAll('a[href^="noema://"]')
                .forEach((node) => {
                  if (!(node instanceof HTMLElement)) return
                  if (node.tabIndex !== 0) node.tabIndex = 0
                  node.removeAttribute("target")
                  node.removeAttribute("rel")
                })
            }
            prepare(editorView)
            return { update: prepare }
          },
        }),
      ]
    },
  })
}
