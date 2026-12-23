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
  )!
  const note = tools.readNote
  assert.match(JSON.stringify(await note({ source: "S2" })), /outside/)
  const listed = await tools.tools.list_folder!.execute!(
    { source: "S1" },
    {} as never,
  )
  assert.match(JSON.stringify(listed), /Plan/)
  assert.doesNotMatch(JSON.stringify(listed), /Self/)
  assert.match(JSON.stringify(await note({ source: "S2" })), /starts in May/)
  moved = true
  assert.match(JSON.stringify(await note({ source: "S2" })), /moved/)
  remaining = 0
  assert.match(JSON.stringify(await note({ source: "S2" })), /budget/)
  const next = await resolveSources(client, "current", link, undefined)
  const expired = next.tools(
    () => 9999,
    () => {},
  )
  assert.match(
    JSON.stringify(await expired.readNote({ source: "S2" })),
    /outside/,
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
  assert.ok(options.tools.search_workspace)
  assert.equal(options.tools.edit_note, undefined)
  assert.equal(options.tools.summarize_note, undefined)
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
  )!.tools.read_chat!.execute!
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

test("a mention in note chat must be read by key before current-note reads", async () => {
  const client = {
    query: async () => ({ title: "B", body: "Referenced text" }),
  } as unknown as ConvexHttpClient
  const sources = await resolveSources(client, "chat", "[B](noema://note/b)", {
    mentions: [{ kind: "note", id: "b" }],
  })
  const options = await prepareNoteRequest({
    client,
    chatId: "chat",
    sources,
    model: getDefaultModelId(),
    note: {
      _id: "a",
      title: "A",
      body: "Current text",
      userId: "owner",
      updatedAt: 1,
    },
    request: sources.request,
    instructions: "",
    messages: [{ role: "user", content: sources.request }],
  })
  const step = (stepNumber: number) =>
    options.prepareStep({
      stepNumber,
      responseMessages: [],
      steps: [],
    } as never)
  const first = await step(0)
  assert.equal(first?.toolChoice, "required")
  assert.deepEqual(first?.activeTools, [
    "read_note",
    "read_chat",
    "list_folder",
  ])
  const read = (input: object) =>
    options.tools.read_note!.execute!(input, {} as never)
  assert.match(JSON.stringify(await read({})), /error/)
  assert.match(JSON.stringify(await read({ source: "S1" })), /Referenced text/)
  await step(1)
  assert.match(JSON.stringify(await read({ source: "S9" })), /outside/)
  assert.match(JSON.stringify(await read({})), /Current text/)
  assert.ok(options.tools.edit_note)
  assert.deepEqual(
    await options.tools.summarize_note!.execute!({ noteId: "b" }, {} as never),
    { error: "Could not summarize the entire note. Try again." },
  )
})

test("saved source receipts keep links without passage text", async () => {
  const { compactParts } = await import("../src/chat.js")
  const source = { kind: "note", id: "b", title: "B" }
  for (const type of [
    "tool-read_note",
    "tool-read_mentioned_note",
    "tool-read_chat",
    "tool-list_folder",
    "tool-list_mentioned_folder",
    "tool-read_mentioned_chat",
  ]) {
    const [saved] = compactParts([
      {
        type,
        state: "output-available",
        input: { source: "S1" },
        output: { source, data: "private passage" },
      } as never,
    ])
    assert.deepEqual((saved as { output: unknown }).output, {
      source,
      error: undefined,
    })
  }
  const [current] = compactParts([
    {
      type: "tool-read_note",
      state: "output-available",
      input: {},
      output: { id: "a", passages: ["private"] },
    } as never,
  ])
  assert.equal((current as { output: { id: string } }).output.id, "a")
  assert.doesNotMatch(JSON.stringify(current), /private/)
})

test("search is optional, uses scoped keys, and never persists excerpts", async () => {
  const client = {
    action: async (_: unknown, args: unknown) => {
      assert.deepEqual(args, { chatId: "current", text: "decision" })
      return {
        keywordOnly: true,
        hits: [
          {
            id: "c",
            kind: "chat",
            title: "Meeting",
            updatedAt: 100,
            excerpt: "private",
            messageId: "m",
          },
        ],
      }
    },
    query: async (_: unknown, args: Record<string, unknown>) => {
      assert.equal(args.origin, "current")
      assert.equal(args.anchor, "m")
      return {
        title: "Meeting",
        messages: [{ role: "assistant", text: "Clerk" }],
      }
    },
  } as unknown as ConvexHttpClient
  const sources = await resolveSources(client, "current", "decision", undefined)
  const options = await prepareNoteRequest({
    client,
    chatId: "current",
    sources,
    model: getDefaultModelId(),
    request: "decision",
    instructions: "",
    messages: [{ role: "user", content: "decision" }],
  })
  const first = await options.prepareStep({
    stepNumber: 0,
    responseMessages: [],
    steps: [],
  } as never)
  assert.equal(first?.toolChoice, "auto")
  const output = await options.tools.search_workspace!.execute!(
    { query: "decision" },
    {} as never,
  )
  assert.match(JSON.stringify(output), /S1/)
  assert.doesNotMatch(JSON.stringify(output), /messageId/)
  const read = await options.tools.read_chat!.execute!(
    { source: "S1" },
    {} as never,
  )
  assert.match(JSON.stringify(read), /Clerk/)
  const { compactParts } = await import("../src/chat.js")
  assert.doesNotMatch(
    JSON.stringify(
      compactParts([
        {
          type: "tool-search_workspace",
          output,
          input: { query: "decision" },
        } as never,
      ]),
    ),
    /private|decision/,
  )
})
