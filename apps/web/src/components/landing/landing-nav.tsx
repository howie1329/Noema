import { useEffect, useState } from "react"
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
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 4)
    update()
    window.addEventListener("scroll", update, { passive: true })
    return () => window.removeEventListener("scroll", update)
  }, [])
  return (
    <header
      className="sticky top-0 z-20 border-b border-transparent data-[scrolled=true]:border-border data-[scrolled=true]:bg-background"
      data-scrolled={scrolled}
    >
      <nav
        aria-label="Main"
        className="mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between px-4 sm:px-8"
      >
        <div className="flex items-center gap-10">
          <Wordmark />
          <a
            href="#product"
            className="hidden text-[13px] font-medium text-muted-foreground hover:text-foreground sm:block"
          >
            Product
          </a>
        </div>
        <div className="flex items-center gap-1 sm:gap-3">
          <ModeToggle />
          <SignInButton mode="modal">
            <Button
              variant="ghost"
              className="h-11 rounded-lg px-2 text-[13px] sm:px-3"
            >
              Sign in
            </Button>
          </SignInButton>
          <GetStarted compact />
        </div>
      </nav>
    </header>
  )
}
