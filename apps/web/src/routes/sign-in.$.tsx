import { SignIn } from "@clerk/tanstack-react-start"
import { createFileRoute } from "@tanstack/react-router"

function safeRedirectPath(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return undefined
  }
  return value
}

export const Route = createFileRoute("/sign-in/$")({
  validateSearch: (search: Record<string, unknown>) => ({
    redirect_url: safeRedirectPath(search.redirect_url),
  }),
  component: Page,
})

function Page() {
  const { redirect_url } = Route.useSearch()
  return (
    <div className="flex min-h-screen items-center justify-center">
      <SignIn
        forceRedirectUrl={redirect_url ?? "/home"}
        signUpUrl="/sign-up"
      />
    </div>
  )
}
