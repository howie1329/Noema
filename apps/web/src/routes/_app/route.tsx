import { Outlet, createFileRoute, redirect } from "@tanstack/react-router"
import { createServerFn } from "@tanstack/react-start"
import { auth } from "@clerk/tanstack-react-start/server"

import { EnsureConvexUser } from "@/components/ensure-convex-user"

const ensureAuthenticated = createServerFn({ method: "GET" }).handler(
  async () => {
    const { isAuthenticated } = await auth()
    if (!isAuthenticated) {
      throw redirect({
        to: "/sign-in/$",
        params: { _splat: "" },
        search: { redirect_url: "/home" },
      })
    }
    return { authenticated: true as const }
  },
)

export const Route = createFileRoute("/_app")({
  beforeLoad: async () => {
    await ensureAuthenticated()
  },
  component: AppLayout,
})

function AppLayout() {
  return (
    <div className="h-dvh overflow-hidden text-foreground">
      <EnsureConvexUser />
      <Outlet />
    </div>
  )
}