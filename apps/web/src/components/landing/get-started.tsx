import { SignUpButton } from "@clerk/tanstack-react-start"
import { ArrowUpRight } from "lucide-react"

import { Button } from "@workspace/ui/components/button"

export function GetStarted({ compact = false }: { compact?: boolean }) {
  return (
    <SignUpButton mode="modal">
      <Button
        className={
          compact
            ? "h-10 rounded-lg px-4"
            : "h-12 gap-3 rounded-[10px] px-6 text-[15px]"
        }
      >
        Get started
        {!compact && <ArrowUpRight aria-hidden />}
      </Button>
    </SignUpButton>
  )
}
