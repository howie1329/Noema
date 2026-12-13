import { useEffect, useRef, useState } from "react"
import { useConvex } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { api } from "@convex/_generated/api"
import {
  FilePlus,
  FileText,
  Folder,
  FolderPlus,
  MessageSquare,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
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
import { Empty } from "@workspace/ui/components/empty"
import { Kbd } from "@workspace/ui/components/kbd"
import { Skeleton } from "@workspace/ui/components/skeleton"

export type SearchHit = FunctionReturnType<typeof api.search.workspace>[number]
const icons = { note: FileText, folder: Folder, chat: MessageSquare }

type Props = {
  sidebarOpen: boolean
  onToggleSidebar: () => void
  account: string | null
  activeId: string | null
  onSelect: (hit: SearchHit) => void
  onNewNote: () => void
  onNewChat: () => void
  onNewFolder: () => void
}

function readRecent(key: string): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(key) ?? "[]")
    if (Array.isArray(ids))
      return ids.filter((id) => typeof id === "string").slice(0, 5)
  } catch {
    // Storage can be unavailable in private browsing.
  }
  return []
}

function highlight(value: string, term: string) {
  const words = term.match(/[\p{L}\p{N}]+/gu)
  if (!words) return value
  return value
    .split(new RegExp("(" + words.join("|") + ")", "giu"))
    .map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))
}

export function WorkspaceHeader({
  sidebarOpen,
  onToggleSidebar,
  account,
  activeId,
  ...actions
}: Props) {
  const [open, setOpen] = useState(false)
  const [mac, setMac] = useState(false)
  const key = account ? "noema:recent:" + account : null
  const Toggle = sidebarOpen ? PanelLeftClose : PanelLeftOpen
  const input = useRef<HTMLInputElement>(null)
  const navigating = useRef(false)

  useEffect(() => {
    if (!key || !activeId) return
    const ids = [
      activeId,
      ...readRecent(key).filter((id) => id !== activeId),
    ].slice(0, 5)
    try {
      localStorage.setItem(key, JSON.stringify(ids))
    } catch {
      /* Optional history. */
    }
  }, [activeId, key])

  function show() {
    navigating.current = false
    setOpen(true)
  }

  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform))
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
      else if (!event.repeat) show()
    }
    window.addEventListener("keydown", shortcut, true)
    return () => window.removeEventListener("keydown", shortcut, true)
  }, [account, open])

  return (
    <header className="grid h-10 shrink-0 grid-cols-[2rem_minmax(0,1fr)_2rem] items-center gap-2 border-b border-border/60 px-2">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
        aria-expanded={sidebarOpen}
        onClick={onToggleSidebar}
      >
        <Toggle />
      </Button>
      <Button
        variant="outline"
        size="sm"
        className="h-7 w-full max-w-[440px] justify-self-center rounded-md px-2 font-normal text-muted-foreground"
        aria-haspopup="dialog"
        aria-keyshortcuts="Meta+K Control+K"
        disabled={!account}
        onClick={show}
      >
        <Search />
        <span className="min-w-0 flex-1 truncate text-left">
          Search Noema...
        </span>
        <Kbd className="hidden sm:inline-flex">{mac ? "⌘ K" : "Ctrl K"}</Kbd>
      </Button>
      <Dialog open={open && !!account} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          initialFocus={input}
          finalFocus={() => !navigating.current}
          className="top-[12dvh] translate-y-0 gap-0 overflow-hidden rounded-xl p-0 sm:max-w-[600px]"
        >
          <DialogTitle className="sr-only">Search Noema</DialogTitle>
          <DialogDescription className="sr-only">
            Use the arrow keys to choose a result and Enter to open it.
          </DialogDescription>
          {open && key && (
            <WorkspaceSearch
              {...actions}
              input={input}
              storageKey={key}
              close={() => {
                navigating.current = true
                setOpen(false)
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </header>
  )
}

function WorkspaceSearch({
  input,
  storageKey,
  close,
  onSelect,
  onNewNote,
  onNewChat,
  onNewFolder,
}: Pick<Props, "onSelect" | "onNewNote" | "onNewChat" | "onNewFolder"> & {
  input: React.RefObject<HTMLInputElement | null>
  storageKey: string
  close: () => void
}) {
  const client = useConvex()
  const [value, setValue] = useState("")
  const [retry, setRetry] = useState(0)
  const [results, setResults] = useState<SearchHit[] | "error" | null>(null)
  const term = value.trim()

  useEffect(() => {
    let cancelled = false
    setResults(null)
    const timer = window.setTimeout(
      async () => {
        try {
          const hits = await client.query(
            api.search.workspace,
            term
              ? { text: term }
              : { text: "", recent: readRecent(storageKey) },
          )
          if (cancelled) return
          setResults(hits)
          if (!term) {
            try {
              localStorage.setItem(
                storageKey,
                JSON.stringify(hits.map((hit) => hit.id)),
              )
            } catch {
              /* Optional history. */
            }
          }
        } catch {
          if (!cancelled) setResults("error")
        }
      },
      term ? 150 : 0,
    )
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [client, term, retry, storageKey])

  function run(action: () => void) {
    close()
    action()
  }

  return (
    <Command label="Search Noema" shouldFilter={false} className="rounded-xl">
      <CommandInput
        ref={input}
        value={value}
        onValueChange={setValue}
        maxLength={160}
        placeholder="Search notes, chats, and folders..."
      />
      <CommandList className="max-h-[min(60dvh,420px)]">
        {results === null ? (
          <div role="status" aria-label="Searching" className="p-3">
            <Skeleton className="h-5 w-2/3" />
          </div>
        ) : results === "error" ? (
          <CommandGroup>
            <CommandItem onSelect={() => setRetry((n) => n + 1)}>
              Search failed. Try again
            </CommandItem>
          </CommandGroup>
        ) : results.length ? (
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
                    <span className="max-w-1/3 truncate text-xs text-muted-foreground">
                      {hit.folder}
                    </span>
                  )}
                </CommandItem>
              )
            })}
          </CommandGroup>
        ) : term ? (
          <Empty role="status">No matching notes, chats, or folders</Empty>
        ) : null}
        {!term && results !== null && (
          <CommandGroup heading="Actions">
            <CommandItem onSelect={() => run(onNewNote)}>
              <FilePlus />
              New note
            </CommandItem>
            <CommandItem onSelect={() => run(onNewChat)}>
              <MessageSquarePlus />
              New chat
            </CommandItem>
            <CommandItem onSelect={() => run(onNewFolder)}>
              <FolderPlus />
              New folder
            </CommandItem>
          </CommandGroup>
        )}
      </CommandList>
    </Command>
  )
}
