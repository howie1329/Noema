import { Link } from "@tanstack/react-router"
import { Show, SignInButton, UserButton } from "@clerk/tanstack-react-start"

import { BrandMark } from "@/components/landing/brand-mark"
import { ModeToggle } from "@/components/mode-toggle"

const FEATURE_LINKS = [
  { label: "Notes", href: "#notes" },
  { label: "Auto-linking", href: "#auto-linking" },
  { label: "Chat", href: "#chat" },
  { label: "Privacy", href: "#privacy" },
] as const

function FeatureLinks({ className }: { className?: string }) {
  return (
    <>
      {FEATURE_LINKS.map((link) => (
        <a
          key={link.href}
          href={link.href}
          onClick={(event) => event.preventDefault()}
          className={className}
        >
          {link.label}
        </a>
      ))}
    </>
  )
}

const featureLinkClass =
  "rounded-sm text-xs text-foreground/75 transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"

export function LandingNav() {
  return (
    <header className="bg-zinc-100 dark:bg-zinc-950">
      <h1 className="sr-only">Noema</h1>
      <div className="mx-auto grid w-full max-w-6xl grid-cols-[1fr_auto] items-center gap-3 px-4 py-2.5 sm:px-6 md:grid-cols-[1fr_auto_1fr] lg:px-8">
        <Link
          to="/"
          className="flex items-center gap-2 justify-self-start text-xs font-medium tracking-tight text-foreground"
        >
          <BrandMark className="h-6 w-6" />
          Noema
        </Link>
        <nav
          className="hidden items-center gap-4 md:flex"
          aria-label="Features"
        >
          <FeatureLinks className={featureLinkClass} />
        </nav>
        <div className="flex items-center gap-1 justify-self-end">
          <Show when="signed-in">
            <UserButton
              appearance={{
                elements: {
                  avatarBox: "size-7",
                },
              }}
            />
          </Show>
          <Show when="signed-out">
            <SignInButton mode="modal">
              <button
                type="button"
                className="rounded-sm px-2 py-1 text-xs text-foreground/75 transition-colors hover:text-foreground"
              >
                Sign in
              </button>
            </SignInButton>
          </Show>
          <ModeToggle variant="ghost" className="size-7" />
        </div>
        <nav
          className="col-span-2 flex gap-3 overflow-x-auto md:hidden"
          aria-label="Features"
        >
          <FeatureLinks className={`${featureLinkClass} shrink-0`} />
        </nav>
      </div>
    </header>
  )
}
