import { toast } from "@workspace/ui/components/sonner"

export function toastWorkspaceSetupHint(): string {
  return "Enable the Convex integration in the Clerk Dashboard and confirm your Convex deployment has the Clerk JWT issuer set."
}

export function toastConvexError(title: string, error?: unknown): void {
  const description =
    error instanceof Error ? error.message : "Something went wrong."

  toast.error(title, { description })
}

export function toastConvexAuthMismatch(): void {
  toast.error("Sign-in didn't connect to Convex", {
    description: toastWorkspaceSetupHint(),
  })
}