import assert from "node:assert/strict"
import test from "node:test"
import type { Doc, Id } from "@convex/_generated/dataModel"
import { renderToStaticMarkup } from "react-dom/server"
import {
  dayLabel,
  NoteVersionHistory,
  VersionPreview,
} from "./note-version-history"

test("history groups local calendar days across year boundaries", () => {
  const now = new Date(2026, 0, 1, 0, 5)
  assert.equal(dayLabel(now.getTime(), now), "Today")
  assert.equal(
    dayLabel(new Date(2025, 11, 31, 0, 1).getTime(), now),
    "Yesterday",
  )
  assert.notEqual(dayLabel(new Date(2025, 11, 30).getTime(), now), "Yesterday")
})

test("the timeline distinguishes a paired edit and keeps the body in a read-only preview", async () => {
  Object.assign(globalThis, { React: await import("react") })
  const now = Date.now()
  const versions: Doc<"noteVersions">[] = ["after", "before"].map((id) => ({
    _id: id as Id<"noteVersions">,
    _creationTime: now,
    noteId: "note" as Id<"notes">,
    userId: "user" as Id<"users">,
    title: "Slate Plan",
    createdAt: now,
    source: "ai-edit",
    body: "**Private passage**",
  }))
  const html = renderToStaticMarkup(
    <NoteVersionHistory
      versions={versions}
      selected={versions[1]._id}
      onSelect={() => {}}
    />,
  )
  assert.match(html, /After AI edit.*Before AI edit/)
  assert.equal(html.match(/>Today</g)?.length, 1)
  assert.equal(html.match(/aria-current="true"/g)?.length, 1)
  assert.doesNotMatch(html, /Private passage/)
  const preview = renderToStaticMarkup(
    <VersionPreview version={versions[1]} onBack={() => {}} />,
  )
  assert.match(preview, /<strong>Private passage<\/strong>/)
  assert.match(preview, /Back to current/)
  assert.doesNotMatch(preview, /contenteditable|textarea|<input/i)
})
