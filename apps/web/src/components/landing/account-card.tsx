import { Link } from "@tanstack/react-router"
import {
  Show,
  SignInButton,
  SignUpButton,
} from "@clerk/tanstack-react-start"

import { Button } from "@workspace/ui/components/button"

export function AccountCard() {
  return (
    <div className="w-full rounded-xl border border-border/80 bg-card px-5 py-5 shadow-sm">
      <div className="flex flex-col gap-3">
        <Show when="signed-out">
          <p className="text-center text-sm font-medium text-foreground">
            Create an account or sign in to open your workspace.
          </p>
          <SignUpButton mode="modal">
            <Button className="h-9 w-full rounded-md! text-xs">
              Create account
            </Button>
          </SignUpButton>
          <SignInButton mode="modal">
            <Button
              variant="outline"
              className="h-9 w-full rounded-md! text-xs"
            >
              Sign in
            </Button>
          </SignInButton>
          <p className="text-center text-[10px] text-muted-foreground">
            Free, with limits.
          </p>
        </Show>
        <Show when="signed-in">
          <p className="text-center text-sm text-muted-foreground">
            You&apos;re signed in.
          </p>
          <Link
            to="/home"
            className="inline-flex h-9 w-full items-center justify-center rounded-md bg-primary px-4 text-xs font-medium text-primary-foreground"
          >
            Open workspace
          </Link>
        </Show>
      </div>
    </div>
  )
}