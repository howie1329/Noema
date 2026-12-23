export function mergeSearchResults<
  SearchHit extends {
    id: string
    kind: string
    title: string
    excerpt?: string
    messageId?: string
  },
>({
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
