import { SignUpButton } from "@clerk/tanstack-react-start"
import { ArrowRight } from "lucide-react"

import { Button } from "@workspace/ui/components/button"

export function GetStarted({ compact = false }: { compact?: boolean }) {
  return (
    <SignUpButton mode="modal">
      <Button
        className={
          compact
            ? "h-9 rounded-lg px-3 text-[13px]"
            : "h-[42px] gap-2 rounded-lg px-5 text-sm"
        }
      >
        Get started
        {!compact && <ArrowRight aria-hidden />}
      </Button>
    </SignUpButton>
  )
}
