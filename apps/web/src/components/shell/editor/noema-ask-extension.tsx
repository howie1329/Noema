import type { Editor } from "@tiptap/core"
import type { Node as ProseMirrorNode } from "@tiptap/pm/model"
import { Plugin, PluginKey } from "@tiptap/pm/state"
import { Decoration, DecorationSet } from "@tiptap/pm/view"
import { NodeViewWrapper, ReactNodeViewRenderer } from "@tiptap/react"
import type { ReactNodeViewProps } from "@tiptap/react"
import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { useQuery } from "convex/react"
import { useEffect, useRef } from "react"

import { useApplyPendingAiEdit } from "@/components/chat/note-edit-applied-card"
import {
  NOEMA_ASK_NODE,
  NoemaAskNode,
} from "@/components/shell/editor/noema-ask-node"
import {
  anchorSnippetFromPrevious,
  noemaAskInsertIndex,
  parseNoemaAskLine,
} from "@/lib/noema-ask"

export type NoemaAskActions = {
  begin: (args: {
    requestText: string
    anchorSnippet: string
  }) => Promise<string>
  fail: (proposalId: string) => Promise<unknown>
  post: (proposalId: string) => Promise<void>
  onError: (error: unknown) => void
}

type NoemaAskStorage = { inFlight: Set<string> }

export type OpenNoemaAsk = {
  proposalId: string
  anchorSnippet?: string
  lineText?: string
}

const askHintKey = new PluginKey("noemaAskHint")
const ASK_HINT = "Enter to have Noema edit this note. This line is not saved."

function askHintDecorations(doc: ProseMirrorNode): DecorationSet {
  const decorations: Decoration[] = []
  doc.forEach((node, offset) => {
    if (!node.isTextblock || node.type.spec.code) return
    if (!parseNoemaAskLine(node.textContent)) return
    decorations.push(
      Decoration.widget(
        offset + node.nodeSize,
        () => {
          const hint = document.createElement("p")
          hint.className = "noema-ask-hint"
          hint.setAttribute("contenteditable", "false")
          hint.textContent = ASK_HINT
          return hint
        },
        { side: -1, ignoreSelection: true, key: `noema-hint-${offset}` },
      ),
    )
  })
  return DecorationSet.create(doc, decorations)
}

export function collectNoemaAskIds(editor: Editor): Set<string> {
  const ids = new Set<string>()
  editor.state.doc.descendants((node) => {
    if (node.type.name !== NOEMA_ASK_NODE) return
    if (typeof node.attrs.proposalId === "string") {
      ids.add(node.attrs.proposalId)
    }
  })
  return ids
}

function topLevelBlocks(doc: ProseMirrorNode) {
  const blocks: {
    text: string
    to: number
    isAsk: boolean
  }[] = []
  doc.forEach((node, offset) => {
    blocks.push({
      text: node.textContent,
      to: offset + node.nodeSize,
      isAsk: node.type.name === NOEMA_ASK_NODE,
    })
  })
  return blocks
}

export function reinsertOpenNoemaAsks(editor: Editor, asks: OpenNoemaAsk[]) {
  const present = collectNoemaAskIds(editor)
  const missing = asks.filter(
    (ask) => ask.proposalId.length > 0 && !present.has(ask.proposalId),
  )
  if (missing.length === 0) return

  const doc = editor.state.doc
  const blocks = topLevelBlocks(doc)
  const nonAsk = blocks.filter((block) => !block.isAsk)
  const texts = nonAsk.map((block) => block.text)
  const inserts = missing.map((ask) => {
    const index = noemaAskInsertIndex(texts, ask.anchorSnippet ?? "")
    const pos =
      index <= 0
        ? 0
        : index >= nonAsk.length
          ? doc.content.size
          : nonAsk[index - 1].to
    return {
      pos,
      proposalId: ask.proposalId,
      lineText: ask.lineText ?? "",
    }
  })
  inserts.sort((a, b) => b.pos - a.pos)

  const type = editor.schema.nodes[NOEMA_ASK_NODE]
  const viewport = editor.view.dom.closest("[data-slot='scroll-area-viewport']")
  const scrollTop = viewport instanceof HTMLElement ? viewport.scrollTop : null
  let tr = editor.state.tr
  for (const insert of inserts) {
    tr = tr.insert(
      insert.pos,
      type.create({
        proposalId: insert.proposalId,
        lineText: insert.lineText,
      }),
    )
  }
  tr.setMeta("noemaAsk", true)
  editor.view.dispatch(tr)
  if (viewport instanceof HTMLElement && scrollTop !== null) {
    viewport.scrollTop = scrollTop
  }
}

function previousAnchor(doc: ProseMirrorNode, from: number): string {
  let pos = from
  while (pos > 0) {
    const previous = doc.resolve(pos).nodeBefore
    if (!previous) break
    if (previous.type.name === NOEMA_ASK_NODE) {
      pos -= previous.nodeSize
      continue
    }
    return anchorSnippetFromPrevious(previous.textContent)
  }
  return ""
}

function findPendingAsk(editor: Editor, lineText: string): number | null {
  let found: number | null = null
  editor.state.doc.descendants((node, pos) => {
    if (found !== null) return false
    if (node.type.name !== NOEMA_ASK_NODE) return
    if (node.attrs.lineText !== lineText || node.attrs.proposalId) return
    found = pos
    return false
  })
  return found
}

function attachProposalId(editor: Editor, lineText: string, proposalId: string) {
  const pos = findPendingAsk(editor, lineText)
  if (pos === null) return false
  return editor
    .chain()
    .command(({ tr }) => {
      const node = tr.doc.nodeAt(pos)
      if (!node || node.type.name !== NOEMA_ASK_NODE) return false
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, proposalId })
      tr.setMeta("noemaAsk", true)
      return true
    })
    .run()
}

function removeAskLine(editor: Editor, lineText: string) {
  if (editor.isDestroyed) return
  const pos = findPendingAsk(editor, lineText)
  if (pos === null) return
  const node = editor.state.doc.nodeAt(pos)
  if (!node) return
  editor
    .chain()
    .deleteRange({ from: pos, to: pos + node.nodeSize })
    .run()
}

function submitNoemaAsk(
  editor: Editor,
  storage: NoemaAskStorage,
  actionsRef: { current: NoemaAskActions | null },
): boolean {
  const actions = actionsRef.current
  if (!actions) return false
  const { $from, $to } = editor.state.selection
  if (!$from.sameParent($to)) return false
  const parent = $from.parent
  if (!parent.isTextblock || parent.type.spec.code) return false
  const parsed = parseNoemaAskLine(parent.textContent)
  if (!parsed) return false
  if (storage.inFlight.has(parsed.requestText)) return true

  const lineText = parent.textContent.trim()
  const from = $from.before()
  const to = $from.after()
  storage.inFlight.add(parsed.requestText)
  const anchorSnippet = previousAnchor(editor.state.doc, from)
  const requestText = parsed.requestText
  const inserted = editor
    .chain()
    .insertContentAt(
      { from, to },
      { type: NOEMA_ASK_NODE, attrs: { lineText, proposalId: null } },
    )
    .run()
  if (!inserted) {
    storage.inFlight.delete(requestText)
    return false
  }

  void (async () => {
    let proposalId: string | null = null
    try {
      proposalId = await actions.begin({ requestText, anchorSnippet })
      if (editor.isDestroyed || !attachProposalId(editor, lineText, proposalId)) {
        await actions.fail(proposalId)
        removeAskLine(editor, lineText)
        return
      }
      void actions.post(proposalId)
    } catch (error) {
      if (proposalId) {
        await actions.fail(proposalId).catch(() => undefined)
      }
      removeAskLine(editor, lineText)
      actions.onError(error)
    } finally {
      storage.inFlight.delete(requestText)
    }
  })()
  return true
}

function splitAskLine(lineText: string): { trigger: string; rest: string } {
  const match = /^(@\s*noema)([\s\S]*)$/i.exec(lineText.trim())
  if (!match) return { trigger: "@noema", rest: "" }
  return { trigger: match[1], rest: match[2] }
}

function NoemaAskView({
  node,
  editor,
  deleteNode,
  getPos,
}: ReactNodeViewProps) {
  const rawId = node.attrs.proposalId
  const proposalId =
    typeof rawId === "string" ? (rawId as Id<"noteEditProposals">) : null
  const proposal = useQuery(
    api.noteEditProposals.get,
    proposalId ? { proposalId } : "skip",
  )
  const edit = useApplyPendingAiEdit(proposal?.aiEditId ?? null)
  const settled = useRef(false)

  useEffect(() => {
    if (settled.current || editor.isDestroyed) return
    const closed =
      proposal?.status === "accepted" ||
      proposal?.status === "rejected" ||
      proposal?.status === "dismissed"
    const editDone = edit?.status === "applied" || edit?.status === "undone"
    const editFailed = edit?.status === "failed"
    // Keep the spinner while an attached edit is still applying, even if the
    // ask row was marked failed after a later agent error.
    const askFailed =
      !proposal?.aiEditId &&
      (proposal?.status === "failed" || proposal?.status === "stale")
    if (!closed && !editDone && !editFailed && !askFailed) return
    const pos = getPos()
    if (typeof pos !== "number") return
    if (editor.state.doc.nodeAt(pos)?.type.name !== NOEMA_ASK_NODE) return
    settled.current = true
    deleteNode()
  }, [deleteNode, edit, editor, getPos, proposal])

  const lineText =
    typeof node.attrs.lineText === "string" && node.attrs.lineText.length > 0
      ? node.attrs.lineText
      : proposal?.requestText
        ? `@noema ${proposal.requestText.trim()}`
        : ""
  const { trigger, rest } = splitAskLine(lineText)

  return (
    <NodeViewWrapper
      className="noema-ask"
      data-noema-ask=""
      contentEditable={false}
    >
      <p>
        <span className="noema-ask-spinner" aria-label="Editing the note" />
        <span className="font-semibold text-violet-700 dark:text-violet-200">
          {trigger}
        </span>
        {rest}
      </p>
    </NodeViewWrapper>
  )
}

export function createNoemaAskExtension(actionsRef: {
  current: NoemaAskActions | null
}) {
  return NoemaAskNode.extend({
    addStorage() {
      return { inFlight: new Set<string>() }
    },

    addKeyboardShortcuts() {
      return {
        Enter: () =>
          submitNoemaAsk(
            this.editor,
            this.storage as NoemaAskStorage,
            actionsRef,
          ),
      }
    },

    addNodeView() {
      return ReactNodeViewRenderer(NoemaAskView)
    },

    addProseMirrorPlugins() {
      return [
        new Plugin({
          key: askHintKey,
          props: {
            decorations(state) {
              return askHintDecorations(state.doc)
            },
          },
        }),
      ]
    },
  })
}
