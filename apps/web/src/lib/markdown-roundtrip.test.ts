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

const samples = [
  "Hello",
  "# Title",
  "## Second",
  "### Third",
  "A **bold** and *italic* and ~~strike~~ and `code`.",
  "> A quote",
  "- one\n- two",
  "1. first\n2. second",
  "```js\nconst n = 1\n```",
  "---",
  "A [link](https://example.com)",
  "Hello\n\n\n\nWorld",
]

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

describe("note markdown round trip", () => {
  it("serialize, parse, serialize is stable for each editor block", () => {
    for (const sample of samples) {
      const editor = createEditor(sample)
      editor.commands.setContent(sample, { contentType: "markdown" })
      const once = editor.getMarkdown()
      editor.commands.setContent(once, { contentType: "markdown" })
      const twice = editor.getMarkdown()
      assert.equal(twice, once, sample)
      assert.equal(once.includes(sample.split("\n")[0] ?? ""), true, once)
      editor.destroy()
    }
  })

  it("joins top-level block markdown into the saved note", () => {
    const editor = createEditor(
      "# Title\n\n- one\n- two\n\n```js\nconst n = 1\n```\n\n> quote",
    )
    const saved = editor.getMarkdown()
    const parts: string[] = []
    editor.state.doc.forEach((node) => {
      parts.push(
        editor.markdown!.serialize({
          type: "doc",
          content: [node.toJSON()],
        }),
      )
    })
    assert.equal(parts.join("\n\n"), saved)
    editor.destroy()
  })
})

it("keeps scoped memory bullets independently editable after a remote refresh", () => {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: [StarterKit.configure({ trailingNode: false }), Markdown],
    content: "",
    contentType: "markdown",
  })
  let updates = 0
  editor.on("update", () => {
    updates++
  })
  const body = "## Preferences\n\n- **TypeScript** for scripts\n- Short replies"
  editor.commands.setContent(body, {
    contentType: "markdown",
    emitUpdate: false,
  })
  assert.equal(editor.getMarkdown(), body)
  assert.equal(updates, 0)
  editor.destroy()
})
