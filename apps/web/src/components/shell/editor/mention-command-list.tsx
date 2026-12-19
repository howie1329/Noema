import { useEffect, useRef } from "react"
import {
  FileText,
  Folder,
  MessageSquare,
  Plus,
  Sparkles,
} from "lucide-react"

import {
  shellMenuContentClassName,
  shellMenuItemClassName,
} from "@/components/shell/shell-dropdown-menu"
import type { MentionMenuItem } from "@/components/shell/editor/mention-items"
import { cn } from "@workspace/ui/lib/utils"

const menuClassName = cn(
  shellMenuContentClassName,
  "isolate z-50 w-[min(20rem,calc(100vw-2rem))] font-sans",
)

function iconFor(item: MentionMenuItem) {
  if (item.type === "ask") return Sparkles
  if (item.type === "create") return Plus
  if (item.kind === "chat") return MessageSquare
  if (item.kind === "folder") return Folder
  return FileText
}

export function MentionCommandList({
  items,
  selectedIndex,
  onSelect,
  onHoverIndex,
}: {
  items: MentionMenuItem[]
  selectedIndex: number
  onSelect: (item: MentionMenuItem) => void
  onHoverIndex: (index: number) => void
}) {
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => {
    list.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" })
  }, [selectedIndex, items])
  if (items.length === 0) {
    return (
      <div className={menuClassName} role="listbox" aria-label="Link an item">
        <p className="px-2 py-1.5 text-xs text-muted-foreground">No matches</p>
      </div>
    )
  }
  return (
    <div className={menuClassName} role="listbox" aria-label="Link an item">
      <ul ref={list} className="max-h-[min(23rem,45dvh)] overflow-y-auto p-0">
        {items.map((item, index) => {
          const Icon = iconFor(item)
          const selected = index === selectedIndex
          const kindLabel =
            item.type === "item"
              ? item.kind === "chat"
                ? "Chat"
                : item.kind === "folder"
                  ? "Folder"
                  : "Note"
              : null
          const detail =
            item.type === "item"
              ? kindLabel && item.folder
                ? `${kindLabel} · ${item.folder}`
                : kindLabel
              : item.type === "create"
                ? "New note"
                : null
          return (
            <li key={item.type === "item" ? `${item.kind}:${item.id}` : item.type}>
              <button
                type="button"
                role="option"
                aria-selected={selected}
                className={cn(
                  shellMenuItemClassName,
                  "flex h-8 w-full items-center gap-2 text-left text-[13px] pointer-coarse:h-11",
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
                    "size-3.5 shrink-0",
                    item.type === "ask" ? "text-ai-accent" : "text-muted-foreground",
                  )}
                />
                <span className="min-w-0 flex-1 truncate">
                  {item.type === "create" ? `Create “${item.title}”` : item.title}
                </span>
                {detail ? (
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {detail}
                  </span>
                ) : null}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
