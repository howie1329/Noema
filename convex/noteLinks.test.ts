/// <reference types="vite/client" />
import { convexTest } from "convex-test"
import { expect, it } from "vitest"

import { api } from "./_generated/api"
import { mentionMarkdown } from "./lib/mentions"
import schema from "./schema"

const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"])

async function setup() {
  const t = convexTest(schema, modules)
  const tokenIdentifier = "https://clerk.example|links"
  const userId = await t.run((ctx) =>
    ctx.db.insert("users", { tokenIdentifier, clerkId: "links" }),
  )
  const owner = t.withIdentity({ tokenIdentifier })
  const projectId = await owner.mutation(api.projects.create, {
    name: "Launch",
  })
  const noteId = await owner.mutation(api.notes.create, {
    title: "Source",
    projectId,
  })
  const targetId = await owner.mutation(api.notes.create, {
    title: "Target",
    projectId,
  })
  const chatId = await owner.mutation(api.chats.create, {
    title: "Thread",
    projectId,
  })
  return { t, owner, userId, projectId, noteId, targetId, chatId }
}

it("records owned mentions and resolves both directions", async () => {
  const { t, owner, noteId, targetId, chatId, projectId } = await setup()
  const foreign = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      tokenIdentifier: "other",
      clerkId: "other",
    })
    return ctx.db.insert("notes", {
      userId,
      title: "Private",
      body: "",
      updatedAt: 0,
    })
  })
  await owner.mutation(api.notes.update, {
    noteId,
    body: [
      `See ${mentionMarkdown("note", targetId, "Old title")}`,
      mentionMarkdown("note", targetId, "Old title"),
      mentionMarkdown("note", noteId, "Source"),
      mentionMarkdown("chat", chatId, "Thread"),
      mentionMarkdown("folder", projectId, "Launch"),
      mentionMarkdown("note", foreign, "Private"),
      mentionMarkdown("note", "not-an-id", "Missing"),
    ].join(" "),
  })
  expect(await owner.query(api.noteLinks.outgoing, { noteId })).toEqual([
    {
      id: targetId,
      kind: "note",
      title: "Target",
      folder: "Launch",
      available: true,
    },
    {
      id: chatId,
      kind: "chat",
      title: "Thread",
      folder: "Launch",
      available: true,
    },
    {
      id: projectId,
      kind: "folder",
      title: "Launch",
      available: true,
    },
  ])
  expect(await owner.query(api.noteLinks.incoming, { noteId: targetId })).toEqual(
    [
      {
        id: noteId,
        kind: "note",
        title: "Source",
        folder: "Launch",
        available: true,
      },
    ],
  )
  await owner.mutation(api.notes.update, { noteId: targetId, title: "Renamed" })
  expect(
    (await owner.query(api.noteLinks.outgoing, { noteId }))[0],
  ).toMatchObject({ title: "Renamed" })
  await owner.mutation(api.notes.remove, { noteId: targetId })
  expect(
    (await owner.query(api.noteLinks.outgoing, { noteId }))[0],
  ).toMatchObject({ available: false, title: "Unavailable" })
  await owner.mutation(api.notes.remove, { noteId })
  expect(
    await t.run((ctx) => ctx.db.query("noteLinks").collect()),
  ).toEqual([])
})
