/// <reference types="vite/client" />
import { convexTest } from "convex-test"
import { afterEach, expect, it, vi } from "vitest"
import { api, internal } from "./_generated/api"
import { DIMENSIONS, MODEL, VERSION } from "./lib/embedding_config"
import schema from "./schema"

const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"])

async function setup() {
  const t = convexTest(schema, modules)
  const tokenIdentifier = "test|search"
  const user = t.withIdentity({ tokenIdentifier })
  const ids = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      tokenIdentifier,
      clerkId: "search",
    })
    const projectId = await ctx.db.insert("projects", {
      userId,
      name: "Archive",
      archived: true,
      updatedAt: 0,
    })
    const chatId = await ctx.db.insert("chats", {
      userId,
      projectId,
      title: "Plans",
      modelId: "test",
      pinned: false,
      updatedAt: 0,
    })
    const noteId = await ctx.db.insert("notes", {
      userId,
      projectId,
      title: "Plan",
      body: "Plan for winter",
      updatedAt: 0,
    })
    return { userId, projectId, chatId, noteId }
  })
  return { t, user, ...ids }
}

it("ranks titles, deduplicates hits and resolves only owned recents", async () => {
  const { t, user, noteId, chatId, projectId } = await setup()
  const foreign = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      tokenIdentifier: "other",
      clerkId: "other",
    })
    return ctx.db.insert("notes", {
      userId,
      title: "Plan",
      body: "winter",
      updatedAt: 99,
    })
  })
  const hits = await user.query(api.search.workspace, { text: "plan" })
  expect(hits.map((h) => h.id)).toEqual([noteId, chatId])
  expect(hits[0]).toMatchObject({
    folder: "Archive",
    excerpt: "Plan for winter",
  })
  expect(
    await user.query(api.search.workspace, { text: "winter" })
  ).toHaveLength(1)
  expect(
    await user.query(api.search.workspace, { text: "archive" })
  ).toMatchObject([{ id: projectId }])
  expect(
    await user.query(api.search.workspace, {
      text: "",
      recent: [foreign, chatId, noteId],
    })
  ).toMatchObject([{ id: chatId }, { id: noteId }])
  expect(await t.query(api.search.workspace, { text: "plan" })).toEqual([])
})

it("indexes only visible text on completion and removes outdated matches", async () => {
  const { user, chatId } = await setup()
  const args = {
    chatId,
    uiId: "a",
    parts: [
      { type: "text", text: "winter" },
      { type: "reasoning", text: "secret" },
      { type: "tool-call", text: "secret" },
    ],
  }
  const search = (text: string) => user.query(api.search.workspace, { text })
  await user.mutation(api.messages.upsert, {
    ...args,
    status: "streaming",
    role: "assistant",
  })
  expect(await search("winter")).toHaveLength(1)
  await user.mutation(api.messages.updateByUiId, {
    chatId,
    uiId: "a",
    status: "done",
  })
  expect(await search("winter")).toContainEqual(
    expect.objectContaining({ id: chatId, excerpt: "winter" })
  )
  await user.mutation(api.messages.upsert, {
    ...args,
    uiId: "b",
    status: "done",
    role: "user",
  })
  expect(await search("winter")).toHaveLength(2)
  expect(await search("secret")).toHaveLength(0)
  await user.mutation(api.messages.upsert, {
    ...args,
    status: "done",
    role: "system",
  })
  await user.mutation(api.messages.updateByUiId, {
    chatId,
    uiId: "b",
    status: "error",
  })
  expect(await search("winter")).toHaveLength(1)
})

it("backfills existing messages idempotently without changing activity", async () => {
  const { t, user, chatId, userId } = await setup()
  const id = await t.run((ctx) =>
    ctx.db.insert("messages", {
      userId,
      chatId,
      uiId: "old",
      parts: [{ type: "text", text: "historical" }],
      role: "user",
      status: "done",
      updatedAt: 1,
    })
  )
  await t.mutation(internal.messages.backfillSearchText, {})
  await t.mutation(internal.messages.backfillSearchText, {})
  expect(
    await user.query(api.search.workspace, { text: "historical" })
  ).toMatchObject([{ id: chatId }])
  expect(await t.run((ctx) => ctx.db.get("messages", id))).toMatchObject({
    updatedAt: 1,
  })
})

it("finds older items outside the shell pages and caps broad results", async () => {
  const { t, user, userId, noteId, chatId } = await setup()
  await t.run(async (ctx) => {
    for (let i = 1; i <= 105; i++) {
      const updatedAt = i + 1
      await ctx.db.insert("notes", {
        userId,
        title: "Recent " + i,
        body: "",
        updatedAt,
      })
      if (i <= 55) {
        await ctx.db.insert("chats", {
          userId,
          title: "Recent chat " + i,
          modelId: "test",
          pinned: false,
          updatedAt,
        })
      }
    }
  })
  const hits = await user.query(api.search.workspace, { text: "plan" })
  expect(hits.map((hit) => hit.id)).toEqual([noteId, chatId])
  expect(await user.query(api.notes.get, { noteId })).toMatchObject({
    title: "Plan",
  })
  expect(await user.query(api.chats.get, { chatId })).toMatchObject({
    title: "Plans",
  })
  expect(
    await user.query(api.search.workspace, { text: "recent" })
  ).toHaveLength(20)
})

const axis = (n: number) =>
  Array.from({ length: DIMENSIONS }, (_, i) => Number(i === n))
function mockEmbedding(vector = axis(0)) {
  vi.stubEnv("OPENROUTER_API_KEY", "test")
  const fetcher = vi.fn(async (_url: string, _options: RequestInit) =>
    Response.json({
      object: "list",
      model: MODEL,
      data: [{ object: "embedding", index: 0, embedding: vector }],
    })
  )
  vi.stubGlobal("fetch", fetcher)
  return fetcher
}
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it("limits semantic candidates by similarity, owner, current model, status and note ownership", async () => {
  const { t, user, userId, noteId } = await setup()
  const fetcher = mockEmbedding()
  const ids = await t.run(async (ctx) => {
    const other = await ctx.db.insert("users", {
      tokenIdentifier: "x",
      clerkId: "x",
    })
    const foreign = await ctx.db.insert("notes", {
      userId: other,
      title: "Private",
      body: "",
      updatedAt: 0,
    })
    const row = {
      noteId,
      userId,
      model: MODEL,
      version: VERSION,
      status: "ready" as const,
      embedding: axis(0),
      attempts: 1,
      updatedAt: 1,
    }
    const valid = await ctx.db.insert("noteEmbeddings", row)
    await ctx.db.insert("noteEmbeddings", { ...row, embedding: axis(1) })
    await ctx.db.insert("noteEmbeddings", { ...row, noteId: foreign })
    await ctx.db.insert("noteEmbeddings", {
      ...row,
      userId: other,
      noteId: foreign,
    })
    await ctx.db.insert("noteEmbeddings", { ...row, version: 0 })
    await ctx.db.insert("noteEmbeddings", { ...row, model: "obsolete" })
    await ctx.db.insert("noteEmbeddings", { ...row, status: "failed" })
    await ctx.db.insert("noteEmbeddings", { ...row, status: "pending" })
    return [valid]
  })
  const results = await user.action(api.search.semantic, {
    text: "  Snow   season ",
  })
  expect(results).toEqual([
    {
      kind: "note",
      id: noteId,
      title: "Plan",
      folder: "Archive",
      excerpt: "Plan for winter",
    },
  ])
  expect(JSON.parse(String(fetcher.mock.calls[0]![1].body))).toMatchObject({
    model: MODEL,
    input: ["Snow season"],
  })
  await t.run((ctx) => ctx.db.delete(noteId))
  expect(await user.query(internal.search.hydrate, { ids })).toEqual([])
})

it("does not embed unauthenticated, short or oversized queries", async () => {
  const { user, t } = await setup()
  const fetcher = mockEmbedding()
  expect(await t.action(api.search.semantic, { text: "Price" })).toBeNull()
  for (const text of ["", "  ", " a ", "ab"])
    expect(await user.action(api.search.semantic, { text })).toEqual([])
  expect(
    await user.action(api.search.semantic, { text: "a".repeat(161) })
  ).toBeNull()
  expect(fetcher).not.toHaveBeenCalled()
})

it("isolates provider errors, timeouts and malformed vectors from keyword search", async () => {
  const { user } = await setup()
  const fetcher = mockEmbedding([1])
  fetcher
    .mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
  for (let i = 0; i < 3; i++)
    expect(
      await user.action(api.search.semantic, { text: "winter" })
    ).toBeNull()
  expect(fetcher).toHaveBeenCalledTimes(3)
  expect(
    await user.query(api.search.workspace, { text: "winter" })
  ).toHaveLength(1)
})

it("refills one reservation per two seconds and stores only accounting data", async () => {
  vi.useFakeTimers()
  const { user, t, userId } = await setup()
  for (let i = 0; i < 10; i++)
    expect(await user.mutation(internal.search.reserve, {})).toBe(userId)
  expect(await user.mutation(internal.search.reserve, {})).toBeNull()
  vi.advanceTimersByTime(2000)
  expect(await user.mutation(internal.search.reserve, {})).toBe(userId)
  const row = await t.run((ctx) => ctx.db.query("searchBuckets").unique())
  expect(Object.keys(row!).sort()).toEqual([
    "_creationTime",
    "_id",
    "tokens",
    "updatedAt",
    "userId",
  ])
})

it("ranks mention results from the current folder before the rest", async () => {
  const { t, user, userId, projectId, noteId, chatId } = await setup()
  const looseId = await t.run((ctx) =>
    ctx.db.insert("notes", {
      userId,
      title: "Plan",
      body: "",
      updatedAt: 5,
    })
  )
  await t.run((ctx) =>
    ctx.db.insert("sidebarPreferences", {
      userId,
      pins: [],
      recent: [looseId],
    })
  )
  const typed = await user.query(api.search.mentions, {
    text: "plan",
    projectId,
  })
  expect(typed.map((hit) => hit.id)).toEqual([noteId, chatId, looseId])
  expect(
    await user.query(api.search.mentions, {
      text: "plan",
      projectId,
      excludeNoteId: noteId,
    })
  ).toMatchObject([{ id: chatId }, { id: looseId }])
  const nearby = await user.query(api.search.mentions, {
    text: " ",
    projectId,
  })
  expect(nearby.map((hit) => hit.id)).toEqual([noteId, chatId, looseId])
  expect(await t.query(api.search.mentions, { text: "plan" })).toEqual([])
})

it("returns related notes from the current embedding and skips itself", async () => {
  const { t, user, userId, noteId } = await setup()
  const neighborId = await t.run(async (ctx) => {
    const neighborId = await ctx.db.insert("notes", {
      userId,
      title: "Neighbor",
      body: "close",
      updatedAt: 2,
    })
    const farId = await ctx.db.insert("notes", {
      userId,
      title: "Far",
      body: "elsewhere",
      updatedAt: 3,
    })
    const row = {
      userId,
      model: MODEL,
      version: VERSION,
      status: "ready" as const,
      attempts: 1,
      updatedAt: 1,
    }
    await ctx.db.insert("noteEmbeddings", {
      ...row,
      noteId,
      embedding: axis(0),
    })
    await ctx.db.insert("noteEmbeddings", {
      ...row,
      noteId: neighborId,
      embedding: axis(0),
    })
    await ctx.db.insert("noteEmbeddings", {
      ...row,
      noteId: farId,
      embedding: axis(1),
    })
    return neighborId
  })
  expect(await user.action(api.search.related, { noteId })).toEqual([
    { kind: "note", id: neighborId, title: "Neighbor", excerpt: "close" },
  ])
  const blankId = await t.run((ctx) =>
    ctx.db.insert("notes", {
      userId,
      title: "Blank",
      body: "",
      updatedAt: 4,
    })
  )
  expect(await user.action(api.search.related, { noteId: blankId })).toEqual([])
  expect(await t.action(api.search.related, { noteId })).toEqual([])
})

it("refreshes revisions for note changes, moves, folder titles and embedding completion", async () => {
  vi.useFakeTimers()
  const { user, t, projectId } = await setup()
  const revision = () => user.query(api.search.revision, {})
  expect(await revision()).toBe(0)
  const noteId = await user.mutation(api.notes.create, { title: "Hello" })
  await user.mutation(api.notes.update, {
    noteId,
    title: "Hello",
    tags: ["new"],
  })
  expect(await revision()).toBe(1)
  await user.mutation(api.projects.update, { projectId, archived: false })
  await user.mutation(api.notes.update, { noteId, projectId })
  await user.mutation(api.projects.update, { projectId, name: "New name" })
  await user.mutation(api.notes.update, { noteId, body: "Changed" })
  expect(await revision()).toBe(4)
  const row = await t.run((ctx) => ctx.db.query("noteEmbeddings").unique())
  await t.mutation(internal.embeddings.finish, {
    id: row!._id,
    attempt: 1,
    result: { embedding: axis(0), contentHash: "hash" },
  })
  expect(await revision()).toBe(5)
  await user.mutation(api.notes.remove, { noteId })
  expect(await revision()).toBe(6)
})

it("indexes completed exchanges, replaces stale work and removes deleted chat results", async () => {
  vi.useFakeTimers()
  const { t, user, chatId } = await setup()
  const question = await user.mutation(api.messages.upsert, {
    chatId,
    uiId: "q",
    role: "user",
    status: "done",
    parts: [
      { type: "text", text: "monthly cost" },
      { type: "reasoning", text: "hidden" },
    ],
  })
  const answer = await user.mutation(api.messages.upsert, {
    chatId,
    uiId: "a",
    questionUiId: "q",
    role: "assistant",
    status: "streaming",
    parts: [],
  })
  const job = () => t.run((ctx) => ctx.db.query("chatEmbeddings").unique())
  expect(await job()).toBeNull()
  await user.mutation(api.messages.updateByUiId, {
    chatId,
    uiId: "a",
    status: "done",
    parts: [
      { type: "text", text: "twelve dollars" },
      { type: "tool-call", text: "hidden" },
    ],
  })
  const id = (await job())!._id
  expect(await t.query(internal.embeddings.loadExchange, { id })).toBe(
    "monthly cost\n\ntwelve dollars"
  )
  await t.mutation(internal.embeddings.finishExchange, { id })
  expect(await job()).toMatchObject({ status: "pending", attempt: 1 })
  const embedding = Array(DIMENSIONS).fill(0.01)
  await t.mutation(internal.embeddings.finishExchange, { id, embedding })
  expect(
    await user.query(internal.search.hydrate, {
      ids: [id, id],
      term: "pricing",
    })
  ).toMatchObject([
    { id: chatId, messageId: answer, excerpt: "twelve dollars" },
  ])
  expect(
    await user.query(api.search.workspace, { text: "monthly" })
  ).toMatchObject([{ messageId: question }])
  await t.run(async (ctx) => {
    await ctx.db.insert("users", {
      tokenIdentifier: "test|other",
      clerkId: "other",
    })
  })
  expect(
    await t
      .withIdentity({ tokenIdentifier: "test|other" })
      .query(internal.search.hydrate, { ids: [id] })
  ).toEqual([])
  await user.mutation(api.messages.updateByUiId, {
    chatId,
    uiId: "q",
    parts: [{ type: "text", text: "annual fee" }],
  })
  expect((await job())?._id).not.toEqual(id)
  await t.mutation(internal.embeddings.finishExchange, { id, embedding })
  expect(await user.query(internal.search.hydrate, { ids: [id] })).toEqual([])
  await user.mutation(api.chats.remove, { chatId })
  expect(await job()).toBeNull()
})

it("pages past 200 messages to a keyword match without embedding history", async () => {
  const { t, user, userId, chatId } = await setup()
  await t.run(async (ctx) => {
    for (let i = 0; i <= 200; i++) {
      const text = i === 200 ? "aubergine" : "hello"
      await ctx.db.insert("messages", {
        chatId,
        userId,
        role: "user",
        status: "done",
        parts: [{ type: "text", text }],
        uiId: String(i),
        searchText: text,
        updatedAt: i,
      })
    }
  })
  const first = await user.query(api.messages.page, {
    chatId,
    paginationOpts: { numItems: 200, cursor: null },
  })
  const second = await user.query(api.messages.page, {
    chatId,
    paginationOpts: { numItems: 200, cursor: first.continueCursor },
  })
  expect(second.page[0].uiId).toBe("200")
  expect(
    await user.query(api.search.workspace, { text: "aubergine" })
  ).toMatchObject([{ messageId: second.page[0]._id }])
  expect(
    await t.run((ctx) => ctx.db.query("chatEmbeddings").first())
  ).toBeNull()
})

it("limits source reads to the owner and rechecks direct folder membership", async () => {
  const { t, user, projectId, noteId, chatId } = await setup()
  const folder = { kind: "folder" as const, id: projectId, read: true }
  expect(
    (await user.query(api.search.source, folder))?.items?.map((i) => i.id)
  ).toEqual([noteId])
  expect(
    (
      await user.query(api.search.source, { ...folder, collection: "chats" })
    )?.items?.map((i) => i.id)
  ).toEqual([chatId])
  const note = { kind: "note" as const, id: noteId, parent: projectId }
  expect((await user.query(api.search.source, note))?.body).toBeUndefined()
  expect(
    (await user.query(api.search.source, { ...note, read: true }))?.body
  ).toBe("Plan for winter")
  await t.run(async (ctx) => {
    await ctx.db.insert("users", {
      tokenIdentifier: "test|guest",
      clerkId: "guest",
    })
    await ctx.db.patch(noteId, { projectId: undefined, title: "Renamed" })
  })
  expect(
    await user.query(api.search.source, { ...note, read: true })
  ).toBeNull()
  expect(
    await user.query(api.search.source, { id: noteId, kind: "note" })
  ).toEqual({ title: "Renamed" })
  const guest = t.withIdentity({ tokenIdentifier: "test|guest" })
  expect(await guest.query(api.search.source, folder)).toBeNull()
  expect(
    await guest.query(api.search.source, {
      id: noteId,
      kind: "note",
      read: true,
    })
  ).toBeNull()
  expect(
    await guest.query(api.search.source, {
      id: chatId,
      kind: "chat",
      read: true,
    })
  ).toBeNull()
})
it("reads only visible finished chat text and finds older matching messages", async () => {
  const { t, user, userId, chatId } = await setup()
  await user.mutation(api.messages.upsert, {
    chatId,
    uiId: "first",
    role: "user",
    status: "done",
    parts: [
      { type: "text", text: "[Aubergine](noema://note/xyz)" },
      { type: "reasoning", text: "secret" },
    ],
  })
  await t.run(async (ctx) => {
    for (let i = 0; i < 205; i++)
      await ctx.db.insert("messages", {
        userId,
        chatId,
        uiId: String(i),
        status: "done",
        role: "assistant",
        parts: [],
        searchText: "newer",
        updatedAt: i,
      })
  })
  const args = { kind: "chat" as const, id: chatId, read: true }
  let page = await user.query(api.search.source, args)
  expect(page?.next).toBeTruthy()
  for (let i = 0; i < 2; i++)
    page = await user.query(api.search.source, { ...args, cursor: page?.next })
  expect(page?.messages?.[0]).toEqual({ role: "user", text: "Aubergine" })
  expect(
    (await user.query(api.search.source, { ...args, phrase: "aubergine" }))
      ?.messages
  ).toEqual([{ role: "user", text: "Aubergine" }])
})

it("filters before ranking, respects moves and never widens an unavailable project", async () => {
  const { t, user, chatId, noteId, userId, projectId } = await setup()
  expect(await user.query(internal.search.searchScope, { chatId })).toBeNull()
  const other = await t.run(async (ctx) => {
    await ctx.db.patch(projectId, { archived: false })
    for (let i = 0; i < 24; i++)
      await ctx.db.insert("notes", {
        userId,
        title: "winter",
        body: "winter",
        updatedAt: i,
      })
    return ctx.db.insert("notes", {
      userId,
      title: "Outside",
      body: "private",
      updatedAt: 0,
    })
  })
  const search = (text: string) =>
    user.query(internal.search.rankForChat, {
      chatId,
      text,
      projectId,
      semantic: [{ id: other, kind: "note", title: "Outside" }],
    })
  expect((await search("winter"))?.map((h) => h.id)).toEqual([noteId])
  expect(await search("private")).toEqual([])
  const read = () =>
    user.query(api.search.source, {
      kind: "note",
      origin: chatId,
      id: noteId,
      read: true,
    })
  expect((await read())?.body).toContain("winter")
  await t.run((ctx) => ctx.db.patch(noteId, { projectId: undefined }))
  expect(await read()).toBeNull()
  await t.run((ctx) => ctx.db.patch(chatId, { projectId: undefined, noteId }))
  expect(await search("winter")).toBeNull()
  const account = () =>
    user.query(internal.search.rankForChat, {
      chatId,
      text: "private",
      semantic: [],
    })
  expect((await account())?.map((h) => h.id)).toEqual([other])
  await t.run((ctx) => ctx.db.patch(noteId, { projectId }))
  expect(await account()).toBeNull()
  await t.run((ctx) => ctx.db.patch(chatId, { projectId }))
  expect(await search("private")).toEqual([])
  await t.run((ctx) =>
    ctx.db.patch(chatId, { projectId: undefined, noteId: undefined })
  )
  expect((await account())?.map((h) => h.id)).toEqual([other])
  await t.run((ctx) => ctx.db.patch(projectId, { archived: true }))
  expect(await read()).toBeNull()
})

it("backfills chat scope and reads the anchored exchange after a move", async () => {
  const { t, user, chatId, projectId, userId } = await setup()
  const ids = await t.run(async (ctx) => {
    await ctx.db.patch(projectId, { archived: false })
    const id = await ctx.db.insert("chats", {
      userId,
      projectId,
      title: "History",
      modelId: "test",
      pinned: false,
      updatedAt: 1,
    })
    const base = {
      userId,
      chatId: id,
      status: "done" as const,
      parts: [],
      updatedAt: 1,
    }
    const questionId = await ctx.db.insert("messages", {
      ...base,
      role: "user",
      uiId: "q",
      searchText: "Which provider?",
    })
    const answerId = await ctx.db.insert("messages", {
      ...base,
      role: "assistant",
      uiId: "a",
      questionId,
      searchText: "Clerk",
    })
    const vector = await ctx.db.insert("chatEmbeddings", {
      userId,
      chatId: id,
      answerId,
      model: MODEL,
      version: VERSION,
      attempt: 1,
      status: "ready",
    })
    return { id, questionId, answerId, vector }
  })
  await t.mutation(internal.embeddings.syncScope, {})
  const hits = await user.query(internal.search.rankForChat, {
    chatId,
    text: "Clerk",
    projectId,
    semantic: [],
  })
  expect(hits?.[0]?.messageId).toBe(ids.answerId)
  for (const anchor of [ids.questionId, ids.answerId]) {
    const page = await user.query(api.search.source, {
      origin: chatId,
      kind: "chat",
      id: ids.id,
      anchor,
      read: true,
    })
    expect(page?.messages?.map((m) => m.text)).toEqual([
      "Which provider?",
      "Clerk",
    ])
  }
  expect((await t.run((ctx) => ctx.db.get(ids.vector)))?.projectId).toBe(
    projectId
  )
  await t.run((ctx) => ctx.db.patch(ids.id, { projectId: undefined }))
  expect(
    await user.query(api.search.source, {
      origin: chatId,
      kind: "chat",
      id: ids.id,
      read: true,
    })
  ).toBeNull()
  await t.mutation(internal.embeddings.syncScope, { chatId: ids.id })
  expect(
    (await t.run((ctx) => ctx.db.get(ids.vector)))?.projectId
  ).toBeUndefined()
})

it("filters vector candidates by project before taking the top hits and falls back on outage", async () => {
  const { t, user, userId, projectId, chatId, noteId } = await setup()
  const fetcher = mockEmbedding()
  await t.run(async (ctx) => {
    await ctx.db.patch(projectId, { archived: false })
    const row = {
      userId,
      model: MODEL,
      version: VERSION,
      status: "ready" as const,
      attempts: 1,
      updatedAt: 1,
      embedding: axis(0),
    }
    for (let i = 0; i < 21; i++) {
      const outside = await ctx.db.insert("notes", {
        userId,
        title: "Elsewhere",
        body: "",
        updatedAt: 1,
      })
      await ctx.db.insert("noteEmbeddings", { ...row, noteId: outside })
    }
    await ctx.db.insert("noteEmbeddings", { ...row, noteId, projectId })
  })
  const semantic = await user.action(api.search.forChat, {
    chatId,
    text: "snowfall",
  })
  expect(semantic?.hits.map((h) => h.id)).toEqual([noteId])
  fetcher.mockResolvedValueOnce(new Response(null, { status: 503 }))
  const fallback = await user.action(api.search.forChat, {
    chatId,
    text: "winter",
  })
  expect(fallback?.keywordOnly).toBe(true)
  expect(fallback?.hits.map((h) => h.id)).toEqual([noteId])
})
