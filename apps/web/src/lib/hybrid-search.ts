import type { FunctionReturnType } from "convex/server"
import type { api } from "@convex/_generated/api"

export type SearchHit = FunctionReturnType<typeof api.search.workspace>[number]

export function mergeSearchResults({
  query,
  keywordResults,
  semanticResults,
  selected,
}: {
  query: string
  keywordResults: SearchHit[]
  semanticResults: SearchHit[]
  selected?: string
}) {
  const term = query.trim().toLowerCase()
  type Ranked = {
    hit: SearchHit
    keyword: number
    semantic: number
    exact: boolean
  }
  const rows = new Map<string, Ranked>()
  function add(hits: SearchHit[], source: "keyword" | "semantic") {
    hits.forEach((hit, index) => {
      const key = hit.kind + ":" + hit.id
      const row = rows.get(key) ?? {
        hit,
        keyword: Infinity,
        semantic: Infinity,
        exact: hit.title.trim().toLowerCase() === term,
      }
      if (row[source] !== Infinity) return
      row[source] = index + 1
      if (!row.hit.excerpt && hit.excerpt)
        row.hit = { ...row.hit, excerpt: hit.excerpt, messageId: hit.messageId }
      rows.set(key, row)
    })
  }
  add(keywordResults, "keyword")
  add(semanticResults, "semantic")
  const score = (r: Ranked) => 1 / (60 + r.keyword) + 1 / (60 + r.semantic)
  const ranked = [...rows.values()]
  if (semanticResults.length)
    ranked.sort(
      (a, b) =>
        Number(b.exact) - Number(a.exact) ||
        (a.exact ? 0 : score(b) - score(a)) ||
        a.keyword - b.keyword ||
        a.semantic - b.semantic ||
        a.hit.id.localeCompare(b.hit.id)
    )
  const top = ranked.slice(0, 20).map((r) => r.hit)
  const pinned = selected && ranked.slice(20).find((r) => r.hit.id === selected)
  if (pinned) top[19] = pinned.hit
  return top
}

type Entry = { results: SearchHit[]; expiresAt: number }
export function createSearchCache() {
  const entries = new Map<string, Entry>()
  const pending = new Map<string, Promise<SearchHit[] | null>>()
  return {
    cancelPending(except?: string) {
      for (const key of pending.keys()) if (key !== except) pending.delete(key)
    },
    clear() {
      entries.clear()
      pending.clear()
    },
    async get(text: string, fetchResults: () => Promise<SearchHit[] | null>) {
      const key = text.trim().replace(/\s+/g, " ").toLowerCase()
      const entry = entries.get(key)
      entries.delete(key)
      if ("env" in import.meta && import.meta.env.DEV)
        console.debug(
          "semantic cache",
          entry && entry.expiresAt > Date.now() ? "hit" : "miss"
        )
      if (entry && entry.expiresAt > Date.now()) {
        entries.set(key, entry)
        return entry.results
      }
      const active = pending.get(key)
      if (active) return active
      const request = fetchResults()
      pending.set(key, request)
      try {
        const results = await request
        if (results && pending.get(key) === request) {
          entries.set(key, { results, expiresAt: Date.now() + 300_000 })
          if (entries.size > 50) entries.delete(entries.keys().next().value!)
        }
        return results
      } finally {
        if (pending.get(key) === request) pending.delete(key)
      }
    },
  }
}
