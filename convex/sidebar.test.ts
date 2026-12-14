/// <reference types="vite/client" />
import { convexTest } from "convex-test"
import { describe, expect, it } from "vitest"

import { api } from "./_generated/api"
import schema from "./schema"

const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"])
const tokenIdentifier = "https://clerk.example|user_sidebar"

function authed() {
  const t = convexTest(schema, modules)
  return {
    t,
    asUser: t.withIdentity({ tokenIdentifier }),
  }
}

async function seedWorkspace(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      tokenIdentifier,
      clerkId: "user_sidebar",
    })
    const folderA = await ctx.db.insert("projects", {
      userId,
      name: "Noema",
      archived: false,
      updatedAt: 1,
    })
    const folderB = await ctx.db.insert("projects", {
      userId,
      name: "Daily log",
      archived: false,
      updatedAt: 2,
    })
    const noteId = await ctx.db.insert("notes", {
      userId,
      title: "Product brief",
      body: "",
      projectId: folderA,
      updatedAt: 3,
    })
    const noteChatId = await ctx.db.insert("chats", {
      userId,
      title: "Product brief",
      pinned: false,
      modelId: "openai/gpt-4.1-mini",
      noteId,
      projectId: folderA,
      updatedAt: 4,
    })
    const looseChatId = await ctx.db.insert("chats", {
      userId,
      title: "Today",
      pinned: false,
      modelId: "openai/gpt-4.1-mini",
      updatedAt: 5,
    })
    const otherNoteId = await ctx.db.insert("notes", {
      userId,
      title: "Scratch",
      body: "",
      projectId: folderB,
      sidebarOrder: 0,
      updatedAt: 6,
    })
    return { folderA, folderB, noteId, noteChatId, looseChatId, otherNoteId }
  })
}

describe("sidebar.move", () => {
  it("moves a note, orders the destination, and carries its chat", async () => {
    const { t, asUser } = authed()
    const seeded = await seedWorkspace(t)

    await asUser.mutation(api.sidebar.move, {
      item: { kind: "note", noteId: seeded.noteId },
      projectId: seeded.folderB,
      siblingOrders: [
        { kind: "note", noteId: seeded.noteId, sidebarOrder: 0 },
        { kind: "note", noteId: seeded.otherNoteId, sidebarOrder: 1 },
      ],
    })

    const after = await t.run(async (ctx) => ({
      note: await ctx.db.get(seeded.noteId),
      chat: await ctx.db.get(seeded.noteChatId),
      other: await ctx.db.get(seeded.otherNoteId),
    }))
    expect(after.note?.projectId).toBe(seeded.folderB)
    expect(after.note?.sidebarOrder).toBe(0)
    expect(after.chat?.projectId).toBe(seeded.folderB)
    expect(after.other?.sidebarOrder).toBe(1)
  })

  it("moves a loose chat into a folder", async () => {
    const { t, asUser } = authed()
    const seeded = await seedWorkspace(t)

    await asUser.mutation(api.sidebar.move, {
      item: { kind: "chat", chatId: seeded.looseChatId },
      projectId: seeded.folderA,
      siblingOrders: [
        { kind: "chat", chatId: seeded.looseChatId, sidebarOrder: 0 },
      ],
    })

    const chat = await t.run(async (ctx) => ctx.db.get(seeded.looseChatId))
    expect(chat?.projectId).toBe(seeded.folderA)
    expect(chat?.sidebarOrder).toBe(0)
  })

  it("refuses to file a chat that belongs to a note", async () => {
    const { t, asUser } = authed()
    const seeded = await seedWorkspace(t)

    await expect(
      asUser.mutation(api.sidebar.move, {
        item: { kind: "chat", chatId: seeded.noteChatId },
        projectId: seeded.folderB,
        siblingOrders: [],
      }),
    ).rejects.toThrow(/stays with its note/)
  })

  it("refuses a folder change from chat update when the chat belongs to a note", async () => {
    const { t, asUser } = authed()
    const seeded = await seedWorkspace(t)

    await expect(
      asUser.mutation(api.chats.update, {
        chatId: seeded.noteChatId,
        projectId: seeded.folderB,
      }),
    ).rejects.toThrow(/stays with its note/)
  })
})

describe("sidebar shortcuts", () => {
  it("keeps insertion order and resolves current titles, folders and visibility", async () => {
    const { t, asUser } = authed()
    const { noteId, folderA, folderB, looseChatId, noteChatId } =
      await seedWorkspace(t)
    const read = () => asUser.query(api.sidebar.getShortcuts, {})
    for (const id of [noteId, looseChatId, noteChatId, looseChatId])
      await asUser.mutation(api.sidebar.recordOpen, { id })
    for (const id of [folderA, noteId, noteChatId, noteId])
      await asUser.mutation(api.sidebar.setPinned, { id, pinned: true })
    expect((await read()).pins.map((row) => row.id)).toEqual([
      folderA,
      noteId,
      noteChatId,
    ])
    expect((await read()).recent.map((row) => row.id)).toEqual([looseChatId])
    await t.run(async (ctx) => {
      await ctx.db.patch(noteId, { title: "Renamed", projectId: folderB })
      await ctx.db.patch(folderA, { archived: true })
      await ctx.db.delete(looseChatId)
    })
    expect((await read()).pins).toEqual([
      { id: noteId, kind: "note", title: "Renamed", folder: "Daily log" },
    ])
    await asUser.mutation(api.sidebar.setPinned, { id: noteId, pinned: false })
    expect((await read()).recent.map((row) => row.id)).toEqual([noteId])
  })

  it("deduplicates opens, caps history and isolates accounts", async () => {
    const { t, asUser } = authed()
    const { noteId } = await seedWorkspace(t)
    const other = t.withIdentity({ tokenIdentifier: "other", subject: "other" })
    await other.mutation(api.users.ensureCurrent, {})
    await expect(
      other.mutation(api.sidebar.setPinned, { id: noteId, pinned: true }),
    ).rejects.toThrow()
    await other.mutation(api.sidebar.recordOpen, { id: noteId })
    const ids = await t.run(async (ctx) => {
      const note = (await ctx.db.get(noteId))!
      return await Promise.all(
        Array.from({ length: 26 }, (_, i) =>
          ctx.db.insert("notes", {
            userId: note.userId,
            title: String(i),
            body: "",
            updatedAt: i,
          }),
        ),
      )
    })
    for (const id of [...ids, ids[23]])
      await asUser.mutation(api.sidebar.recordOpen, { id })
    expect(
      (await asUser.query(api.sidebar.getShortcuts, {})).recent.map(
        (row) => row.title,
      ),
    ).toEqual(["23", "25", "24", "22", "21"])
    const expanded = await asUser.query(api.sidebar.getShortcuts, { allRecent: true })
    expect(expanded.recent).toHaveLength(25)
    expect(expanded.recent[0].id).toEqual(ids[23])
    expect(
      await t.run(
        async (ctx) =>
          (await ctx.db.query("sidebarPreferences").unique())?.recent.length,
      ),
    ).toBe(25)
    expect(await other.query(api.sidebar.getShortcuts, {})).toEqual({
      pins: [],
      recent: [],
    })
  })
})
