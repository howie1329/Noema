import { useEffect, useRef, useState } from "react"
import { useConvex } from "convex/react"
import { api } from "@convex/_generated/api"
import {
  mergeSearchResults,
  type createSearchCache,
  type SearchHit,
} from "../lib/hybrid-search"

type SearchPage = {
  term: string
  revision: number | undefined
  keyword?: SearchHit[] | null
  semantic?: SearchHit[] | null
}

export function useHybridSearch(
  term: string,
  revision: number | undefined,
  cache: React.RefObject<ReturnType<typeof createSearchCache>>,
  selected?: string,
) {
  const client = useConvex()
  const sequence = useRef(0)
  const [attempt, retry] = useState(0)
  const [page, setPage] = useState<SearchPage>({
    term: "",
    revision: undefined,
  })
  const normalized = term.replace(/\s+/g, " ")
  const eligible = normalized.length >= 3 && term.length <= 160
  useEffect(() => {
    cache.current.cancelPending(normalized.toLowerCase())
    if (!term) return
    const id = ++sequence.current
    setPage({ term, revision })
    function accept(update: Partial<SearchPage>) {
      if (sequence.current === id)
        setPage((previous) => ({ ...previous, ...update }))
    }
    const keyword = setTimeout(async () => {
      try {
        accept({
          keyword: await client.query(api.search.workspace, { text: term }),
        })
      } catch {
        accept({ keyword: null })
      }
    }, 150)
    const semantic = eligible
      ? setTimeout(async () => {
          try {
            const results = await cache.current.get(normalized, () =>
              client.action(api.search.semantic, { text: normalized }),
            )
            accept({ semantic: results })
          } catch {
            accept({ semantic: null })
          }
        }, 400)
      : undefined
    return () => {
      sequence.current++
      clearTimeout(keyword)
      clearTimeout(semantic)
    }
  }, [term, normalized, eligible, client, attempt, revision, cache])
  const current =
    page.term === term && page.revision === revision ? page : undefined
  const results = mergeSearchResults({
    query: term,
    keywordResults: current?.keyword ?? [],
    semanticResults: current?.semantic ?? [],
    selected,
  })
  const pending =
    !!term &&
    (current?.keyword === undefined ||
      (eligible && current.semantic === undefined))
  return {
    results,
    isLoading: pending && !results.length,
    pending,
    error: !pending && !results.length && current?.keyword === null,
    retry: () => retry((n) => n + 1),
  }
}
