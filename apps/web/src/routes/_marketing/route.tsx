import { Outlet, createFileRoute } from "@tanstack/react-router"

import { ModeToggle } from "@/components/mode-toggle"
import { LandingNav, Wordmark } from "@/components/landing/landing-nav"

export const Route = createFileRoute("/_marketing")({
  component: MarketingLayout,
})

function MarketingLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground selection:bg-foreground selection:text-background">
      <LandingNav />
      <Outlet />
      <footer className="mx-auto flex w-full max-w-[1200px] items-center justify-between px-5 py-6 sm:px-8">
        <Wordmark />
        <ModeToggle showLabel />
      </footer>
    </div>
  )
}
