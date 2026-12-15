import { ModeToggle } from "@/components/mode-toggle"
import { SignInButton } from "@clerk/tanstack-react-start"
import { Link } from "@tanstack/react-router"

import { Button } from "@workspace/ui/components/button"
import { BrandMark } from "@/components/landing/brand-mark"
import { GetStarted } from "@/components/landing/get-started"

export function Wordmark() {
  return (
    <Link
      to="/"
      className="flex items-center gap-1.5 text-lg font-semibold tracking-tight"
    >
      <BrandMark className="size-7" />
      Noema
    </Link>
  )
}

export function LandingNav() {
  return (
    <header className="mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between px-5 sm:px-8">
      <Wordmark />
      <div className="flex items-center gap-1 sm:gap-3">
        <ModeToggle />
        <SignInButton mode="modal">
          <Button variant="ghost" className="h-11 rounded-lg px-2 sm:px-3">
            Sign in
          </Button>
        </SignInButton>
        <GetStarted compact />
      </div>
    </header>
  )
}
