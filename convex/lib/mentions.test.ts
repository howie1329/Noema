import { expect, it } from "vitest"

import {
  mentionMarkdown,
  parseMentionHref,
  parseMentions,
  stripMentionUrls,
} from "./mentions"

it("parses mention links and leaves ordinary links alone", () => {
  const body = [
    mentionMarkdown("note", "note-1", "Q3 plan"),
    mentionMarkdown("chat", "chat-1", "Launch thread"),
    mentionMarkdown("folder", "folder-1", "Roadmap"),
    "[Site](https://example.com)",
    mentionMarkdown("note", "note-1", "Q3 plan"),
  ].join("\n")
  expect(parseMentions(body)).toEqual([
    { kind: "note", id: "note-1", label: "Q3 plan" },
    { kind: "chat", id: "chat-1", label: "Launch thread" },
    { kind: "folder", id: "folder-1", label: "Roadmap" },
    { kind: "note", id: "note-1", label: "Q3 plan" },
  ])
  expect(parseMentionHref("noema://chat/chat-1")).toEqual({
    kind: "chat",
    id: "chat-1",
  })
  expect(parseMentionHref("https://example.com")).toBeNull()
  expect(stripMentionUrls(body)).toBe(
    [
      "Q3 plan",
      "Launch thread",
      "Roadmap",
      "[Site](https://example.com)",
      "Q3 plan",
    ].join("\n"),
  )
})

it("drops brackets from a mention label", () => {
  expect(mentionMarkdown("note", "abc", " [Plan] ")).toBe(
    "[Plan](noema://note/abc)",
  )
  expect(mentionMarkdown("note", "abc", "   ")).toBe(
    "[Untitled](noema://note/abc)",
  )
})
