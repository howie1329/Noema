import { v } from "convex/values"

import { query } from "./_generated/server"
import { getCurrentUserIfExists } from "./lib/auth"

const versionDoc = v.object({
  _id: v.id("noteVersions"),
  _creationTime: v.number(),
  noteId: v.id("notes"),
  userId: v.id("users"),
  title: v.string(),
  body: v.string(),
  source: v.literal("ai-edit"),
  createdAt: v.number(),
})

export const listByNote = query({
  args: { noteId: v.id("notes") },
  returns: v.array(versionDoc),
  handler: async (ctx, args) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) return []
    const note = await ctx.db.get("notes", args.noteId)
    if (!note || note.userId !== user._id) return []
    return await ctx.db
      .query("noteVersions")
      .withIndex("by_note", (q) => q.eq("noteId", args.noteId))
      .order("desc")
      .take(50)
  },
})
