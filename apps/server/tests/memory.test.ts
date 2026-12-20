import assert from "node:assert/strict"
import test from "node:test"
import {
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
