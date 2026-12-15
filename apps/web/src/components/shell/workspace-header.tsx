import { useEffect, useRef, useState } from "react"
import { useQuery } from "convex/react"
import { useHybridSearch } from "../../hooks/use-hybrid-search"
import { createSearchCache, type SearchHit } from "../../lib/hybrid-search"
import { api } from "@convex/_generated/api"
import {
  FilePlus,
  FileText,
  Folder,
  FolderPlus,
  MessageSquare,
  MessageSquarePlus,
  Search,
  ArrowDown,
  ArrowUp,
  CornerDownLeft,
  History,
  ListFilter,
  Moon,
  PanelLeft,
  PanelRight,
  Pin,
  Sparkles,
  X,
} from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@workspace/ui/components/command"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@workspace/ui/components/dialog"

import { Kbd } from "@workspace/ui/components/kbd"
import { Skeleton } from "@workspace/ui/components/skeleton"

export type { SearchHit }
const icons = { note: FileText, folder: Folder, chat: MessageSquare }

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  account: string | null
  recent: SearchHit[]
  onSelect: (hit: SearchHit) => void
  onNewNote: () => void
  onNewChat: () => void
  onNewFolder: () => void
  onCreateNamedNote: (title: string) => Promise<void>
  onAskQuery: (query: string) => void
  onToggleSidebar: () => void
  onTogglePanel?: () => void
  onToggleTheme: () => void
  noteActions?: {
    open: (mode: "chat" | "properties" | "history") => void
    pinned: boolean
    togglePin?: () => void
  }
}

function highlight(value: string, term: string) {
  const words = term.match(/[\p{L}\p{N}]+/gu)
  if (!words) return value
  return value
    .split(new RegExp("(" + words.join("|") + ")", "giu"))
    .map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))
}

export function SearchTrigger({
  iconOnly = false,
  disabled,
  onClick,
}: {
  iconOnly?: boolean
  disabled: boolean
  onClick: () => void
}) {
  const [mac, setMac] = useState(false)
  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform))
  }, [])
  return (
    <Button
      variant={iconOnly ? "ghost" : "secondary"}
      size={iconOnly ? "icon-sm" : "sm"}
      className={
        iconOnly
          ? "shrink-0 text-muted-foreground"
          : "h-[30px] w-full rounded-md bg-sidebar-accent px-2 font-normal text-muted-foreground"
      }
      title={mac ? "Search (⌘K)" : "Search (Ctrl K)"}
      aria-label="Search Noema"
      aria-haspopup="dialog"
      aria-keyshortcuts="Meta+K Control+K"
      disabled={disabled}
      onClick={onClick}
    >
      <Search />
      {!iconOnly && (
        <>
          <span className="min-w-0 flex-1 truncate text-left">Search</span>
          <Kbd className="hidden sm:inline-flex">{mac ? "⌘ K" : "Ctrl K"}</Kbd>
        </>
      )}
    </Button>
  )
}

export function WorkspaceSearchDialog({
  open,
  onOpenChange,
  account,
  recent,
  ...actions
}: Props) {
  const input = useRef<HTMLInputElement>(null)
  const navigating = useRef(false)
  const revision = useQuery(api.search.revision, account ? {} : "skip")
  const cache = useRef(createSearchCache())
  useEffect(() => {
    const current = cache.current
    return () => current.clear()
  }, [account, revision])
  useEffect(() => {
    if (!open) cache.current.cancelPending()
  }, [open])

  useEffect(() => {
    if (open) navigating.current = false
    function shortcut(event: KeyboardEvent) {
      if (
        !account ||
        event.isComposing ||
        event.altKey ||
        event.shiftKey ||
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== "k"
      )
        return
      if (
        !open &&
        document.querySelector(
          '[role="dialog"]:not([data-closed]), [role="alertdialog"], dialog[open]',
        )
      )
        return
      event.preventDefault()
      event.stopPropagation()
      if (open) input.current?.focus()
      else if (!event.repeat) onOpenChange(true)
    }
    window.addEventListener("keydown", shortcut, true)
    return () => window.removeEventListener("keydown", shortcut, true)
  }, [account, open, onOpenChange])

  return (
    <Dialog open={open && !!account} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        initialFocus={input}
        finalFocus={() => !navigating.current}
        className="workspace-palette top-[min(20dvh,160px)] flex translate-y-0 flex-col gap-0 overflow-hidden rounded-xl p-0 sm:max-w-[560px]"
      >
        <DialogTitle className="sr-only">Search Noema</DialogTitle>
        <DialogDescription className="sr-only">
          Use arrow keys to navigate, Enter to select, and Escape to close. Type
          &gt; for commands.
        </DialogDescription>
        {open && account && (
          <WorkspaceSearch
            key={account}
            cache={cache}
            revision={revision}
            {...actions}
            input={input}
            recent={recent}
            dismiss={() => onOpenChange(false)}
            close={() => {
              navigating.current = true
              onOpenChange(false)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

const filters = { all: "All", note: "Notes", chat: "Chats", folder: "Folders" }
type Filter = keyof typeof filters
type Action = {
  label: string
  icon: typeof Search
  run: () => void
  shortcut?: string
  keywords?: string
}

function WorkspaceSearch({
  cache,
  revision,
  input,
  recent,
  close,
  dismiss,
  onSelect,
  onNewNote,
  onNewChat,
  onNewFolder,
  onCreateNamedNote,
  onAskQuery,
  onToggleSidebar,
  onTogglePanel,
  onToggleTheme,
  noteActions,
}: Omit<Props, "account" | "open" | "onOpenChange"> & {
  cache: React.RefObject<ReturnType<typeof createSearchCache>>
  revision: number | undefined
  input: React.RefObject<HTMLInputElement | null>
  close: () => void
  dismiss: () => void
}) {
  const [value, setValue] = useState("")
  const [filter, setFilter] = useState<Filter>("all")
  const [selected, setSelected] = useState("")
  const [creating, setCreating] = useState(false)
  const manual = useRef(false)
  const query = value.trim()
  const commandsOnly = query.startsWith(">")
  const term = commandsOnly ? "" : query
  const words = (commandsOnly ? query.slice(1) : term)
    .trim()
    .toLowerCase()
    .split(/\s+/)
  const search = useHybridSearch(term, revision, cache, selected)
  const results = commandsOnly
    ? []
    : term
      ? search.results.filter((hit) => filter === "all" || hit.kind === filter)
      : recent
  const actions: Action[] = [
    {
      label: "New note",
      icon: FilePlus,
      run: onNewNote,
      keywords: "create document",
    },
    {
      label: "New chat",
      icon: MessageSquarePlus,
      run: onNewChat,
      keywords: "create conversation",
    },
    {
      label: "New folder",
      icon: FolderPlus,
      run: onNewFolder,
      keywords: "create project",
    },
  ]
  if (query) {
    if (noteActions) {
      actions.push(
        {
          label: "Ask Noema",
          icon: Sparkles,
          run: () => noteActions.open("chat"),
          keywords: "ai assistant",
        },
        {
          label: "Note details",
          icon: ListFilter,
          run: () => noteActions.open("properties"),
          keywords: "properties tags",
        },
        {
          label: "Version history",
          icon: History,
          run: () => noteActions.open("history"),
          keywords: "snapshots",
        },
      )
      if (noteActions.togglePin)
        actions.push({
          label: noteActions.pinned ? "Unpin current note" : "Pin current note",
          icon: Pin,
          run: noteActions.togglePin,
        })
    }
    const mac = /Mac|iPhone|iPad/.test(navigator.platform)
    actions.push({
      label: "Toggle sidebar",
      icon: PanelLeft,
      run: onToggleSidebar,
      shortcut: mac ? "⌘ \\" : undefined,
    })
    if (onTogglePanel)
      actions.push({
        label: "Toggle right panel",
        icon: PanelRight,
        run: onTogglePanel,
        shortcut: mac ? "⌘ ." : undefined,
        keywords: "inspector",
      })
    actions.push({
      label: "Toggle theme",
      icon: Moon,
      run: onToggleTheme,
      keywords: "light dark mode",
    })
  }
  const matches =
    filter === "all"
      ? actions.filter((action) => {
          const text = [action.label, action.keywords].join(" ").toLowerCase()
          return words.every((word) => text.includes(word))
        })
      : []
  const empty =
    !!term &&
    !search.pending &&
    !search.error &&
    !results.length &&
    !matches.length
  const fallback = empty && filter === "all"
  const actionId = (action: Action) => "action:" + action.label
  const firstAction = matches[0] ? actionId(matches[0]) : ""
  const ids = [
    ...results.map((hit) => String(hit.id)),
    ...matches.map(actionId),
  ]
  if (search.error) ids.push("retry")
  if (fallback) ids.push("create", "ask")
  const active = ids.includes(selected)
    ? selected
    : (query && firstAction) || ids[0] || ""
  function reset(next: string) {
    manual.current = false
    setSelected("")
    setValue(next)
    if (!next.trim() || next.trim().startsWith(">")) setFilter("all")
  }
  function handleButtonKey(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Enter") event.stopPropagation()
  }
  function changeFilter(next: Filter) {
    setFilter(next)
    manual.current = false
    setSelected("")
    input.current?.focus()
  }
  function run(action: () => void) {
    if (creating) return
    close()
    action()
  }
  async function createNamed() {
    if (creating) return
    setCreating(true)
    try {
      await onCreateNamedNote(term)
      if (input.current) close()
    } catch {
      setCreating(false)
      input.current?.focus()
    }
  }
  const actionList = matches.length > 0 && (
    <CommandGroup heading="Actions">
      {matches.map((action) => (
        <CommandItem
          key={action.label}
          value={actionId(action)}
          onSelect={() => run(action.run)}
        >
          <action.icon
            className={action.icon === Sparkles ? "text-ai-accent!" : undefined}
          />
          <span className="min-w-0 flex-1 truncate">{action.label}</span>
          {action.shortcut && <Kbd>{action.shortcut}</Kbd>}
          <CornerDownLeft className="return-key" />
        </CommandItem>
      ))}
    </CommandGroup>
  )
  return (
    <Command
      value={active}
      onKeyDownCapture={(event) => {
        if (event.nativeEvent.isComposing) return
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key))
          manual.current = true
      }}
      onPointerMoveCapture={() => {
        manual.current = true
      }}
      onValueChange={(id) => {
        if (manual.current) setSelected(id)
      }}
      label="Search Noema"
      shouldFilter={false}
      className="h-auto rounded-none bg-transparent p-0"
    >
      <div className="flex h-[52px] shrink-0 items-center gap-2 border-b px-4">
        <CommandInput
          ref={input}
          value={value}
          onValueChange={reset}
          readOnly={creating}
          maxLength={160}
          placeholder="Search or run a command…"
        />
        <button
          type="button"
          className="grid size-7 shrink-0 place-items-center rounded-md hover:bg-muted"
          onKeyDown={handleButtonKey}
          aria-label={value ? "Clear search" : "Close search"}
          disabled={creating}
          onClick={() => {
            if (!value) return dismiss()
            reset("")
            input.current?.focus()
          }}
        >
          {value ? <X className="size-4" /> : <Kbd>esc</Kbd>}
        </button>
      </div>
      {term && (
        <div
          role="group"
          aria-label="Filter results"
          className="flex h-10 shrink-0 items-stretch gap-4 border-b px-4"
        >
          {(Object.keys(filters) as Filter[]).map((key) => (
            <button
              type="button"
              key={key}
              onKeyDown={handleButtonKey}
              disabled={creating}
              aria-pressed={filter === key}
              onClick={() => changeFilter(key)}
              className="border-b-2 border-transparent text-[13px] font-medium text-muted-foreground hover:text-foreground aria-pressed:border-foreground aria-pressed:text-foreground"
            >
              {filters[key]}
            </button>
          ))}
        </div>
      )}
      <span role="status" className="sr-only">
        {term && !search.pending && !search.error
          ? results.length + " results"
          : ""}
      </span>
      <CommandList className="min-h-0 max-h-none py-1">
        {query && actionList}
        {search.isLoading ? (
          <div role="status" aria-label="Searching" className="px-4 py-3">
            <Skeleton className="h-4 w-2/3" />
          </div>
        ) : search.error ? (
          <CommandGroup>
            <CommandItem onSelect={search.retry} value="retry">
              Search failed. Try again
            </CommandItem>
          </CommandGroup>
        ) : results.length > 0 ? (
          <CommandGroup heading={term ? "Results" : "Recent"}>
            {results.map((hit) => {
              const Icon = icons[hit.kind]
              return (
                <CommandItem
                  key={hit.id}
                  value={hit.id}
                  onSelect={() => run(() => onSelect(hit))}
                >
                  <Icon aria-label={hit.kind} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate">
                      {highlight(hit.title, term)}
                    </span>
                    {hit.excerpt && (
                      <span className="truncate text-xs font-normal text-muted-foreground">
                        {highlight(hit.excerpt, term)}
                      </span>
                    )}
                  </span>
                  {hit.folder && (
                    <span className="max-w-1/3 truncate text-xs font-normal text-muted-foreground">
                      {hit.folder}
                    </span>
                  )}
                  <CornerDownLeft className="return-key" />
                </CommandItem>
              )
            })}
          </CommandGroup>
        ) : null}
        {!query && actionList}
        {(empty || (commandsOnly && !matches.length)) && (
          <div role="status" className="px-4 py-5 text-center text-[13px]">
            {commandsOnly
              ? "No matching commands"
              : filter === "all"
                ? "No results found"
                : "No matching " + filters[filter].toLowerCase()}
            <div className="mt-1 text-xs text-muted-foreground">
              {commandsOnly
                ? "Try > followed by a command name."
                : filter === "all"
                  ? "Try another name or search term."
                  : "Choose All to see other results."}
            </div>
          </div>
        )}
        {fallback && (
          <CommandGroup>
            <CommandItem
              value="create"
              disabled={creating}
              onSelect={() => void createNamed()}
            >
              <FilePlus />
              <span className="min-w-0 flex-1 truncate">
                {creating ? "Creating note…" : "Create note “" + term + "”"}
              </span>
              <CornerDownLeft className="return-key" />
            </CommandItem>
            <CommandItem
              value="ask"
              disabled={creating}
              onSelect={() => run(() => onAskQuery(term))}
            >
              <Sparkles className="text-ai-accent!" />
              <span className="min-w-0 flex-1 truncate">
                Ask Noema about “{term}”
              </span>
              <CornerDownLeft className="return-key" />
            </CommandItem>
          </CommandGroup>
        )}
      </CommandList>
      <footer className="flex h-9 shrink-0 items-center gap-3 border-t px-4 text-xs text-muted-foreground">
        <span className="mr-auto">
          {commandsOnly ? (
            "Commands"
          ) : term ? (
            search.pending ? (
              "Searching…"
            ) : search.error ? (
              "Search failed"
            ) : (
              results.length + " result" + (results.length === 1 ? "" : "s")
            )
          ) : (
            <button
              type="button"
              onKeyDown={handleButtonKey}
              onClick={() => {
                reset(">")
                input.current?.focus()
              }}
            >
              <Kbd>&gt;</Kbd> Commands
            </button>
          )}
        </span>
        <span className="hidden items-center gap-1 sm:flex">
          <ArrowUp />
          <ArrowDown /> Navigate
        </span>
        <span className="hidden items-center gap-1 sm:flex">
          <CornerDownLeft />{" "}
          {active.startsWith("action:")
            ? "Run"
            : active === "create"
              ? "Create"
              : active === "retry"
                ? "Retry"
                : "Open"}
        </span>
        <button type="button" onKeyDown={handleButtonKey} onClick={dismiss}>
          <Kbd>esc</Kbd> Close
        </button>
      </footer>
    </Command>
  )
}
