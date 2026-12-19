/// <reference types="vite/client" />
import { createHash } from "node:crypto"
import { convexTest } from "convex-test"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { api, internal } from "./_generated/api"
import { splitInput } from "./generateEmbedding"
import { embeddingInput, DIMENSIONS, VERSION } from "./lib/embedding_config"
import { findEmbedding } from "./lib/embedding_jobs"
import schema from "./schema"

const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"])
const vector = (axis = 0) =>
  Array.from({ length: DIMENSIONS }, (_, i) => Number(i === axis))
function embeddingResponse(
  { data }: { data: { index: number; embedding: number[] }[] },
  init?: ResponseInit,
) {
  return Response.json(
    {
      model: "openai/text-embedding-3-small",
      object: "list",
      data: data.map((item) => ({ object: "embedding", ...item })),
    },
    init,
  )
}

const openRouter = vi.fn()
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubEnv("OPENROUTER_API_KEY", "test")
  vi.stubGlobal(
    "fetch",
    openRouter
      .mockReset()
      .mockImplementation(() =>
        embeddingResponse({ data: [{ index: 0, embedding: vector() }] }),
      ),
  )
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

async function setup(title = "Title", body = "Body") {
  const t = convexTest(schema, modules)
  const tokenIdentifier = "test:embedding"
  const owner = t.withIdentity({ tokenIdentifier })
  const userId = await t.run((ctx) =>
    ctx.db.insert("users", { tokenIdentifier, clerkId: "test" }),
  )
  const noteId = await owner.mutation(api.notes.create, { title, body })
  const row = () => t.run((ctx) => findEmbedding(ctx, noteId))
  const advance = async (ms: number) => {
    vi.advanceTimersByTime(ms)
    await t.finishInProgressScheduledFunctions()
  }
  return { t, owner, userId, noteId, row, advance }
}

it("trims only outer whitespace and preserves Markdown and Unicode", () => {
  expect(embeddingInput({ title: " A ", body: "  **B**\n\n- C  " })).toBe(
    "A\n\n**B**\n\n- C",
  )
  expect(
    embeddingInput({
      title: "A",
      body: "See [Q3 plan](noema://note/abc) and [Site](https://example.com)",
    }),
  ).toBe("A\n\nSee Q3 plan and [Site](https://example.com)")
  const input = " ☕️🧑‍💻".repeat(3000) + "<|endoftext|>"
  const sections = splitInput(input)
  expect(sections.map((s) => s.text).join("")).toBe(input)
  expect(sections.every((s) => s.length <= 8000)).toBe(true)
})

it("skips blank notes, embeds title or body alone and removes cleared notes", async () => {
  const { owner, noteId, row } = await setup(" ", "\n")
  expect(await row()).toBeNull()
  for (const patch of [
    { title: "Name", body: "" },
    { title: "", body: "Text" },
  ]) {
    await owner.mutation(api.notes.update, { noteId, ...patch })
    expect((await row())?.status).toBe("pending")
  }
  await owner.mutation(api.notes.update, { noteId, title: "", body: " " })
  expect(await row()).toBeNull()
})

it("debounces saves, hashes final input and ignores unchanged content and metadata", async () => {
  const { owner, noteId, userId, row, advance } = await setup()
  await advance(20000)
  await owner.mutation(api.notes.update, { noteId, body: "Final" })
  const pending = await row()
  await advance(20000)
  await owner.mutation(api.notes.update, {
    noteId,
    body: "Final",
    tags: ["team"],
    status: "done",
    projectId: null,
  })
  expect(openRouter).not.toHaveBeenCalled()
  await advance(10000)
  expect(openRouter).toHaveBeenCalledTimes(1)
  const [url, options] = openRouter.mock.calls[0]!
  expect(url).toBe("https://openrouter.ai/api/v1/embeddings")
  expect(new Headers(options.headers).get("authorization")).toBe("Bearer test")
  expect(JSON.parse(options.body)).toMatchObject({
    model: "openai/text-embedding-3-small",
    input: ["Title\n\nFinal"],
  })
  expect(await row()).toMatchObject({
    _id: pending!._id,
    userId,
    status: "ready",
    embedding: vector(),
    contentHash: createHash("sha256").update("Title\n\nFinal").digest("hex"),
  })
})

it("weights every section by tokens and restores provider ordering", async () => {
  const { row, advance } = await setup("", "word ".repeat(9000))
  openRouter.mockResolvedValueOnce(
    embeddingResponse({
      data: [
        { index: 1, embedding: vector(1) },
        { index: 0, embedding: vector() },
      ],
    }),
  )
  await advance(30000)
  const result = (await row())!.embedding!
  expect(result[0]).toBeCloseTo(8000 / Math.hypot(8000, 1000))
  expect(result[1]).toBeCloseTo(1000 / Math.hypot(8000, 1000))
  expect(Math.hypot(...result)).toBeCloseTo(1)
})

it("discards completions after a replacement and deletion", async () => {
  const { t, owner, noteId, row } = await setup()
  for (const remove of [false, true]) {
    const id = (await row())!._id
    if (remove) await owner.mutation(api.notes.remove, { noteId })
    else await owner.mutation(api.notes.update, { noteId, title: "B" })
    expect(
      await t.mutation(internal.embeddings.finish, {
        id,
        attempt: 1,
        result: { embedding: vector(), contentHash: "obsolete" },
      }),
    ).toBe("superseded")
    expect(await t.query(internal.embeddings.load, { id })).toBeNull()
  }
  expect(await row()).toBeNull()
})

it("honors Retry-After and exhausts three retries", async () => {
  const { advance, row } = await setup()
  openRouter
    .mockResolvedValueOnce(
      new Response(null, { status: 429, headers: { "retry-after": "60" } }),
    )
    .mockRejectedValueOnce(new Error("timeout"))
    .mockImplementation(() => new Response(null, { status: 503 }))
  for (const delay of [30000, 59999, 1, 120000, 600000]) {
    await advance(delay)
    if (delay === 59999) expect(openRouter).toHaveBeenCalledTimes(1)
  }
  expect(await row()).toMatchObject({
    attempts: 4,
    status: "failed",
    lastError: "http_503",
  })
})

it.each([401, 400, 200])(
  "rejects permanent failures without retry (%i)",
  async (status) => {
    const { advance, row } = await setup()
    openRouter.mockResolvedValueOnce(
      embeddingResponse({ data: [{ index: 0, embedding: [1] }] }, { status }),
    )
    await advance(30000)
    expect(await row()).toMatchObject({ attempts: 1, status: "failed" })
    expect((await row())?.embedding).toBeUndefined()
  },
)

it("backfills missing and outdated rows and repairs abandoned jobs idempotently", async () => {
  const { t, row, userId, advance } = await setup()
  const backfill = () => t.mutation(internal.embeddings.backfill, {})
  await t.run((ctx) =>
    ctx.db.insert("notes", {
      title: "Existing",
      body: "",
      userId,
      updatedAt: 1,
    }),
  )
  expect(await backfill()).toBe(1)
  expect(await backfill()).toBe(0)
  await advance(30000)
  expect(await backfill()).toBe(0)
  const id = (await row())!._id
  await t.run((ctx) => ctx.db.patch(id, { version: VERSION - 1 }))
  expect(await backfill()).toBe(1)
  const pending = (await row())!
  await t.run(async (ctx) => {
    await ctx.scheduler.cancel(pending.scheduledJobId!)
    await ctx.db.patch(pending._id, { updatedAt: Date.now() - 1800001 })
  })
  expect(
    await t.mutation(internal.embeddings.backfill, { recoverOnly: true }),
  ).toBe(1)
  expect(await backfill()).toBe(0)
})

it("checks model access before starting migration and resumes across pages", async () => {
  const { t, userId } = await setup()
  await t.run(async (ctx) => {
    for (let i = 0; i < 26; i++)
      await ctx.db.insert("notes", {
        title: String(i),
        body: "",
        userId,
        updatedAt: 1,
      })
  })
  openRouter.mockResolvedValueOnce(new Response(null, { status: 403 }))
  await expect(
    t.action(internal.generateEmbedding.migrate, {}),
  ).rejects.toThrow("http_403")
  const count = () =>
    t.run(
      async (ctx) => (await ctx.db.query("noteEmbeddings").collect()).length,
    )
  expect(await count()).toBe(1)
  expect(await t.action(internal.generateEmbedding.migrate, {})).toBe(24)
  await t.finishAllScheduledFunctions(vi.runAllTimers)
  expect(await count()).toBe(27)
})

it("never stores partial batches and recovers a failed note", async () => {
  const { t, advance, row } = await setup("", "word ".repeat(65000))
  openRouter
    .mockResolvedValueOnce(
      embeddingResponse({
        data: Array.from({ length: 8 }, (_, index) => ({
          index,
          embedding: vector(),
        })),
      }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 400 }))
  await advance(30000)
  expect(openRouter).toHaveBeenCalledTimes(2)
  expect((await row())?.status).toBe("failed")
  expect((await row())?.embedding).toBeUndefined()
  expect(
    await t.mutation(internal.embeddings.backfill, { recoverOnly: true }),
  ).toBe(1)
  expect((await row())?.status).toBe("pending")
})
