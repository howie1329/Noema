import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { Window } from "happy-dom"

import { Editor } from "@tiptap/core"
import { Markdown } from "@tiptap/markdown"
import StarterKit from "@tiptap/starter-kit"
import { mentionMarkdown } from "../../../../../../convex/lib/mentions.ts"
import { NoteDocument } from "./noema-ask-node.ts"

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
      StarterKit.configure({
        document: false,
        link: { protocols: ["noema"] },
      }),
      NoteDocument,
      Markdown,
    ],
    content: markdown,
    contentType: "markdown",
  })
}

describe("mention markdown", () => {
  it("keeps a noema link through save and reopen", () => {
    const markdown = `See ${mentionMarkdown("note", "kd7note", "Q3 plan")}`
    const editor = createEditor(markdown)
    const saved = editor.getMarkdown().trim()
    assert.equal(saved, markdown)
    const anchor = editor.view.dom.querySelector("a")
    assert.equal(anchor?.getAttribute("href"), "noema://note/kd7note")
    const reopened = createEditor(saved)
    assert.equal(reopened.getMarkdown().trim(), markdown)
    reopened.destroy()
    editor.destroy()
  })

  it("inserts a mention mark that serializes to a noema link", () => {
    const editor = createEditor("")
    editor
      .chain()
      .focus()
      .insertContentAt({ from: 1, to: 1 }, [
        {
          type: "text",
          text: "Q3 plan",
          marks: [{ type: "link", attrs: { href: "noema://note/kd7note" } }],
        },
        { type: "text", text: " " },
      ])
      .run()
    assert.equal(
      editor.getMarkdown().trim(),
      mentionMarkdown("note", "kd7note", "Q3 plan"),
    )
    assert.equal(
      editor.view.dom.querySelector("a")?.getAttribute("href"),
      "noema://note/kd7note",
    )
    editor.destroy()
  })
})
