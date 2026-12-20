/// <reference types="vite/client" />
import { convexTest } from "convex-test"
import { it, expect } from "vitest"
import { api } from "./_generated/api"
import schema from "./schema"

const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"])
const paginationOpts = { cursor: null, numItems: 50 }
async function seed() {
  const t = convexTest(schema, modules)
  const user = t.withIdentity({
    tokenIdentifier: "issuer|one",
    subject: "one",
    name: "Howard Thomas",
  })
  const other = t.withIdentity({
    tokenIdentifier: "issuer|two",
    subject: "two",
  })
  const userId = await user.mutation(api.users.ensureCurrent, {})
  await other.mutation(api.users.ensureCurrent, {})
  const folder = await user.mutation(api.projects.create, { name: "Business" })
  const pricing = await user.mutation(api.notes.create, {
    title: "Pricing",
    projectId: folder,
  })
  const loose = await user.mutation(api.notes.create, { title: "Loose" })
  await user.mutation(api.sidebar.setPinned, { id: loose, pinned: true })
  while (!(await user.mutation(api.workspaces.ensureDefault, {}))) {
    /* migrate */
  }
  const [initial] = (await user.query(api.workspaces.list, {}))!
  const workspaceId = await user.mutation(api.workspaces.create, {})
  return {
    t,
    user,
    userId,
    other,
    initial,
    workspaceId,
    folder,
    pricing,
    loose,
  }
}
it("migrates once, preserves shortcuts and isolates workspaces by owner", async () => {
  const { user, initial, workspaceId, other, loose } = await seed()
  expect(initial.name).toBe("Howard's workspace")
  await user.mutation(api.workspaces.ensureDefault, {})
  expect(await user.query(api.workspaces.list, {})).toHaveLength(2)
  expect(
    (await user.query(api.sidebar.getShortcuts, { workspaceId: initial._id }))
      .pins[0].id
  ).toBe(loose)
  expect(
    (await user.query(api.sidebar.getShortcuts, { workspaceId })).pins
  ).toEqual([])
  expect(
    (
      await user.query(api.workspaceItems.list, {
        workspaceId: initial._id,
        paginationOpts,
      })
    ).page
  ).toHaveLength(2)
  await expect(
    other.mutation(api.workspaceItems.add, { workspaceId, id: loose })
  ).rejects.toThrow()
  await expect(
    other.query(api.workspaceItems.list, { workspaceId, paginationOpts })
  ).rejects.toThrow()
  await expect(
    user.mutation(api.workspaces.remove, { workspaceId: initial._id })
  ).rejects.toThrow()
  await user.mutation(api.workspaces.rename, { workspaceId, name: " Launch " })
  expect((await user.query(api.workspaces.list, {}))?.[1].name).toBe("Launch")
})
it("opens one shared note, deduplicates it under its folder, and preserves shared data", async () => {
  const { user, workspaceId, folder, pricing } = await seed()
  const list = async () =>
    (await user.query(api.workspaceItems.list, { workspaceId, paginationOpts }))
      .page
  expect(await list()).toEqual([])
  await user.mutation(api.sidebar.recordOpen, { workspaceId, id: pricing })
  await user.mutation(api.sidebar.recordOpen, { workspaceId, id: pricing })
  expect(await list()).toMatchObject([{ title: "Pricing", folder: "Business" }])
  await user.mutation(api.workspaceItems.add, { workspaceId, id: folder })
  expect(await list()).toMatchObject([{ title: "Business" }])
  await user.mutation(api.workspaceItems.remove, { workspaceId, id: folder })
  expect(await list()).toMatchObject([{ title: "Pricing" }])
  await user.mutation(api.workspaceItems.add, { workspaceId, id: folder })
  await user.mutation(api.workspaceItems.remove, { workspaceId, id: pricing })
  expect(
    await user.query(api.workspaceItems.exclusions, { workspaceId })
  ).toEqual([pricing])
  expect(
    (await user.query(api.sidebar.getShortcuts, { workspaceId })).recent
  ).toEqual([])
  await user.mutation(api.sidebar.recordOpen, { workspaceId, id: pricing })
  expect(
    await user.query(api.workspaceItems.exclusions, { workspaceId })
  ).toEqual([])
  const chat = await user.mutation(api.chats.create, {
    workspaceId,
    title: "Launch chat",
  })
  await user.mutation(api.workspaces.remove, { workspaceId })
  expect(await user.query(api.notes.get, { noteId: pricing })).toMatchObject({
    projectId: folder,
  })
  expect(await user.query(api.chats.get, { chatId: chat })).toMatchObject({
    title: "Launch chat",
  })
})
it("pages past newer filed work and keeps the unseen tail intact when reordering", async () => {
  const { t, user, userId, workspaceId, folder, loose } = await seed()
  await t.run(async (ctx) => {
    for (let i = 0; i < 160; i++)
      await ctx.db.insert("notes", {
        userId,
        title: "File " + i,
        body: "",
        updatedAt: Date.now() + i,
        projectId: folder,
      })
  })
  expect((await user.query(api.notes.listLoose, { limit: 50 }))[0]._id).toBe(
    loose
  )
  for (let i = 0; i < 55; i++)
    await user.mutation(api.chats.create, { workspaceId, title: "Chat " + i })
  const first = await user.query(api.workspaceItems.list, {
    workspaceId,
    paginationOpts,
  })
  expect(first.page).toHaveLength(50)
  await user.mutation(api.workspaceItems.reorder, {
    workspaceId,
    id: first.page[4]._id,
    after: first.page[0]._id,
  })
  const next = await user.query(api.workspaceItems.list, {
    workspaceId,
    paginationOpts,
  })
  expect(next.page[1]._id).toBe(first.page[4]._id)
  const tail = await user.query(api.workspaceItems.list, {
    workspaceId,
    paginationOpts: { cursor: next.continueCursor, numItems: 50 },
  })
  expect(tail.page).toHaveLength(5)
  expect(new Set([...next.page, ...tail.page].map((row) => row._id)).size).toBe(
    55
  )
  for (const sort of ["name", "modified", "created"] as const) {
    const page = await user.query(api.workspaceItems.browse, {
      workspaceId,
      table: "chats",
      paginationOpts,
      sort,
    })
    expect(page.page.every((r) => r.member)).toBe(true)
  }
})

it("filters shared and inherited results across a multi-page backfill", async () => {
  const { user, t, userId, workspaceId, pricing, folder } = await seed()
  await user.mutation(api.workspaceItems.add, { workspaceId, id: folder })
  const args = {
    workspaceId,
    table: "notes" as const,
    sort: "modified" as const,
    paginationOpts,
    membersOnly: true,
  }
  expect(
    (await user.query(api.workspaceItems.browse, args)).page.map((r) => r._id)
  ).toEqual([pricing])
  await user.mutation(api.workspaceItems.remove, { workspaceId, id: pricing })
  expect((await user.query(api.workspaceItems.browse, args)).page).toEqual([])
  expect(
    (
      await user.query(api.workspaceItems.browse, {
        ...args,
        membersOnly: false,
        search: "pric",
      })
    ).page[0]
  ).toMatchObject({ member: false, folder: "Business" })
  const other = t.withIdentity({
    tokenIdentifier: "issuer|batch",
    subject: "batch",
  })
  const owner = await other.mutation(api.users.ensureCurrent, {})
  await t.run(async (ctx) => {
    for (let i = 0; i < 105; i++)
      await ctx.db.insert("notes", {
        userId: owner,
        title: "Old " + i,
        body: "",
        updatedAt: i,
      })
  })
  expect(await other.mutation(api.workspaces.ensureDefault, {})).toBe(false)
  expect(await other.mutation(api.workspaces.ensureDefault, {})).toBe(false)
  while (!(await other.mutation(api.workspaces.ensureDefault, {}))) {
    /* resume */
  }
  const first = (await other.query(api.workspaces.list, {}))![0]
  expect(first.userId).not.toBe(userId)
  const rows = await other.query(api.workspaceItems.list, {
    workspaceId: first._id,
    paginationOpts: { numItems: 120, cursor: null },
  })
  expect(rows.page).toHaveLength(105)
  expect(rows.page[0].title).toBe("Old 104")
  await expect(
    user.mutation(api.workspaceItems.add, { workspaceId, id: rows.page[0]._id })
  ).rejects.toThrow()
})

it("reaches every root in a library of 1,000 notes and 500 chats", async () => {
  const t = convexTest(schema, modules)
  const user = t.withIdentity({
    tokenIdentifier: "issuer|large",
    subject: "large",
  })
  const userId = await user.mutation(api.users.ensureCurrent, {})
  for (let batch = 0; batch < 10; batch++) {
    await t.run(async (ctx) => {
      for (let i = 0; i < 100; i++) {
        const updatedAt = batch * 100 + i
        await ctx.db.insert("notes", {
          userId,
          title: "Note " + updatedAt,
          body: "",
          updatedAt,
        })
        if (i % 2 === 0)
          await ctx.db.insert("chats", {
            userId,
            title: "Chat " + updatedAt,
            updatedAt,
            pinned: false,
            modelId: "test",
          })
      }
    })
  }
  while (!(await user.mutation(api.workspaces.ensureDefault, {}))) {
    /* bounded batches */
  }
  const [space] = (await user.query(api.workspaces.list, {}))!
  const ids = new Set<string>()
  let cursor: string | null = null
  for (let i = 0; i < 30; i++) {
    const result = await user.query(api.workspaceItems.list, {
      workspaceId: space._id,
      paginationOpts: { cursor, numItems: 50 },
    })
    expect(result.page).toHaveLength(50)
    for (const row of result.page) ids.add(row._id)
    cursor = result.continueCursor
    expect(result.isDone).toBe(i === 29)
  }
  expect(ids.size).toBe(1500)
}, 30000)
