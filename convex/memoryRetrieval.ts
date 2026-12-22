import { v } from "convex/values"
import { internal } from "./_generated/api"
import type { Id } from "./_generated/dataModel"
import { action, internalQuery } from "./_generated/server"
import { requireCurrentUser } from "./lib/auth"
import { key, sections } from "./lib/memory_sections"

const source = v.union(v.id("notes"), v.id("chats"))
const hit = v.object({ id: v.id("memoryEntries"), score: v.number() })
const passage = v.object({
  folder: v.boolean(),
  text: v.string(),
  score: v.number(),
})
type Match = { id: Id<"memoryEntries">; score: number }
type Candidate = { folder: boolean; text: string; score: number }

export const candidates = internalQuery({
  args: {
    source,
    request: v.string(),
    matches: v.optional(v.array(hit)),
    generation: v.optional(v.number()),
  },
  returns: v.object({
    keys: v.array(v.string()),
    generation: v.number(),
    results: v.array(passage),
  }),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const generation = user.memoryGeneration ?? 0
    const empty = { keys: [], generation, results: [] }
    const item = await ctx.db.get(args.source)
    if (
      !item ||
      item.userId !== user._id ||
      user.useMemory === false ||
      (args.generation !== undefined && args.generation !== generation)
    )
      return empty
    const project = item.projectId ? await ctx.db.get(item.projectId) : null
    const scopes: Array<Id<"projects"> | undefined> = [undefined]
    if (project && project.userId === user._id && !project.archived)
      scopes.push(project._id)
    const docs = []
    for (const projectId of scopes) {
      const doc = await ctx.db
        .query("memoryDocuments")
        .withIndex("by_scope", (q) =>
          q.eq("userId", user._id).eq("projectId", projectId)
        )
        .unique()
      if (doc?.body) docs.push(doc)
    }
    const ready = docs.every((doc) => doc.indexedKey === key(doc))
    if (!args.matches && ready) return { ...empty, keys: docs.map(key) }
    const results: Candidate[] = []
    if (ready && args.matches?.length) {
      for (const match of args.matches) {
        const row = await ctx.db.get(match.id)
        const doc = docs.find((d) => d._id === row?.documentId)
        if (
          !row ||
          !doc ||
          row.userId !== user._id ||
          row.projectId !== doc.projectId ||
          row.key !== key(doc)
        )
          continue
        results.push({
          folder: !!doc.projectId,
          text: (
            row.heading +
            "\n" +
            doc.body.slice(row.start, row.end)
          ).trim(),
          score: match.score,
        })
      }
      if (
        docs.every((doc) => results.some((r) => r.folder === !!doc.projectId))
      )
        return { ...empty, results }
      results.length = 0
    }
    const terms = new Set(args.request.toLowerCase().match(/[\p{L}\p{N}]+/gu))
    for (const doc of docs) {
      const local: Candidate[] = []
      for (const part of sections(doc.body)) {
        const body = doc.body.slice(part.start, part.end)
        const words = new Set(body.toLowerCase().match(/[\p{L}\p{N}]+/gu))
        const title = new Set(
          part.heading.toLowerCase().match(/[\p{L}\p{N}]+/gu)
        )
        let score = 0
        for (const term of terms)
          score += title.has(term) ? 2 : words.has(term) ? 1 : 0
        if (score)
          local.push({
            folder: !!doc.projectId,
            text: (part.heading + "\n" + body).trim(),
            score,
          })
      }
      results.push(...local.sort((a, b) => b.score - a.score).slice(0, 8))
    }
    return { ...empty, results }
  },
})

export const retrieve = action({
  args: { source, request: v.string() },
  returns: v.array(passage),
  handler: async (ctx, { source, request }): Promise<Candidate[]> => {
    const args = { source, request: request.slice(0, 4000) }
    const start = Date.now()
    const plan = await ctx.runQuery(internal.memoryRetrieval.candidates, args)
    if (!plan.keys.length) return plan.results
    let matches: Match[] = []
    try {
      if (
        args.request.trim() &&
        (await ctx.runMutation(internal.search.reserve, {}))
      ) {
        const vector = await ctx.runAction(internal.embedQuery.generate, {
          text: args.request,
        })
        if (vector) {
          const groups = await Promise.all(
            plan.keys.map((key) =>
              ctx.vectorSearch("memoryEntries", "by_embedding", {
                vector,
                limit: 8,
                filter: (q) => q.eq("key", key),
              })
            )
          )
          matches = groups.flat().map((m) => ({ id: m._id, score: m._score }))
        }
      }
    } catch {
      matches = []
    }
    const final = await ctx.runQuery(internal.memoryRetrieval.candidates, {
      ...args,
      generation: plan.generation,
      matches,
    })
    console.info("Memory lookup", {
      elapsedMs: Date.now() - start,
      matches: matches.length,
    })
    return final.results
  },
})
