import { SignUpButton } from "@clerk/tanstack-react-start"
import { ArrowUpRight } from "lucide-react"

import { Button } from "@workspace/ui/components/button"

export function GetStarted({ compact = false }: { compact?: boolean }) {
  return (
    <SignUpButton mode="modal">
      <Button
        className={
          compact
            ? "h-9 rounded-lg px-3"
            : "h-10 gap-2 rounded-lg px-5 text-sm"
        }
      >
        Get started
        {!compact && <ArrowUpRight aria-hidden />}
      </Button>
    </SignUpButton>
  )
}
