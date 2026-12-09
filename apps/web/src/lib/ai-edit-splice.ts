import type { Editor, JSONContent } from "@tiptap/core"
import type { Node as ProseMirrorNode } from "@tiptap/pm/model"

import { NOEMA_ASK_NODE } from "../components/shell/editor/noema-ask-node.ts"

export type AiEditSpan = {
  oldMarkdown: string
  newMarkdown: string
}

export type SpliceRange = { from: number; to: number }

export type SpliceResult =
  | { ok: true; ranges: SpliceRange[] }
  | { ok: false; error: "missing" | "ambiguous" | "empty" }

type BlockSpan = {
  from: number
  to: number
  markdown: string
}

function serializeBlocks(editor: Editor, nodes: JSONContent[]): string {
  const manager = editor.markdown
  if (!manager) {
    throw new Error("Markdown is not enabled")
  }
  const markdown = manager.serialize({ type: "doc", content: nodes })
  return markdown.endsWith("\n") ? markdown.slice(0, -1) : markdown
}

function topLevelBlocks(editor: Editor, doc: ProseMirrorNode): BlockSpan[] {
  const blocks: BlockSpan[] = []
  doc.forEach((node, offset) => {
    if (node.type.name === NOEMA_ASK_NODE) return
    blocks.push({
      from: offset,
      to: offset + node.nodeSize,
      markdown: serializeBlocks(editor, [node.toJSON()]),
    })
  })
  return blocks
}

function joinedMarkdown(
  blocks: BlockSpan[],
  start: number,
  end: number,
): string {
  return blocks
    .slice(start, end + 1)
    .map((block) => block.markdown)
    .join("\n\n")
}

export function findBlockRun(
  editor: Editor,
  doc: ProseMirrorNode,
  markdown: string,
):
  | { ok: true; from: number; to: number }
  | { ok: false; error: "missing" | "ambiguous" } {
  const blocks = topLevelBlocks(editor, doc)
  const hits: { from: number; to: number }[] = []
  for (let start = 0; start < blocks.length; start += 1) {
    let joined = ""
    for (let end = start; end < blocks.length; end += 1) {
      joined = joinedMarkdown(blocks, start, end)
      if (joined === markdown) {
        const first = blocks[start]
        const last = blocks[end]
        hits.push({ from: first.from, to: last.to })
      }
      if (joined.length > markdown.length) break
    }
  }
  if (hits.length === 0) return { ok: false, error: "missing" }
  if (hits.length > 1) return { ok: false, error: "ambiguous" }
  const only = hits[0]
  return { ok: true, from: only.from, to: only.to }
}

function parseBlocks(editor: Editor, markdown: string): JSONContent[] {
  if (markdown.length === 0) return []
  const manager = editor.markdown
  if (!manager) {
    throw new Error("Markdown is not enabled")
  }
  return manager.parse(markdown).content ?? []
}

function documentIsEmpty(editor: Editor, doc: ProseMirrorNode): boolean {
  const blocks = topLevelBlocks(editor, doc)
  return blocks.every((block) => block.markdown.length === 0)
}

/**
 * Replace whole top-level blocks in one transaction, so one undo reverts every edit.
 */
export function spliceAiEdits(
  editor: Editor,
  edits: AiEditSpan[],
): SpliceResult {
  if (edits.length === 0) return { ok: false, error: "empty" }
  const ranges: SpliceRange[] = []
  let outcome: SpliceResult = { ok: false, error: "missing" }

  editor
    .chain()
    .command(({ tr, commands }) => {
      const raw: { from: number; to: number; afterStep: number }[] = []
      for (const edit of edits) {
        if (edit.oldMarkdown.length === 0 && edit.newMarkdown.length === 0) {
          outcome = { ok: false, error: "empty" }
          tr.setMeta("preventDispatch", true)
          return false
        }
        const content = parseBlocks(editor, edit.newMarkdown)
        let from: number
        let to: number
        if (edit.oldMarkdown.length === 0) {
          if (documentIsEmpty(editor, tr.doc)) {
            from = 0
            to = tr.doc.content.size
          } else {
            from = tr.doc.content.size
            to = tr.doc.content.size
          }
        } else {
          const match = findBlockRun(editor, tr.doc, edit.oldMarkdown)
          if (!match.ok) {
            outcome = { ok: false, error: match.error }
            tr.setMeta("preventDispatch", true)
            return false
          }
          from = match.from
          to = match.to
        }
        const beforeSteps = tr.steps.length
        if (content.length === 0) {
          if (from === 0 && to === tr.doc.content.size) {
            commands.insertContentAt(
              { from, to },
              { type: "paragraph" },
              { updateSelection: false },
            )
          } else {
            tr.delete(from, to)
          }
        } else {
          const inserted = commands.insertContentAt({ from, to }, content, {
            updateSelection: false,
          })
          if (!inserted) {
            outcome = { ok: false, error: "missing" }
            tr.setMeta("preventDispatch", true)
            return false
          }
        }
        const stepMap = tr.mapping.slice(beforeSteps)
        raw.push({
          from: stepMap.map(from, 1),
          to: stepMap.map(to, -1),
          afterStep: tr.steps.length,
        })
      }
      for (const range of raw) {
        const rest = tr.mapping.slice(range.afterStep)
        const nextFrom = rest.map(range.from, 1)
        const nextTo = rest.map(range.to, -1)
        if (nextTo > nextFrom) {
          ranges.push({ from: nextFrom, to: nextTo })
        }
      }
      outcome = { ok: true, ranges }
      return true
    })
    .run()

  return outcome
}

export function rangesForMarkdown(
  editor: Editor,
  edits: AiEditSpan[],
): SpliceRange[] {
  const ranges: SpliceRange[] = []
  for (const edit of edits) {
    if (edit.newMarkdown.length === 0) continue
    const match = findBlockRun(editor, editor.state.doc, edit.newMarkdown)
    if (match.ok) ranges.push({ from: match.from, to: match.to })
  }
  return ranges
}
