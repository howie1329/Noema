import { useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import type { OpenTab } from "@/lib/shell-fixtures"

export function useWorkspaceHistory(
  focusedId: string | null,
  tabs: OpenTab[],
  onSelect: (id: string) => void,
) {
  const [history, setHistory] = useState<{ items: string[]; index: number }>({
    items: [],
    index: -1,
  })
  const { items, index } = history
  if (focusedId && items[index] !== focusedId) {
    const next = [...items.slice(0, index + 1), focusedId].slice(-100)
    setHistory({ items: next, index: next.length - 1 })
  }
  function target(step: number) {
    for (let i = index + step; i >= 0 && i < items.length; i += step) {
      if (items[i] !== focusedId && tabs.some((tab) => tab.itemId === items[i]))
        return i
    }
    return -1
  }
  return (
    <>
      {[-1, 1].map((step) => {
        const i = target(step)
        const Icon = step < 0 ? ChevronLeft : ChevronRight
        const label = step < 0 ? "Back" : "Forward"
        return (
          <Button
            key={step}
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground"
            aria-label={label}
            title={label}
            disabled={i < 0}
            onClick={() => {
              setHistory({ items, index: i })
              onSelect(items[i])
            }}
          >
            <Icon className="size-3.5" />
          </Button>
        )
      })}
    </>
  )
}
