import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { Window } from "happy-dom"

import { Editor } from "@tiptap/core"
import { Markdown } from "@tiptap/markdown"
import StarterKit from "@tiptap/starter-kit"

import {
  NoteDocument,
  NoemaAskNode,
} from "../components/shell/editor/noema-ask-node.ts"
import { spliceAiEdits } from "./ai-edit-splice.ts"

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

describe("spliceAiEdits", () => {
  it("replaces one top-level block", () => {
    const editor = createEditor("Hello\n\nWorld")
    const result = spliceAiEdits(editor, [
      { oldMarkdown: "Hello", newMarkdown: "Hi" },
    ])
    assert.equal(result.ok, true)
    assert.equal(editor.getMarkdown(), "Hi\n\nWorld")
    editor.destroy()
  })

  it("replaces a contiguous run of blocks", () => {
    const editor = createEditor("Hello\n\nWorld\n\nTail")
    const result = spliceAiEdits(editor, [
      { oldMarkdown: "Hello\n\nWorld", newMarkdown: "Joined" },
    ])
    assert.equal(result.ok, true)
    assert.equal(editor.getMarkdown(), "Joined\n\nTail")
    editor.destroy()
  })

  it("appends when oldMarkdown is empty", () => {
    const editor = createEditor("Hello")
    const result = spliceAiEdits(editor, [
      { oldMarkdown: "", newMarkdown: "Tail" },
    ])
    assert.equal(result.ok, true)
    assert.equal(editor.getMarkdown(), "Hello\n\nTail")
    editor.destroy()
  })

  it("appends into an empty note", () => {
    const editor = createEditor("")
    const result = spliceAiEdits(editor, [
      { oldMarkdown: "", newMarkdown: "Tail" },
    ])
    assert.equal(result.ok, true)
    assert.equal(editor.getMarkdown(), "Tail")
    editor.destroy()
  })

  it("reports a missing quote and leaves the note", () => {
    const editor = createEditor("Hello")
    const result = spliceAiEdits(editor, [
      { oldMarkdown: "Missing", newMarkdown: "Hi" },
    ])
    assert.deepEqual(result, { ok: false, error: "missing" })
    assert.equal(editor.getMarkdown(), "Hello")
    editor.destroy()
  })

  it("reports an ambiguous quote and leaves the note", () => {
    const editor = createEditor("Same\n\nSame")
    const result = spliceAiEdits(editor, [
      { oldMarkdown: "Same", newMarkdown: "Different" },
    ])
    assert.deepEqual(result, { ok: false, error: "ambiguous" })
    assert.equal(editor.getMarkdown(), "Same\n\nSame")
    editor.destroy()
  })

  it("replaces a list and a code fence", () => {
    const markdown = "- one\n- two\n\n```js\nconst n = 1\n```"
    const editor = createEditor(markdown)
    assert.equal(editor.getMarkdown(), markdown)
    const result = spliceAiEdits(editor, [
      { oldMarkdown: "- one\n- two", newMarkdown: "- alpha" },
      {
        oldMarkdown: "```js\nconst n = 1\n```",
        newMarkdown: "```js\nconst n = 2\n```",
      },
    ])
    assert.equal(result.ok, true)
    const edited = editor.getMarkdown()
    assert.match(edited, /^- alpha\n\n```js\nconst n = 2\n```/)
    editor.commands.setContent(edited, { contentType: "markdown" })
    assert.equal(editor.getMarkdown(), edited)
    editor.destroy()
  })

  it("undoes every edit in the call with one undo", () => {
    const editor = createEditor("Hello\n\nWorld")
    const result = spliceAiEdits(editor, [
      { oldMarkdown: "Hello", newMarkdown: "Hi" },
      { oldMarkdown: "World", newMarkdown: "There" },
    ])
    assert.equal(result.ok, true)
    assert.equal(editor.getMarkdown(), "Hi\n\nThere")
    assert.equal(editor.commands.undo(), true)
    assert.equal(editor.getMarkdown(), "Hello\n\nWorld")
    editor.destroy()
  })

  it("keeps a selection that sits outside the changed range", () => {
    const editor = createEditor("Hello\n\nWorld")
    let worldAt = -1
    editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === "World") worldAt = pos
    })
    assert.ok(worldAt > 0)
    editor.commands.setTextSelection(worldAt + 1)
    const result = spliceAiEdits(editor, [
      { oldMarkdown: "Hello", newMarkdown: "Hi there" },
    ])
    assert.equal(result.ok, true)
    const parent = editor.state.doc.resolve(editor.state.selection.from).parent
    assert.equal(parent.textContent, "World")
    editor.destroy()
  })
})
