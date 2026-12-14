import { useEffect, useRef } from "react"
import type { SlashCommandItem } from "@/components/shell/editor/slash-command-items"
import {
  shellMenuContentClassName,
  shellMenuItemClassName,
} from "@/components/shell/shell-dropdown-menu"
import { cn } from "@workspace/ui/lib/utils"

const shortcuts: Record<string, string> = {
  "Heading 1": "#",
  "Heading 2": "##",
  "Heading 3": "###",
  "Bullet list": "-",
  "Numbered list": "1.",
  Quote: ">",
  "Code block": "```",
  Divider: "---",
}
export type SlashCommandListProps = {
  items: SlashCommandItem[]
  selectedIndex: number
  onSelect: (item: SlashCommandItem) => void
  onHoverIndex: (index: number) => void
}

const slashMenuClassName = cn(
  shellMenuContentClassName,
  "isolate z-50 w-[min(17.5rem,calc(100vw-2rem))]  font-sans",
)

export function SlashCommandList({
  items,
  selectedIndex,
  onSelect,
  onHoverIndex,
}: SlashCommandListProps) {
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => {
    list.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" })
  }, [selectedIndex, items])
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
      <ul ref={list} className="max-h-[min(23rem,45dvh)] overflow-y-auto p-0">
        {items.map((item, index) => {
          const Icon = item.icon
          const selected = index === selectedIndex

          return (
            <li key={item.title}>
              {(index === 0 || item.title === "Ask Noema") && (
                <p className="px-2 py-1 text-xs text-muted-foreground">
                  {item.title === "Ask Noema" ? "AI" : "Basic blocks"}
                </p>
              )}
              <button
                type="button"
                role="option"
                aria-selected={selected}
                className={cn(
                  shellMenuItemClassName,
                  "flex h-[30px] w-full items-center text-left text-[13px] pointer-coarse:h-11",
                  selected ? "bg-muted text-foreground" : "hover:bg-muted/80",
                )}
                onMouseDown={(event) => {
                  event.preventDefault()
                  onSelect(item)
                }}
                onMouseEnter={() => onHoverIndex(index)}
              >
                <Icon
                  aria-hidden
                  className={cn(
                    "size-3.5",
                    item.title === "Ask Noema"
                      ? "text-ai-accent"
                      : "text-muted-foreground",
                  )}
                />
                {item.title}
                <span className="ml-auto font-mono text-xs text-muted-foreground">
                  {shortcuts[item.title]}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
