import { api } from "@convex/_generated/api"
import { useConvexAuth, useMutation } from "convex/react"
import { useEffect, useRef } from "react"

/** Upserts the signed-in Clerk user into Convex on first app visit. */
export function EnsureConvexUser() {
  const { isAuthenticated, isLoading } = useConvexAuth()
  const ensureCurrent = useMutation(api.users.ensureCurrent)
  const started = useRef(false)

  useEffect(() => {
    if (isLoading || !isAuthenticated || started.current) {
      return
    }
    started.current = true
    void ensureCurrent().catch(() => {
      started.current = false
    })
  }, [isAuthenticated, isLoading, ensureCurrent])

  return null
}