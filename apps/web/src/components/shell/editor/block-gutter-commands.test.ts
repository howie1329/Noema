import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { Window } from "happy-dom"

import { Editor } from "@tiptap/core"
import { Markdown } from "@tiptap/markdown"
import type { Node as ProseMirrorNode } from "@tiptap/pm/model"
import StarterKit from "@tiptap/starter-kit"

import {
  blockShowsGutter,
  deleteBlock,
  duplicateBlock,
  insertSlashForBlock,
  turnBlockInto,
} from "./block-gutter-commands.ts"
import { NoteDocument, NoemaAskNode } from "./noema-ask-node.ts"

const dom = new Window()
const globals = globalThis as unknown as Record<string, unknown>
globals.window = dom
globals.document = dom.document
globals.Node = dom.Node
globals.HTMLElement = dom.HTMLElement
globals.DOMParser = dom.DOMParser
globals.MutationObserver = dom.MutationObserver
globals.getSelection = () => dom.getSelection()
globals.requestAnimationFrame = (callback: FrameRequestCallback) =>
  setTimeout(() => callback(0), 0) as unknown as number

function createEditor(markdown: string) {
  const element = document.createElement("div")
  document.body.append(element)
  return new Editor({
    element,
    extensions: [
      StarterKit.configure({ document: false }),
      NoteDocument,
      NoemaAskNode,
      Markdown,
    ],
    content: markdown,
    contentType: "markdown",
  })
}

function topLevel(editor: Editor, index: number) {
  const blocks: { node: ProseMirrorNode; pos: number }[] = []
  editor.state.doc.forEach((node, offset) => {
    blocks.push({ node, pos: offset })
  })
  const found = blocks.at(index)
  if (found === undefined) throw new Error(`missing block ${index}`)
  return found
}

describe("block gutter commands", () => {
  it("hides the gutter on an ask chip and shows it on a paragraph", () => {
    const editor = createEditor("Hello")
    const paragraph = topLevel(editor, 0)
    assert.equal(blockShowsGutter(paragraph.node), true)
    editor.commands.insertContentAt(editor.state.doc.content.size, {
      type: "noemaAsk",
      attrs: { proposalId: "ask-1", lineText: "@noema hi" },
    })
    const ask = topLevel(editor, 1)
    assert.equal(ask.node.type.name, "noemaAsk")
    assert.equal(blockShowsGutter(ask.node), false)
    assert.equal(blockShowsGutter(null), false)
    const saved = editor.getMarkdown()
    assert.equal(saved.includes("@noema"), false)
    assert.equal(duplicateBlock(editor, ask.pos), false)
    assert.equal(editor.getMarkdown(), saved)
    editor.destroy()
  })

  it("duplicates a top-level block after itself", () => {
    const editor = createEditor("Hello\n\nWorld")
    const first = topLevel(editor, 0)
    assert.equal(duplicateBlock(editor, first.pos), true)
    assert.equal(editor.getMarkdown(), "Hello\n\nHello\n\nWorld")
    assert.equal(editor.commands.undo(), true)
    assert.equal(editor.getMarkdown(), "Hello\n\nWorld")
    editor.destroy()
  })

  it("deletes one block and leaves an empty paragraph when it was the only one", () => {
    const only = createEditor("Hello")
    assert.equal(deleteBlock(only, topLevel(only, 0).pos), true)
    assert.equal(only.getMarkdown(), "")
    assert.equal(only.state.doc.childCount, 1)
    assert.equal(only.state.doc.firstChild?.type.name, "paragraph")
    only.destroy()

    const pair = createEditor("Hello\n\nWorld")
    assert.equal(deleteBlock(pair, topLevel(pair, 0).pos), true)
    assert.equal(pair.getMarkdown(), "World")
    pair.destroy()
  })

  it("turns a paragraph into a heading and a list", () => {
    const heading = createEditor("Hello")
    assert.equal(
      turnBlockInto(heading, topLevel(heading, 0).pos, "heading2"),
      true,
    )
    const headingNode = heading.state.doc.firstChild
    assert.ok(headingNode)
    assert.equal(headingNode.type.name, "heading")
    assert.equal(headingNode.attrs.level, 2)
    assert.equal(heading.getMarkdown(), "## Hello\n\n")
    heading.destroy()

    const list = createEditor("Hello")
    assert.equal(turnBlockInto(list, topLevel(list, 0).pos, "bulletList"), true)
    const listNode = list.state.doc.firstChild
    assert.ok(listNode)
    assert.equal(listNode.type.name, "bulletList")
    assert.equal(list.getMarkdown(), "- Hello\n\n")
    list.destroy()
  })

  it("opens the slash query in an empty paragraph and after a filled block", () => {
    const empty = createEditor("")
    assert.equal(insertSlashForBlock(empty, topLevel(empty, 0).pos), true)
    assert.equal(empty.state.doc.childCount, 1)
    assert.equal(empty.state.doc.firstChild?.textContent, "/")
    empty.destroy()

    const filled = createEditor("Hello")
    assert.equal(insertSlashForBlock(filled, topLevel(filled, 0).pos), true)
    assert.equal(filled.state.doc.childCount, 2)
    assert.equal(filled.state.doc.firstChild?.textContent, "Hello")
    assert.equal(filled.state.doc.lastChild?.textContent, "/")
    filled.destroy()
  })

  it("moves a top-level block in one undo step", () => {
    const editor = createEditor("Hello\n\nWorld")
    const first = topLevel(editor, 0)
    const node = editor.state.doc.nodeAt(first.pos)
    assert.ok(node)
    const from = first.pos
    const to = from + node.nodeSize
    const slice = editor.state.doc.slice(from, to)
    const tr = editor.state.tr.delete(from, to)
    tr.insert(tr.mapping.map(editor.state.doc.content.size), slice.content)
    editor.view.dispatch(tr)
    assert.equal(editor.getMarkdown(), "World\n\nHello")
    assert.equal(editor.commands.undo(), true)
    assert.equal(editor.getMarkdown(), "Hello\n\nWorld")
    editor.destroy()
  })
})

describe("note selection formatting", () => {
  for (const mark of ["bold", "italic", "strike", "code", "link"]) {
    it("preserves " + mark + " through undo, redo and Markdown reopen", () => {
      const editor = createEditor("Hello world")
      const attrs =
        mark === "link" ? { href: "https://example.com" } : undefined
      editor
        .chain()
        .setTextSelection({ from: 1, to: 6 })
        .toggleMark(mark, attrs)
        .run()
      const saved = editor.getMarkdown()
      assert.notEqual(saved, "Hello world")
      editor.commands.undo()
      assert.equal(editor.getMarkdown(), "Hello world")
      editor.commands.redo()
      assert.equal(editor.getMarkdown(), saved)
      const reopened = createEditor(saved)
      reopened.commands.setTextSelection(3)
      assert.ok(reopened.isActive(mark))
      assert.equal(reopened.getMarkdown(), saved)
      reopened.destroy()
      editor.destroy()
    })
  }
})
