import { Outlet, createFileRoute } from "@tanstack/react-router"

import { LandingNav } from "@/components/landing/landing-nav"

export const Route = createFileRoute("/_marketing")({
  component: MarketingLayout,
})

function MarketingLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground selection:bg-foreground selection:text-background">
      <LandingNav />
      <Outlet />
    </div>
  )
}
