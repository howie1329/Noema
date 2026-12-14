"use node"
import { v } from "convex/values"
import { internalAction } from "./_generated/server"
import { queryVector } from "./lib/embedding_provider"

export const generate = internalAction({
  args: { text: v.string() },
  returns: v.union(v.null(), v.array(v.float64())),
  handler: async (_, { text }) => {
    try {
      return await queryVector(text)
    } catch {
      return null
    }
  },
})
