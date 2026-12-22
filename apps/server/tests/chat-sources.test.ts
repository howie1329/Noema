import assert from "node:assert/strict"
import test from "node:test"
import type { ConvexHttpClient } from "convex/browser"
import { resolveSources, visibleLabels } from "../src/chat-sources.js"
import { prepareNoteRequest } from "../src/chat-tools.js"
import { getDefaultModelId } from "../src/models.js"

const link = "[Old name](noema://folder/f)"
const meta = { mentions: [{ kind: "folder", id: "f", label: "Old name" }] }
test("a folder grants reads only for listed items, only for the current turn", async () => {
  let moved = false
  const client = {
    query: async (
      _: unknown,
      args: {
        id: string
        parent?: string
        collection?: string
        read?: boolean
      },
    ) => {
      if (args.id === "f")
        return {
          title: "Renamed",
          items:
            args.collection === "notes"
              ? [{ id: "n", kind: "note", title: "Plan" }]
              : [{ id: "current", kind: "chat", title: "Self" }],
        }
      assert.equal(args.id, "n")
      assert.equal(args.parent, "f")
      return moved ? null : { title: "Plan", body: "Project starts in May" }
    },
  } as unknown as ConvexHttpClient
  const turn = await resolveSources(client, "current", link, meta)
  assert.match(turn.request, /Renamed/)
  assert.doesNotMatch(turn.request, /Old name/)
  let remaining = 8000
  const tools = turn.tools(
    () => remaining,
    (n) => {
      remaining -= n
    },
  )
  const note = tools.read_mentioned_note!.execute!
  assert.match(
    JSON.stringify(await note({ source: "S2" }, {} as never)),
    /outside/,
  )
  const listed = await tools.list_mentioned_folder!.execute!(
    { source: "S1" },
    {} as never,
  )
  assert.match(JSON.stringify(listed), /Plan/)
  assert.doesNotMatch(JSON.stringify(listed), /Self/)
  assert.match(
    JSON.stringify(await note({ source: "S2" }, {} as never)),
    /starts in May/,
  )
  moved = true
  assert.match(
    JSON.stringify(await note({ source: "S2" }, {} as never)),
    /moved/,
  )
  remaining = 0
  assert.match(
    JSON.stringify(await note({ source: "S2" }, {} as never)),
    /budget/,
  )
  const next = await resolveSources(client, "current", link, undefined)
  assert.deepEqual(
    next.tools(
      () => 9999,
      () => {},
    ),
    {},
  )
  assert.equal(visibleLabels(link), "Old name")
  const options = await prepareNoteRequest({
    client,
    chatId: "current",
    model: getDefaultModelId(),
    request: "again",
    messages: [{ role: "user", content: "again" }],
    instructions: "",
    sources: next,
  })
  assert.equal(options.tools.read_note, undefined)
})
test("unavailable sources and self references grant no access", async () => {
  const client = { query: async () => null } as unknown as ConvexHttpClient
  const turn = await resolveSources(
    client,
    "current",
    link + " [self](noema://chat/current)",
    { mentions: [...meta.mentions, { kind: "chat", id: "current" }] },
  )
  assert.equal(turn.enabled, false)
  assert.match(turn.request, /unavailable/)
})
test("chat reads use only issued cursors and return source receipts", async () => {
  const client = {
    query: async (_: unknown, args: { cursor?: string }) => ({
      title: "Decisions",
      next: "older",
      messages: [{ role: "user", text: args.cursor ? "earlier" : "latest" }],
    }),
  } as unknown as ConvexHttpClient
  const turn = await resolveSources(
    client,
    "other",
    "[Decisions](noema://chat/c)",
    { mentions: [{ kind: "chat", id: "c" }] },
  )
  const read = turn.tools(
    () => 9000,
    () => {},
  ).read_mentioned_chat!.execute!
  assert.match(
    JSON.stringify(await read({ source: "S1", page: 1 }, {} as never)),
    /unavailable/,
  )
  const result = await read({ source: "S1" }, {} as never)
  assert.match(JSON.stringify(result), /latest/)
  assert.match(JSON.stringify(result), /Decisions/)
  assert.match(
    JSON.stringify(await read({ source: "S1", page: 1 }, {} as never)),
    /earlier/,
  )
})
