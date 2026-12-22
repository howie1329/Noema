import assert from "node:assert/strict"
import { countTokens } from "../src/token-budget.js"
import test from "node:test"
import {
  packMemory,
  selectMemory,
  editMemory,
  explicitCommand,
  memoryText,
  memoryTool,
} from "../src/memory.js"

test("only explicit requests enable memory edits", () => {
  for (const request of [
    "Remember my preference",
    "Please forget this",
    "Update my memory to use Go",
  ])
    assert.ok(explicitCommand(request))
  for (const request of [
    "What do you remember?",
    "Remember when we went to Paris?",
    "Summarize: remember this",
    "I prefer Python",
    "Don't forget this",
  ])
    assert.ok(!explicitCommand(request))
})
test("edits exactly one unique line", () => {
  assert.equal(editMemory("A", "", "B"), "A\nB")
  assert.equal(editMemory("A\nB", "B", "C"), "A\nC")
  assert.equal(editMemory("A\nB", "A", ""), "B")
  assert.equal(editMemory("A\nA", "A", ""), null)
  assert.equal(editMemory("A", "B", ""), null)
})
test("includes labeled current documents within budget", () => {
  const personal = { body: "TypeScript", revision: 1 }
  const folder = { body: "Python", revision: 2 }
  const context = { personal, folder, projectId: "abc" }
  assert.match(
    memoryText(context),
    /Folder memory.*Python.*Personal memory.*TypeScript/s,
  )
  assert.doesNotMatch(
    memoryText({
      ...context,
      folder: { ...folder, body: "Python ".repeat(3000) },
    }),
    /Python/,
  )
  assert.equal(memoryText(null), "")
})

test("chat writes bind the source and revision, and cannot replay or silently switch scope", async () => {
  const writes: unknown[] = []
  const client = {
    mutation: async (_: unknown, args: unknown) => {
      writes.push(args)
      return { changeId: "edit", revision: 4 }
    },
  } as unknown as Parameters<typeof memoryTool>[0]
  const memory = {
    personal: { body: "", revision: 0 },
    folder: { body: "- Python", revision: 3 },
    projectId: "folder",
  }
  const input = {
    scope: "folder" as const,
    previous: "- Python",
    replacement: "- Go",
  }
  const opts = { toolCallId: "call", messages: [] }
  const tool = memoryTool(client, "chat", "folder", memory)
  assert.deepEqual(await tool.execute!(input, opts), {
    action: "update",
    projectId: "folder",
    changeId: "edit",
  })
  await tool.execute!(input, opts)
  await memoryTool(client, "loose", undefined, null).execute!(input, opts)
  assert.deepEqual(writes, [
    { chatId: "chat", projectId: "folder", revision: 3, body: "- Go" },
  ])
})

test("adaptive retrieval respects framing, exact fit and zero space", async () => {
  const memory = {
    personal: { body: "Use Convex", revision: 1 },
    folder: null,
    projectId: null,
  }
  const full = memoryText(memory)
  let calls = 0
  const client = {
    action: async () => {
      calls++
      return [{ folder: false, text: "Go", score: 1 }]
    },
  } as never
  const read = (space: number) =>
    selectMemory(client, "source", memory, "database", space)
  assert.equal(await read(64 + countTokens(full)), full)
  assert.equal(await read(64), "")
  assert.equal(calls, 0)
  const output = await read(63 + countTokens(full))
  assert.ok(countTokens(output) < countTokens(full))
  assert.equal(calls, 1)
})
test("folder bias only breaks near ties and duplicate passages appear once", () => {
  const personal = { folder: false, text: "personal fact", score: 0.8 }
  const folder = { folder: true, text: "folder fact", score: 0.79 }
  const text = packMemory([personal, folder, personal], 2000)
  assert.match(text, /^Folder/)
  assert.equal(text.split("personal fact").length, 2)
  assert.match(
    packMemory([{ ...personal, score: 0.95 }, folder], 2000),
    /^Personal/,
  )
  assert.equal(packMemory([personal], 1), "")
})
