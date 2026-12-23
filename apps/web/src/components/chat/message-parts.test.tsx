import assert from "node:assert/strict"
import test from "node:test"
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { MessagePartsRenderer } from "./message-parts"

test("a note read followed by an edit renders a separate edit card", () => {
  Object.assign(globalThis, { React })
  for (const type of ["tool-editNote", "tool-edit_note"] as const) {
    const html = renderToStaticMarkup(
      <MessagePartsRenderer
        role="assistant"
        parts={[
          {
            type: "tool-read_note",
            toolCallId: "read",
            state: "output-available",
            input: {},
            output: { id: "a" },
          },
          { type, toolCallId: "edit", state: "input-available", input: {} },
        ]}
      />,
    )
    assert.match(html, /Editing note…/)
  }
})

test("search activity keeps excerpts out of the rendered transcript", () => {
  Object.assign(globalThis, { React })
  for (const state of ["input-available", "output-available", "output-error"] as const) {
    const html = renderToStaticMarkup(
      <MessagePartsRenderer
        role="assistant"
        parts={[{
          type: "tool-search_workspace",
          toolCallId: "search",
          state,
          input: { query: "private query" },
          output: { hits: [{ excerpt: "private passage" }] },
        } as never]}
      />,
    )
    assert.doesNotMatch(html, /private/)
    if (state === "input-available") assert.match(html, /Searching workspace/)
  }
})
