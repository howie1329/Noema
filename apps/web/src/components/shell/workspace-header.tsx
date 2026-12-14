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
        className="top-[12dvh] translate-y-0 gap-0 overflow-hidden rounded-xl p-0 sm:max-w-[600px]"
      >
        <DialogTitle className="sr-only">Search Noema</DialogTitle>
        <DialogDescription className="sr-only">
          Use the arrow keys to choose a result and Enter to open it.
        </DialogDescription>
        {open && account && (
          <WorkspaceSearch
            key={account}
            cache={cache}
            revision={revision}
            {...actions}
            input={input}
            recent={recent}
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

function WorkspaceSearch({
  cache,
  revision,
  input,
  recent,
  close,
  onSelect,
  onNewNote,
  onNewChat,
  onNewFolder,
}: Pick<Props, "onSelect" | "onNewNote" | "onNewChat" | "onNewFolder"> & {
  cache: React.RefObject<ReturnType<typeof createSearchCache>>
  revision: number | undefined
  input: React.RefObject<HTMLInputElement | null>
  recent: SearchHit[]
  close: () => void
}) {
  const [value, setValue] = useState("")
  const [selected, setSelected] = useState("")
  const manual = useRef(false)
  const term = value.trim()
  const search = useHybridSearch(term, revision, cache, selected)
  const results = term ? search.results : recent
  const active = search.error
    ? "retry"
    : results.some((hit) => hit.id === selected)
      ? selected
      : (results[0]?.id ?? "")

  function run(action: () => void) {
    close()
    action()
  }

  return (
    <Command
      value={term ? active : undefined}
      onKeyDownCapture={(event) => {
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key))
          manual.current = true
      }}
      onPointerMoveCapture={() => {
        manual.current = true
      }}
      onValueChange={(id) => {
        if (term && manual.current) setSelected(id)
      }}
      label="Search Noema"
      shouldFilter={false}
      className="rounded-xl"
    >
      <CommandInput
        ref={input}
        value={value}
        onValueChange={(text) => {
          manual.current = false
          setSelected("")
          setValue(text)
        }}
        maxLength={160}
        placeholder="Search notes, chats, and folders..."
      />
      <span role="status" className="sr-only">
        {term && !search.pending && !search.error
          ? results.length + " results"
          : ""}
      </span>
      <CommandList className="max-h-[min(60dvh,420px)]">
        {search.isLoading ? (
          <div role="status" aria-label="Searching" className="p-3">
            <Skeleton className="h-5 w-2/3" />
          </div>
        ) : search.error ? (
          <CommandGroup>
            <CommandItem onSelect={search.retry} value="retry">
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
        {!term && (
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
