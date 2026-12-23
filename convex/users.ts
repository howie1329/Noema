import { v } from "convex/values"

import { mutation, query } from "./_generated/server"

const userDoc = v.object({
  _id: v.id("users"),
  _creationTime: v.number(),
  tokenIdentifier: v.string(),
  clerkId: v.string(),
  email: v.optional(v.string()),
  name: v.optional(v.string()),
  imageUrl: v.optional(v.string()),
  memoryGeneration: v.optional(v.number()),
  useMemory: v.optional(v.boolean()),
  learnAutomatically: v.optional(v.boolean()),
  learningGeneration: v.optional(v.number()),
})

export const current = query({
  args: {},
  returns: v.union(userDoc, v.null()),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) {
      return null
    }
    return await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique()
  },
})

export const ensureCurrent = mutation({
  args: {},
  returns: v.id("users"),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) {
      throw new Error("Not authenticated")
    }

    const fields = {
      tokenIdentifier: identity.tokenIdentifier,
      clerkId: identity.subject,
      email: identity.email ?? undefined,
      name: identity.name ?? undefined,
      imageUrl: identity.pictureUrl ?? undefined,
    }

    const existing = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique()

    if (existing) {
      await ctx.db.patch(existing._id, {
        clerkId: fields.clerkId,
        email: fields.email,
        name: fields.name,
        imageUrl: fields.imageUrl,
      })
      return existing._id
    }

    return await ctx.db.insert("users", fields)
  },
})
