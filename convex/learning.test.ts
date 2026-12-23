/// <reference types="vite/client" />
import { convexTest } from "convex-test"
import { afterEach, beforeEach, vi, expect, it } from "vitest"
import { api, internal } from "./_generated/api"
import { eligible, secret } from "./lib/learning"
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
const quote = "I prefer concise responses."
const candidate = {
  quote,
  fact: "Prefers concise responses.",
  scope: "personal" as const,
  operation: "add" as const,
  previous: "",
  sensitive: false,
}
async function turn(
  { owner, t, source }: Awaited<ReturnType<typeof setup>>,
  name = "1",
  text = quote
) {
  const chatId = source
  const questionUiId = "q" + name
  await owner.mutation(api.messages.upsert, {
    chatId,
    uiId: questionUiId,
    role: "user",
    parts: [{ type: "text", text }],
    status: "done",
  })
  await owner.mutation(api.messages.upsert, {
    chatId,
    uiId: "r" + name,
    questionUiId,
    role: "assistant",
    parts: [{ type: "text", text: "Understood." }],
    status: "done",
  })
  const job = await t.run(({ db }) =>
    db.query("learningJobs").order("desc").first()
  )
  if (!job) throw Error("No learning job")
  const id = job._id
  const data = await t.mutation(internal.learning.reserve, { id })
  if (!data) throw Error("No eligible input")
  return {
    id,
    personal: data.personal,
    folder: data.folder,
    proposals: [candidate],
  }
}
it("learns from a completed user turn, preserves evidence after undo and accepts a fresh statement", async () => {
  const x = await setup()
  const { t, owner, other, source } = x
  const args = await turn(x)
  await t.mutation(internal.learning.finish, args)
  await t.mutation(internal.learning.finish, args)
  const rows = await owner.query(api.learning.activity, personal)
  expect(rows).toHaveLength(1)
  expect(rows[0].changeId).toBeTruthy()
  expect(await other.query(api.learning.activity, personal)).toEqual([])
  expect(
    (await owner.query(api.learning.deletionPreview, { source })).remove
  ).toBe(1)
  await owner.mutation(api.memory.undo, { changeId: rows[0].changeId! })
  expect((await owner.query(api.memory.get, personal))?.body).toBe("")
  vi.setSystemTime(Date.now() + 1000)
  await t.mutation(internal.learning.finish, await turn(x, "2"))
  expect((await owner.query(api.memory.get, personal))?.body).toContain(
    "concise"
  )
})
it("rejects stale work after off/on and preserves manual controls", async () => {
  const x = await setup()
  const args = await turn(x)
  for (const enabled of [false, true])
    await x.owner.mutation(api.learning.setEnabled, { enabled })
  await x.t.mutation(internal.learning.finish, args)
  expect(await x.owner.query(api.learning.activity, personal)).toEqual([])
  expect((await x.owner.query(api.users.current))?.learnAutomatically).toBe(
    true
  )
})
it("holds sensitive candidates for owner review and keeps approved changes on deletion", async () => {
  const x = await setup()
  const args = await turn(x)
  await x.t.mutation(internal.learning.finish, {
    ...args,
    proposals: [{ ...candidate, sensitive: true }],
  })
  const [row] = await x.owner.query(api.learning.activity, personal)
  expect(row.pending).toBe(true)
  expect((await x.owner.query(api.memory.get, personal))?.body).toBe("")
  expect(
    await x.other.mutation(api.learning.review, { id: row.id, accept: true })
  ).toBe(false)
  expect(
    await x.owner.mutation(api.learning.review, { id: row.id, accept: true })
  ).toBe(true)
  const preview = await x.owner.query(api.learning.deletionPreview, {
    source: x.source,
  })
  expect(preview.edited).toBe(1)
  await x.owner.mutation(api.chats.remove, {
    chatId: x.source,
    memoryToken: preview.token,
  })
  expect((await x.owner.query(api.memory.get, personal))?.body).toContain(
    "concise"
  )
})
it("deletes only linked automatic lines after preview", async () => {
  const x = await setup()
  await x.t.mutation(internal.learning.finish, await turn(x))
  const { token } = await x.owner.query(api.learning.deletionPreview, {
    source: x.source,
  })
  await expect(
    x.owner.mutation(api.chats.remove, {
      chatId: x.source,
      memoryToken: "stale",
    })
  ).rejects.toThrow("Memory changed")
  await x.owner.mutation(api.chats.remove, {
    chatId: x.source,
    memoryToken: token,
  })
  expect((await x.owner.query(api.memory.get, personal))?.body).toBe("")
})
it("merges adjacent typing across saves and rejects unattributed edits", async () => {
  const { owner, t } = await setup()
  const noteId = await owner.mutation(api.notes.create, { title: "Draft" })
  const save = (body: string, typed?: string) =>
    owner.mutation(api.notes.update, { noteId, body, typed })
  await save("I prefer", "I prefer")
  await save(quote, " concise responses.")
  const get = () => t.run(({ db }) => db.query("learningJobs").first())
  const job = await get()
  expect(
    (await t.mutation(internal.learning.reserve, { id: job!._id }))?.text
  ).toBe(quote)
  await save(quote + "\n\nPasted text")
  expect(await get()).toBeNull()
  await save(quote + "\n\nPasted text.", ".")
  expect(await get()).toBeNull()
})
it("excludes credentials, quotes and speculation", () => {
  for (const text of [
    "Maybe switch to Python",
    'I prefer "Python"',
    "Remember this preference",
    "My password is supersecret",
    "Use card 4242 4242 4242 4242",
  ])
    expect(eligible(text)).toBe(false)
  expect(secret("token: sk-example123")).toBe(true)
})

it("tracks independent confirmation without duplicating the fact", async () => {
  const x = await setup()
  await x.t.mutation(internal.learning.finish, await turn(x))
  const second = await x.t.run(async ({ db }) => {
    const chat = await db.get(x.source)
    return db.insert("chats", {
      userId: chat!.userId,
      title: "Other",
      modelId: "test",
      updatedAt: 1,
      pinned: false,
    })
  })
  await x.t.mutation(
    internal.learning.finish,
    await turn({ ...x, source: second }, "2")
  )
  const preview = await x.owner.query(api.learning.deletionPreview, {
    source: x.source,
  })
  expect(preview.shared).toBe(1)
  expect(preview.remove).toBe(0)
  await x.owner.mutation(api.chats.remove, {
    chatId: x.source,
    memoryToken: preview.token,
  })
  expect((await x.owner.query(api.memory.get, personal))?.body).toBe(
    "- " + candidate.fact
  )
})
it("does not apply queued work after dismissal and protects a manually corrected line", async () => {
  const x = await setup()
  const first = await turn(x)
  const queued = await turn(x, "2")
  await x.t.mutation(internal.learning.finish, {
    ...first,
    proposals: [{ ...candidate, operation: "review" }],
  })
  const [pending] = await x.owner.query(api.learning.activity, personal)
  await x.owner.mutation(api.learning.review, { id: pending.id, accept: false })
  await x.t.mutation(internal.learning.finish, queued)
  expect(await x.owner.query(api.learning.activity, personal)).toEqual([])
  vi.setSystemTime(Date.now() + 1000)
  await x.t.mutation(internal.learning.finish, await turn(x, "3"))
  await x.owner.mutation(api.memory.save, {
    ...personal,
    revision: 1,
    body: "- I prefer long responses.",
  })
  expect(
    (await x.owner.query(api.learning.deletionPreview, { source: x.source }))
      .edited
  ).toBe(1)
  vi.setSystemTime(Date.now() + 2000)
  const args = await turn(x, "4")
  await x.t.mutation(internal.learning.finish, {
    ...args,
    proposals: [
      {
        ...candidate,
        operation: "update",
        previous: "- I prefer long responses.",
      },
    ],
  })
  expect((await x.owner.query(api.memory.get, personal))?.body).toContain(
    "long responses"
  )
  expect(
    (await x.owner.query(api.learning.activity, personal))[0].pending
  ).toBe(true)
})
it("rejects moved sources, invented evidence and late replies while memory is disabled", async () => {
  const x = await setup()
  const args = await turn(x)
  await x.t.run(({ db }) => db.patch(x.source, { projectId: undefined }))
  await x.t.mutation(internal.learning.finish, args)
  const second = await turn(x, "2")
  await x.t.mutation(internal.learning.finish, {
    ...second,
    proposals: [{ ...candidate, quote: "I like rapid responses." }],
  })
  const third = await turn(x, "3")
  await x.owner.mutation(api.memory.setEnabled, { enabled: false })
  await x.t.mutation(internal.learning.finish, third)
  expect((await x.owner.query(api.users.current))?.useMemory).toBe(false)
  expect(await x.owner.query(api.learning.activity, personal)).toEqual([])
})

it("learns a fresh paragraph without exposing earlier pasted text", async () => {
  const { owner, t, projectId } = await setup()
  const existing = "A pasted research article."
  const noteId = await owner.mutation(api.notes.create, {
    title: "Draft",
    body: existing,
    projectId,
  })
  const text = "We decided to use Convex."
  await owner.mutation(api.notes.update, {
    noteId,
    body: existing + "\n\n" + text,
    typed: text,
  })
  const job = await t.run(({ db }) => db.query("learningJobs").first())
  const id = job!._id
  const input = await t.mutation(internal.learning.reserve, { id })
  expect(input?.text).toBe(text)
  await t.mutation(internal.learning.finish, {
    id,
    personal: 0,
    folder: 0,
    proposals: [
      { ...candidate, scope: "folder", quote: text, fact: "Use Convex." },
    ],
  })
  expect((await owner.query(api.memory.get, { projectId }))?.body).toBe(
    "- Use Convex."
  )
  expect((await owner.query(api.memory.get, personal))?.body).toBe("")
})
it("limits retry reservations and enforces the daily cap", async () => {
  const x = await setup()
  const { id } = await turn(x)
  expect((await x.t.mutation(internal.learning.reserve, { id }))?.attempt).toBe(
    2
  )
  expect(await x.t.mutation(internal.learning.reserve, { id })).toBeNull()
  await x.t.run(async ({ db }) => {
    const row = await db.query("learningLimits").first()
    await db.patch(row!._id, { calls: 50 })
  })
  await expect(turn(x, "2")).rejects.toThrow("No eligible input")
})

it("runs the scheduled note extraction only after three quiet minutes and retries transient failures once", async () => {
  vi.stubEnv("OPENROUTER_API_KEY", "test")
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(
      Response.json({
        choices: [
          { message: { content: JSON.stringify({ proposals: [candidate] }) } },
        ],
      })
    )
  vi.stubGlobal("fetch", (url: string, init: RequestInit) =>
    String(url).includes("chat/completions")
      ? request(url, init)
      : Promise.resolve(new Response(null, { status: 400 }))
  )
  try {
    const { t, owner } = await setup()
    const noteId = await owner.mutation(api.notes.create, { title: "Draft" })
    await owner.mutation(api.notes.update, {
      noteId,
      body: quote,
      typed: quote,
    })
    async function run(ms: number) {
      vi.advanceTimersByTime(ms)
      await t.finishInProgressScheduledFunctions()
    }
    await run(179999)
    expect(request).not.toHaveBeenCalled()
    await run(100)
    expect(request).toHaveBeenCalledTimes(1)
    await run(30100)
    expect(request).toHaveBeenCalledTimes(2)
    expect((await owner.query(api.memory.get, personal))?.body).toBe(
      "- " + candidate.fact
    )
  } finally {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  }
})
