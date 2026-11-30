import { useAuth } from "@clerk/tanstack-react-start"
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router"
import { useEffect } from "react"

import { Hero } from "@/components/landing/hero"

export const Route = createFileRoute("/_marketing/")({
  beforeLoad: async ({ context }) => {
    if (context.userId) {
      throw redirect({ to: "/home" })
    }
  },
  component: LandingPage,
})

function LandingPage() {
  const { isSignedIn, isLoaded } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      navigate({ to: "/home", replace: true })
    }
  }, [isLoaded, isSignedIn, navigate])

  return (
    <main className="flex flex-1 flex-col">
      <Hero />
    </main>
  )
}
