import type { Editor } from "@tiptap/core"
import type { Node as ProseMirrorNode } from "@tiptap/pm/model"
import { NodeViewWrapper, ReactNodeViewRenderer } from "@tiptap/react"
import type { ReactNodeViewProps } from "@tiptap/react"
import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { useMutation, useQuery } from "convex/react"
import { useEffect } from "react"

import { Button } from "@workspace/ui/components/button"

import { NoteEditAppliedCard } from "@/components/chat/note-edit-applied-card"
import { NoteEditProposalFailed } from "@/components/shell/note-edit-proposal-card"
import {
  NOEMA_ASK_NODE,
  NoemaAskNode,
} from "@/components/shell/editor/noema-ask-node"
import {
  anchorSnippetFromPrevious,
  noemaAskInsertIndex,
  parseNoemaAskLine,
} from "@/lib/noema-ask"
import { toastConvexError } from "@/lib/toast-convex-error"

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
    return { pos, proposalId: ask.proposalId }
  })
  inserts.sort((a, b) => b.pos - a.pos)

  const type = editor.schema.nodes[NOEMA_ASK_NODE]
  const viewport = editor.view.dom.closest("[data-slot='scroll-area-viewport']")
  const scrollTop = viewport instanceof HTMLElement ? viewport.scrollTop : null
  let tr = editor.state.tr
  for (const insert of inserts) {
    tr = tr.insert(insert.pos, type.create({ proposalId: insert.proposalId }))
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

function findAskRange(
  editor: Editor,
  requestText: string,
): { from: number; to: number } | null {
  let found: { from: number; to: number } | null = null
  editor.state.doc.descendants((node, pos) => {
    if (found) return false
    if (!node.isTextblock) return
    const parsed = parseNoemaAskLine(node.textContent)
    if (!parsed || parsed.requestText !== requestText) return
    found = { from: pos, to: pos + node.nodeSize }
    return false
  })
  return found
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

  storage.inFlight.add(parsed.requestText)
  const anchorSnippet = previousAnchor(editor.state.doc, $from.before())
  const requestText = parsed.requestText
  void (async () => {
    let proposalId: string | null = null
    try {
      proposalId = await actions.begin({ requestText, anchorSnippet })
      if (editor.isDestroyed) {
        await actions.fail(proposalId)
        return
      }
      const range = findAskRange(editor, requestText)
      if (range) {
        editor
          .chain()
          .insertContentAt(range, {
            type: NOEMA_ASK_NODE,
            attrs: { proposalId },
          })
          .run()
      } else {
        reinsertOpenNoemaAsks(editor, [{ proposalId, anchorSnippet }])
      }
      void actions.post(proposalId)
    } catch (error) {
      if (proposalId) {
        await actions.fail(proposalId).catch(() => undefined)
      }
      actions.onError(error)
    } finally {
      storage.inFlight.delete(requestText)
    }
  })()
  return true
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
  const dismiss = useMutation(api.noteEditProposals.dismiss)

  useEffect(() => {
    if (!proposal) return
    if (
      proposal.status !== "accepted" &&
      proposal.status !== "rejected" &&
      proposal.status !== "dismissed"
    ) {
      return
    }
    if (editor.isDestroyed) return
    const pos = getPos()
    if (typeof pos !== "number") return
    if (editor.state.doc.nodeAt(pos)?.type.name !== NOEMA_ASK_NODE) return
    deleteNode()
  }, [deleteNode, editor, getPos, proposal])

  const onDismiss = async () => {
    if (!proposalId) {
      deleteNode()
      return
    }
    try {
      await dismiss({ proposalId })
    } catch (error) {
      toastConvexError("Couldn't dismiss the ask", error)
    }
  }

  const request = proposal?.requestText?.trim() || "Asking Noema…"
  const showDismiss =
    proposal?.status === "pending" ||
    proposal?.status === "failed" ||
    proposal?.status === "stale"

  return (
    <NodeViewWrapper
      className="noema-ask my-3"
      data-noema-ask=""
      contentEditable={false}
    >
      <div className="space-y-2 rounded-lg border border-violet-300/70 bg-violet-50/50 px-2.5 py-2 dark:border-violet-400/30 dark:bg-violet-400/5">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs leading-relaxed break-words text-violet-950 dark:text-violet-50">
            <span className="font-medium">@ Noema</span> {request}
          </p>
          {showDismiss ? (
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={() => void onDismiss()}
            >
              Dismiss
            </Button>
          ) : null}
        </div>
        {proposal?.aiEditId ? (
          <NoteEditAppliedCard editId={proposal.aiEditId} compact />
        ) : proposal?.status === "failed" ? (
          <NoteEditProposalFailed compact />
        ) : (
          <p className="text-[11px] text-violet-800 dark:text-violet-200">
            Asking Noema…
          </p>
        )}
      </div>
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
  })
}
