import type { SlashCommandItem } from "@/components/shell/editor/slash-command-items"
import {
  shellMenuContentClassName,
  shellMenuItemClassName,
} from "@/components/shell/shell-dropdown-menu"
import { cn } from "@workspace/ui/lib/utils"

export type SlashCommandListProps = {
  items: SlashCommandItem[]
  selectedIndex: number
  onSelect: (item: SlashCommandItem) => void
  onHoverIndex: (index: number) => void
}

const slashMenuClassName = cn(
  shellMenuContentClassName,
  "isolate z-50 w-[min(17.5rem,calc(100vw-2rem))] max-h-80 font-sans",
)

export function SlashCommandList({
  items,
  selectedIndex,
  onSelect,
  onHoverIndex,
}: SlashCommandListProps) {
  if (items.length === 0) {
    return (
      <div
        className={slashMenuClassName}
        role="listbox"
        aria-label="Block types"
      >
        <p className="px-2 py-1.5 text-xs text-muted-foreground">
          No matching blocks
        </p>
      </div>
    )
  }

  return (
    <div className={slashMenuClassName} role="listbox" aria-label="Block types">
      <p className="px-2 pt-1 pb-0.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">
        Insert
      </p>
      <ul className="max-h-72 overflow-y-auto p-0">
        {items.map((item, index) => {
          const Icon = item.icon
          const selected = index === selectedIndex

          return (
            <li key={item.title}>
              <button
                type="button"
                role="option"
                aria-selected={selected}
                className={cn(
                  shellMenuItemClassName,
                  "flex w-full items-start text-left transition-colors",
                  selected
                    ? "bg-muted text-foreground"
                    : "hover:bg-muted/80",
                )}
                onMouseDown={(event) => {
                  event.preventDefault()
                  onSelect(item)
                }}
                onMouseEnter={() => onHoverIndex(index)}
              >
                <span
                  className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border border-border/50 bg-background/80 text-muted-foreground"
                  aria-hidden
                >
                  <Icon className="size-3.5" />
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-xs font-medium leading-tight text-foreground">
                    {item.title}
                  </span>
                  <span className="text-xs leading-snug text-muted-foreground">
                    {item.description}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}