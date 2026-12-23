import { v } from "convex/values"

export const sourceId = v.union(v.id("chats"), v.id("notes"))
export const scope = v.union(v.id("projects"), v.null())
export const provenance = {
  userId: v.id("users"),
  source: sourceId,
  folder: v.optional(v.id("projects")),
  question: v.optional(v.id("messages")),
  reply: v.optional(v.id("messages")),
  revision: v.number(),
  born: v.number(),
  generation: v.number(),
}
export const proposal = v.object({
  quote: v.string(),
  fact: v.string(),
  scope: v.union(v.literal("personal"), v.literal("folder")),
  operation: v.union(
    v.literal("add"),
    v.literal("update"),
    v.literal("duplicate"),
    v.literal("review")
  ),
  previous: v.string(),
  sensitive: v.boolean(),
})
