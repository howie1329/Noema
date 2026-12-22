import assert from "node:assert/strict"
import { test } from "node:test"
import {
  mergeSearchResults,
  createSearchCache,
  type SearchHit,
} from "./hybrid-search"

function hit(id: string, kind: SearchHit["kind"] = "note"): SearchHit {
  return { id: id as SearchHit["id"], title: id, kind }
}

test("fusion protects exact matches and boosts overlap with keyword excerpts", () => {
  const keywordResults = [
    hit("ABC", "folder"),
    hit("abc", "chat"),
    hit("first"),
    { ...hit("both"), excerpt: "keyword" },
  ]
  const semanticResults = [{ ...hit("both"), excerpt: "semantic" }, hit("next")]
  const results = mergeSearchResults({
    query: " abc ",
    keywordResults,
    semanticResults,
  })
  assert.deepEqual(
    results.map((h) => h.id),
    ["ABC", "abc", "both", "next", "first"]
  )
  assert.equal(results[2].excerpt, "keyword")
  assert.deepEqual(
    mergeSearchResults({ query: "", keywordResults, semanticResults: [] }),
    keywordResults
  )
  assert.deepEqual(
    mergeSearchResults({
      query: "next",
      keywordResults: [],
      semanticResults,
    }).map((h) => h.id),
    ["next", "both"]
  )
  assert.deepEqual(
    mergeSearchResults({ query: "", keywordResults: [], semanticResults: [] }),
    []
  )
})
test("ties prefer keywords and late results preserve the selected row under the cap", () => {
  const keywordResults = Array.from({ length: 20 }, (_, i) => hit(String(i)))
  const semanticResults = keywordResults.map((h) => hit("s" + h.id))
  const results = mergeSearchResults({
    query: "word",
    keywordResults,
    semanticResults,
    selected: "19",
  })
  assert.equal(results.length, 20)
  assert.deepEqual(
    results.slice(0, 4).map((h) => h.id),
    ["0", "s0", "1", "s1"]
  )
  assert.equal(results[19].id, "19")
})
test("cache deduplicates calls, expires empty results, skips failures and evicts least recently used", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 0 })
  const cache = createSearchCache()
  let calls = 0
  const fetcher = async () => {
    calls++
    return []
  }
  await Promise.all([cache.get("A b", fetcher), cache.get(" a  B ", fetcher)])
  assert.equal(calls, 1)
  for (let i = 0; i < 49; i++) await cache.get(String(i), fetcher)
  await cache.get("a b", fetcher)
  await cache.get("new", fetcher)
  await cache.get("0", fetcher)
  assert.equal(calls, 52)
  t.mock.timers.tick(300000)
  await cache.get("a b", fetcher)
  await cache.get("failed", async () => null)
  await cache.get("failed", fetcher)
  assert.equal(calls, 54)
})
test("invalidating pending results prevents stale writes", async () => {
  const cache = createSearchCache()
  const old = cache.get("term", async () => [hit("stale")])
  cache.clear()
  await old
  assert.deepEqual(await cache.get("term", async () => []), [])
})

test("a title match inherits the semantic excerpt and message together", () => {
  const chat = hit("plans", "chat")
  const match = {
    ...chat,
    excerpt: "twelve dollars",
    messageId: "answer" as SearchHit["messageId"],
  }
  assert.deepEqual(
    mergeSearchResults({
      query: "plans",
      keywordResults: [chat],
      semanticResults: [match],
    }),
    [match]
  )
})
