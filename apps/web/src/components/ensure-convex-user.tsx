import { api } from "@convex/_generated/api"
import { useConvexAuth, useMutation } from "convex/react"
import { useEffect, useRef } from "react"

import {
  toastConvexError,
  toastWorkspaceSetupHint,
} from "@/lib/toast-convex-error"
import { toast } from "@workspace/ui/components/sonner"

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
    void ensureCurrent().catch((error) => {
      started.current = false
      const message = error instanceof Error ? error.message : ""
      const needsSetup = /not authenticated|user not found/i.test(message)
      if (needsSetup) {
        toast.error("Couldn't sync your account", {
          description: toastWorkspaceSetupHint(),
        })
      } else {
        toastConvexError("Couldn't sync your account", error)
      }
    })
  }, [isAuthenticated, isLoading, ensureCurrent])

  return null
}