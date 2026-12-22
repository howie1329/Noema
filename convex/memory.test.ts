/// <reference types="vite/client" />
import { convexTest } from "convex-test"
import { afterEach, beforeEach, vi, expect, it } from "vitest"
import { sections } from "./lib/memory_sections"
import { api, internal } from "./_generated/api"
import schema from "./schema"

const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"])
beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})
const personal = { projectId: null }
async function setup() {
  const t = convexTest(schema, modules)
  const owner = t.withIdentity({ tokenIdentifier: "owner", subject: "owner" })
  const other = t.withIdentity({ tokenIdentifier: "other", subject: "other" })
  const userId = await owner.mutation(api.users.ensureCurrent, {})
  await other.mutation(api.users.ensureCurrent, {})
  const projectId = await t.run(({ db }) =>
    db.insert("projects", {
      userId,
      name: "Project",
      archived: false,
      updatedAt: 1,
    })
  )
  const source = await t.run(({ db }) =>
    db.insert("chats", {
      userId,
      projectId,
      title: "Test",
      modelId: "test",
      pinned: false,
      updatedAt: 1,
    })
  )
  return { t, owner, other, projectId, source }
}
it("creates lazily, checks first writers and clears context immediately", async () => {
  const { t, owner, source } = await setup()
  expect(await owner.query(api.memory.get, personal)).toEqual({
    revision: 0,
    body: "",
  })
  const first = { ...personal, revision: 0, body: "TypeScript" }
  expect(await owner.mutation(api.memory.save, { ...first, body: " " })).toBe(
    "unchanged"
  )
  expect(
    await t.run(({ db }) => db.query("memoryDocuments").first())
  ).toBeNull()
  await owner.mutation(api.memory.save, { ...first, chatId: source })
  expect(await owner.mutation(api.memory.save, first)).toBe("conflict")
  await owner.mutation(api.memory.save, { ...personal, body: "", revision: 1 })
  expect((await owner.query(api.memory.context, { source }))?.personal).toEqual(
    { revision: 2, body: "" }
  )
})
it("isolates accounts and folders and follows archive, settings and moves", async () => {
  const { owner, other, projectId, source, t } = await setup()
  const save = { projectId, revision: 0, body: "Python", chatId: source }
  await owner.mutation(api.memory.save, save)
  const context = () => owner.query(api.memory.context, { source })
  expect((await context())?.folder?.body).toBe("Python")
  await expect(other.query(api.memory.get, { projectId })).rejects.toThrow()
  expect(await other.query(api.memory.context, { source })).toBeNull()
  await owner.mutation(api.memory.setEnabled, { enabled: false })
  expect(await context()).toBeNull()
  expect((await owner.query(api.memory.get, { projectId }))?.body).toBe(
    "Python"
  )
  await owner.mutation(api.memory.setEnabled, { enabled: true })
  await t.run(({ db }) => db.patch(projectId, { archived: true }))
  expect((await context())?.folder).toBeNull()
  await t.run(({ db }) => db.patch(projectId, { archived: false }))
  expect((await context())?.folder?.body).toBe("Python")
  await t.run(({ db }) => db.patch(source, { projectId: undefined }))
  expect((await context())?.folder).toBeNull()
  expect(
    await owner.mutation(api.memory.save, {
      ...save,
      revision: 1,
      body: "wrong",
    })
  ).toBe("conflict")
})
it("undo preserves unrelated edits and refuses overlaps or another owner", async () => {
  const { owner, other } = await setup()
  const save = (revision: number, body: string) =>
    owner.mutation(api.memory.save, { ...personal, revision, body })
  await save(0, "A\nB")
  const edit = await save(1, "A\nC")
  if (typeof edit === "string") throw new Error(edit)
  const args = { changeId: edit.changeId }
  expect(await other.mutation(api.memory.undo, args)).toBe("conflict")
  await save(2, "X\nA\nC")
  await owner.mutation(api.memory.undo, args)
  expect((await owner.query(api.memory.get, personal))?.body).toBe("X\nA\nB")
  expect(await owner.mutation(api.memory.undo, args)).toBe("conflict")
  const next = await save(4, "X\nD\nB")
  if (typeof next === "string") throw new Error(next)
  await save(5, "X\nE\nB")
  expect(
    await owner.mutation(api.memory.undo, { changeId: next.changeId })
  ).toBe("conflict")
})

it("expires history without touching current Markdown", async () => {
  const { owner, t } = await setup()
  const edit = await owner.mutation(api.memory.save, {
    ...personal,
    revision: 0,
    body: "Current",
  })
  if (typeof edit === "string") throw new Error(edit)
  const args = { changeId: edit.changeId }
  expect(await owner.query(api.memory.changeStatus, args)).toBe("active")
  await t.finishAllScheduledFunctions(vi.runAllTimers)
  expect(await owner.query(api.memory.changeStatus, args)).toBeNull()
  expect((await owner.query(api.memory.get, personal))?.body).toBe("Current")
})

it("bounds long passages and preserves unicode and nested headings", () => {
  const text =
    "# Project\n" + "a".repeat(510) + "\n\n## Database\n" + "🙂".repeat(2000)
  const parts = sections(text)
  expect(parts.map((p) => text.slice(p.start, p.end)).join("")).toBe(text)
  expect(parts.at(-1)?.heading).toBe("Project / Database")
  for (const p of parts)
    expect(text.slice(p.start, p.end)).not.toMatch(
      /^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/
    )
})
it("invalidates old matches on edits, moves and pause cycles", async () => {
  const { owner, t, source, projectId, other } = await setup()
  const body = "Use Convex for storage"
  await owner.mutation(api.memory.save, { projectId, revision: 0, body })
  const doc = await t.run(({ db }) => db.query("memoryDocuments").first())
  const job = { documentId: doc!._id, revision: 1, generation: 0 }
  const part = {
    heading: "",
    start: 0,
    end: body.length,
    embedding: Array(1536).fill(0.01),
    hash: "abc",
  }
  await t.mutation(internal.memoryIndex.publish, { ...job, parts: [part] })
  const row = await t.run(({ db }) => db.query("memoryEntries").first())
  const args = {
    source,
    request: "database",
    matches: [{ id: row!._id, score: 0.8 }],
  }
  const read = () => owner.query(internal.memoryRetrieval.candidates, args)
  expect((await read()).results[0].text).toBe(body)
  expect(
    (await other.query(internal.memoryRetrieval.candidates, args)).results
  ).toEqual([])
  await t.run(({ db }) => db.patch(source, { projectId: undefined }))
  expect((await read()).results).toEqual([])
  await t.run(({ db }) => db.patch(source, { projectId }))
  await owner.mutation(api.memory.setEnabled, { enabled: false })
  expect((await read()).results).toEqual([])
  await owner.mutation(api.memory.save, {
    projectId,
    revision: 1,
    body: "Use a new database",
  })
  await owner.mutation(api.memory.setEnabled, { enabled: true })
  expect(
    await t.query(internal.memoryIndex.pending, { ...job, revision: 2 })
  ).toBe(false)
  expect((await read()).results[0].text).toBe("Use a new database")
  await t.mutation(internal.memoryIndex.publish, { ...job, parts: [part] })
  expect((await read()).results[0].text).toBe("Use a new database")
  const current = { ...job, revision: 2, generation: 2 }
  expect((await t.query(internal.memoryIndex.load, current))?.hashes).toEqual([
    "abc",
  ])
  await owner.mutation(api.memory.save, { projectId, revision: 2, body: "" })
  expect((await read()).results).toEqual([])
})

vi.mock("./lib/embedding_provider", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("./lib/embedding_provider")>()
  const vector = (text: string) =>
    Array.from({ length: 1536 }, (_, i) =>
      Number(i === (/Convex|database/.test(text) ? 0 : 1))
    )
  return {
    ...actual,
    request: vi.fn(async (texts: string[]) => texts.map(vector)),
    queryVector: vi.fn(async (text: string) => vector(text)),
  }
})

it("indexes changed passages only, ranks paraphrases and falls back during outages", async () => {
  const provider = await import("./lib/embedding_provider")
  const { t, owner, source } = await setup()
  const save = async (revision: number, detail: string) => {
    await owner.mutation(api.memory.save, {
      ...personal,
      revision,
      body: "Tea. ".repeat(120) + "\n\n" + detail,
    })
    const doc = await t.run(({ db }) => db.query("memoryDocuments").first())
    await t.action(internal.generateEmbedding.indexMemory, {
      documentId: doc!._id,
      revision: revision + 1,
      generation: 0,
    })
  }
  await save(0, "Store data in Convex.")
  await save(1, "Persist data in Convex.")
  expect(vi.mocked(provider.request).mock.calls.at(-1)?.[0]).toHaveLength(1)
  const read = (request: string) =>
    owner.action(api.memoryRetrieval.retrieve, { source, request })
  expect((await read("database"))[0]?.text).toContain("Persist data")
  vi.mocked(provider.queryVector).mockRejectedValueOnce(new Error("timeout"))
  expect((await read("Convex")).map((p) => p.text)).toEqual([
    "Persist data in Convex.",
  ])
  expect((await read("database"))[0]?.text).toContain("Persist data")
})
