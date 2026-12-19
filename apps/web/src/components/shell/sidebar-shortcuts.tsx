import {
  FileText,
  Folder,
  MessageSquare,
  MoreHorizontal,
  Pin,
  PinOff,
} from "lucide-react"
import type { ReactNode } from "react"
import type { SearchHit } from "./workspace-header"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  ShellDropdownMenuContent,
  ShellDropdownMenuItem,
} from "./shell-dropdown-menu"

export type PinActions = {
  remove?: (id: SearchHit["id"]) => void
  pins: SearchHit[]
  toggle: (id: SearchHit["id"]) => void
}

export function ItemMenu({
  id,
  label,
  actions,
  children,
}: {
  id: SearchHit["id"]
  label: string
  actions: PinActions
  children?: ReactNode
}) {
  const pinned = actions.pins.some((pin) => pin.id === id)
  const Icon = pinned ? PinOff : Pin
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className="ml-auto flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100 data-popup-open:opacity-100"
            aria-label={`Actions for ${label}`}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
          />
        }
      >
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <ShellDropdownMenuContent align="end" sideOffset={4}>
        <ShellDropdownMenuItem onClick={() => actions.toggle(id)}>
          <Icon />
          {pinned ? "Unpin" : "Pin"}
        </ShellDropdownMenuItem>
        {children}
        {actions.remove && (
          <ShellDropdownMenuItem onClick={() => actions.remove?.(id)}>
            Remove from workspace
          </ShellDropdownMenuItem>
        )}
      </ShellDropdownMenuContent>
    </DropdownMenu>
  )
}

export function ShortcutRows({
  items,
  activeId,
  onSelect,
  actions,
}: {
  items: SearchHit[]
  activeId: string | null
  onSelect: (item: SearchHit) => void
  actions: PinActions
}) {
  return (
    <div className="flex flex-col gap-0.5">
      {items.map((item) => {
        const Icon = { folder: Folder, note: FileText, chat: MessageSquare }[
          item.kind
        ]
        return (
          <div
            key={item.id}
            data-active={item.id === activeId || undefined}
            className="group flex nav-row items-center rounded-md pr-1 hover:bg-sidebar-accent/50 data-active:bg-sidebar-accent"
          >
            <button
              type="button"
              onClick={() => onSelect(item)}
              aria-current={item.id === activeId || undefined}
              title={
                item.folder ? item.folder + " / " + item.title : item.title
              }
              className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left focus-visible:ring-2 focus-visible:ring-sidebar-ring"
            >
              <Icon className="size-4 shrink-0 text-muted-foreground" />
              <span className="truncate">{item.title}</span>
            </button>
            <ItemMenu actions={actions} id={item.id} label={item.title} />
          </div>
        )
      })}
    </div>
  )
}
