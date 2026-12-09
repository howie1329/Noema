import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { MarkdownManager } from "@tiptap/markdown"
import StarterKit from "@tiptap/starter-kit"

import {
  NoemaAskNode,
  NoteDocument,
} from "../components/shell/editor/noema-ask-node.ts"
import { applyNoteSpan } from "../../../../convex/lib/apply_note_span.ts"
import {
  anchorSnippetFromPrevious,
  noemaAskInsertIndex,
  parseNoemaAskLine,
} from "./noema-ask.ts"

describe("parseNoemaAskLine", () => {
  it("reads a request after @noema in any capitalization", () => {
    assert.deepEqual(parseNoemaAskLine("@noema tighten the opening"), {
      requestText: "tighten the opening",
    })
    assert.deepEqual(parseNoemaAskLine("  @Noema tighten the opening  "), {
      requestText: "tighten the opening",
    })
    assert.deepEqual(parseNoemaAskLine("@NOEMA tighten the opening"), {
      requestText: "tighten the opening",
    })
    assert.deepEqual(parseNoemaAskLine("@ Noema tighten the opening"), {
      requestText: "tighten the opening",
    })
  })

  it("ignores the word alone, typed objects, and a mention inside a sentence", () => {
    assert.equal(parseNoemaAskLine("@noema"), null)
    assert.equal(parseNoemaAskLine("@noema   "), null)
    assert.equal(parseNoemaAskLine("@ Noema"), null)
    assert.equal(parseNoemaAskLine("@type/name"), null)
    assert.equal(parseNoemaAskLine("@noema, now"), null)
    assert.equal(parseNoemaAskLine("Please @noema tighten this"), null)
  })
})

describe("anchorSnippetFromPrevious", () => {
  it("uses the previous block text, trimmed", () => {
    assert.equal(anchorSnippetFromPrevious(null), "")
    assert.equal(anchorSnippetFromPrevious("  Opening line  "), "Opening line")
  })

  it("keeps a short prefix of a long block", () => {
    const snippet = anchorSnippetFromPrevious("a".repeat(800))
    assert.equal(snippet.length, 500)
    assert.equal(snippet, "a".repeat(500))
  })
})

describe("noemaAskInsertIndex", () => {
  const blocks = ["Opening", "Middle paragraph", "Close"]

  it("puts a first ask at the start", () => {
    assert.equal(noemaAskInsertIndex(blocks, ""), 0)
  })

  it("puts the chip after the block that contains the snippet", () => {
    assert.equal(noemaAskInsertIndex(blocks, "Middle"), 2)
  })

  it("puts the chip at the end when the snippet is gone", () => {
    assert.equal(noemaAskInsertIndex(blocks, "Missing"), 3)
  })
})

describe("note ask span fill", () => {
  it("still rejects a missing or repeated quote", () => {
    assert.equal(applyNoteSpan("alpha", "beta", "BETA").status, "missing")
    assert.equal(applyNoteSpan("beta beta", "beta", "BETA").status, "ambiguous")
  })
})

describe("noema ask markdown", () => {
  it("omits the chip from the saved markdown", () => {
    const manager = new MarkdownManager({
      extensions: [
        StarterKit.configure({ document: false }),
        NoteDocument,
        NoemaAskNode,
      ],
    })
    const withChip = manager.serialize({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Hello" }] },
        { type: "noemaAsk", attrs: { proposalId: "ask-1" } },
        { type: "paragraph", content: [{ type: "text", text: "World" }] },
      ],
    })
    const withoutChip = manager.serialize({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Hello" }] },
        { type: "paragraph", content: [{ type: "text", text: "World" }] },
      ],
    })
    assert.equal(withChip, withoutChip)
    assert.equal(withChip.includes("@ Noema"), false)
  })
})
