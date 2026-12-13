/// <reference types="vite/client" />
import { convexTest } from "convex-test"
import { expect, it } from "vitest"
import { api, internal } from "./_generated/api"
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
    await user.query(api.search.workspace, { text: "winter" }),
  ).toHaveLength(1)
  expect(
    await user.query(api.search.workspace, { text: "archive" }),
  ).toMatchObject([{ id: projectId }])
  expect(
    await user.query(api.search.workspace, {
      text: "",
      recent: [foreign, chatId, noteId],
    }),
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
    expect.objectContaining({ id: chatId, excerpt: "winter" }),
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
    }),
  )
  await t.mutation(internal.messages.backfillSearchText, {})
  await t.mutation(internal.messages.backfillSearchText, {})
  expect(
    await user.query(api.search.workspace, { text: "historical" }),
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
    await user.query(api.search.workspace, { text: "recent" }),
  ).toHaveLength(20)
})
