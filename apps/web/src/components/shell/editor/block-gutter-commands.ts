import type { Editor } from "@tiptap/core"
import type { Node as ProseMirrorNode } from "@tiptap/pm/model"

import { NOEMA_ASK_NODE } from "./noema-ask-node.ts"

export type BlockTurnTarget =
  | "paragraph"
  | "heading1"
  | "heading2"
  | "heading3"
  | "bulletList"
  | "orderedList"
  | "blockquote"
  | "codeBlock"
  | "horizontalRule"

type BlockLocation = { node: ProseMirrorNode; pos: number }

export function blockShowsGutter(
  node: { type: { name: string } } | null,
): boolean {
  if (!node) return false
  return node.type.name !== NOEMA_ASK_NODE
}

function locateBlock(editor: Editor, pos: number): BlockLocation | null {
  const doc = editor.state.doc
  const clamped = Math.max(0, Math.min(pos, doc.content.size))
  const direct = doc.nodeAt(clamped)
  if (direct && clamped + direct.nodeSize <= doc.content.size) {
    const $at = doc.resolve(clamped)
    if ($at.depth === 0 && $at.parentOffset === clamped) {
      return { node: direct, pos: clamped }
    }
  }
  const $pos = doc.resolve(Math.min(clamped, doc.content.size))
  if ($pos.depth < 1) return null
  return { node: $pos.node(1), pos: $pos.before(1) }
}

function contentBlockCount(doc: ProseMirrorNode): number {
  let count = 0
  doc.forEach((node) => {
    if (node.type.name !== NOEMA_ASK_NODE) count += 1
  })
  return count
}

function firstTextPos(doc: ProseMirrorNode, pos: number, node: ProseMirrorNode) {
  let textPos = pos + 1
  doc.nodesBetween(pos, pos + node.nodeSize, (child, childPos) => {
    if (!child.isTextblock) return
    textPos = childPos + 1
    return false
  })
  return textPos
}

export function duplicateBlock(editor: Editor, pos: number): boolean {
  const located = locateBlock(editor, pos)
  if (!located || !blockShowsGutter(located.node)) return false
  return editor
    .chain()
    .focus()
    .insertContentAt(located.pos + located.node.nodeSize, located.node.toJSON())
    .run()
}

export function deleteBlock(editor: Editor, pos: number): boolean {
  const located = locateBlock(editor, pos)
  if (!located || !blockShowsGutter(located.node)) return false
  const from = located.pos
  const to = located.pos + located.node.nodeSize
  const onlyContent = contentBlockCount(editor.state.doc) === 1
  const chain = editor.chain().focus()
  if (onlyContent) {
    return chain
      .insertContentAt({ from, to }, { type: "paragraph" })
      .run()
  }
  return chain.deleteRange({ from, to }).run()
}

export function turnBlockInto(
  editor: Editor,
  pos: number,
  target: BlockTurnTarget,
): boolean {
  const located = locateBlock(editor, pos)
  if (!located || !blockShowsGutter(located.node)) return false
  const { node, pos: from } = located
  if (target === "horizontalRule") {
    return editor
      .chain()
      .focus()
      .insertContentAt(
        { from, to: from + node.nodeSize },
        { type: "horizontalRule" },
      )
      .run()
  }
  if (matchesTarget(node, target)) return true

  const chain = editor
    .chain()
    .focus()
    .setTextSelection(firstTextPos(editor.state.doc, from, node))
    .clearNodes()

  switch (target) {
    case "paragraph":
      chain.setParagraph()
      break
    case "heading1":
      chain.setHeading({ level: 1 })
      break
    case "heading2":
      chain.setHeading({ level: 2 })
      break
    case "heading3":
      chain.setHeading({ level: 3 })
      break
    case "bulletList":
      chain.toggleBulletList()
      break
    case "orderedList":
      chain.toggleOrderedList()
      break
    case "blockquote":
      chain.toggleBlockquote()
      break
    case "codeBlock":
      chain.setCodeBlock()
      break
    default:
      return false
  }
  return chain.run()
}

function matchesTarget(node: ProseMirrorNode, target: BlockTurnTarget): boolean {
  switch (target) {
    case "paragraph":
      return node.type.name === "paragraph"
    case "heading1":
      return node.type.name === "heading" && node.attrs.level === 1
    case "heading2":
      return node.type.name === "heading" && node.attrs.level === 2
    case "heading3":
      return node.type.name === "heading" && node.attrs.level === 3
    case "bulletList":
      return node.type.name === "bulletList"
    case "orderedList":
      return node.type.name === "orderedList"
    case "blockquote":
      return node.type.name === "blockquote"
    case "codeBlock":
      return node.type.name === "codeBlock"
    case "horizontalRule":
      return node.type.name === "horizontalRule"
    default:
      return false
  }
}

export function insertSlashForBlock(editor: Editor, pos: number): boolean {
  const located = locateBlock(editor, pos)
  if (!located || !blockShowsGutter(located.node)) return false
  const { node, pos: from } = located
  const emptyParagraph =
    node.type.name === "paragraph" && node.textContent.length === 0
  if (emptyParagraph) {
    return editor.chain().focus().insertContentAt(from + 1, "/").run()
  }
  return editor
    .chain()
    .focus()
    .insertContentAt(from + node.nodeSize, {
      type: "paragraph",
      content: [{ type: "text", text: "/" }],
    })
    .run()
}
