import { useCallback, useMemo, useState } from "react"
import { useQueries } from "convex/react"
import type { FunctionReference } from "convex/server"

// Keep individual subscriptions only for open items outside the initial page.
export function useSearchItems<T extends { _id: string }>(
  page: T[] | undefined,
  request: (id: T["_id"]) => {
    query: FunctionReference<"query">
    args: Record<string, string>
  }
) {
  const [included, setIncluded] = useState<T["_id"][]>([])
  // Convex recreates the subscription when the request object changes.
  const missing = useMemo(
    () =>
      page ? included.filter((id) => !page.some((row) => row._id === id)) : [],
    [included, page]
  )
  const queries = useMemo(
    () => Object.fromEntries(missing.map((id) => [id, request(id)])),
    [missing, request]
  )
  const extra = useQueries(queries)
  const items = missing.length ? [...(page ?? [])] : (page ?? [])
  for (const id of missing) {
    const item = extra[id] as T | null | Error | undefined
    if (item && !(item instanceof Error)) items.push(item)
  }
  const include = useCallback((id: T["_id"]) => {
    setIncluded((ids) => (ids.includes(id) ? ids : [...ids, id]))
  }, [])
  const retain = useCallback((open: Set<string>) => {
    setIncluded((ids) =>
      ids.every((id) => open.has(id)) ? ids : ids.filter((id) => open.has(id))
    )
  }, [])
  return { items, extra, include, retain }
}
