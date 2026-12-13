import { useCallback, useState } from "react"
import { useQueries } from "convex/react"
import type { FunctionReference } from "convex/server"

// Keep individual subscriptions only for open items outside the initial page.
export function useSearchItems<T extends { _id: string }>(
  page: T[] | undefined,
  request: (id: T["_id"]) => {
    query: FunctionReference<"query">
    args: Record<string, string>
  },
) {
  const [included, setIncluded] = useState<T["_id"][]>([])
  const missing = page
    ? included.filter((id) => !page.some((row) => row._id === id))
    : []
  const extra = useQueries(
    Object.fromEntries(missing.map((id) => [id, request(id)])),
  )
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
      ids.every((id) => open.has(id)) ? ids : ids.filter((id) => open.has(id)),
    )
  }, [])
  return { items, extra, include, retain }
}
