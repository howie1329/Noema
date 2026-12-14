/// <reference types="vite/client" />
import { convexTest } from "convex-test"
import { expect, it } from "vitest"
import { api } from "./_generated/api"
import schema from "./schema"

const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"])

it("pages owned folder rows by update time without returning note bodies", async () => {
  const t = convexTest(schema, modules)
  const owner = t.withIdentity({ tokenIdentifier: "owner" })
  const projectId = await t.run(async ({ db }) => {
    const userId = await db.insert("users", {
      tokenIdentifier: "owner",
      clerkId: "a",
    })
    await db.insert("users", { tokenIdentifier: "other", clerkId: "b" })
    const projectId = await db.insert("projects", {
      name: "Slate",
      userId,
      archived: false,
      updatedAt: 1,
    })
    for (let i = 0; i < 12; i++) {
      await db.insert("notes", {
        projectId,
        userId,
        title: String(i),
        body: "private",
        updatedAt: i,
        sidebarOrder: i,
      })
    }
    await db.insert("notes", {
      userId,
      title: "Loose",
      body: "",
      updatedAt: 100,
    })
    await db.insert("chats", {
      userId,
      projectId,
      title: " ",
      modelId: "test",
      pinned: false,
      updatedAt: 5,
    })
    return projectId
  })
  const args = {
    projectId,
    table: "notes" as const,
    paginationOpts: { numItems: 8, cursor: null },
  }
  const first = await owner.query(api.projects.items, args)
  expect(first.page).toHaveLength(8)
  expect(first.page[0]).toMatchObject({ title: "11", kind: "note" })
  expect(first.page[0]).not.toHaveProperty("body")
  const next = await owner.query(api.projects.items, {
    ...args,
    paginationOpts: { numItems: 8, cursor: first.continueCursor },
  })
  expect(next.page.map((item) => item.updatedAt)).toEqual([3, 2, 1, 0])
  expect(next.isDone).toBe(true)
  const chats = await owner.query(api.projects.items, {
    ...args,
    table: "chats",
  })
  expect(chats.page).toMatchObject([{ kind: "chat", title: "Untitled chat" }])
  const other = t.withIdentity({ tokenIdentifier: "other" })
  expect((await other.query(api.projects.items, args)).page).toEqual([])
  expect((await t.query(api.projects.items, args)).page).toEqual([])
})
