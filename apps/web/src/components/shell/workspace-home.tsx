import { Component, useEffect, useState, type ReactNode } from "react"
import { usePaginatedQuery } from "convex/react"
import { api } from "@convex/_generated/api"
import type { Doc } from "@convex/_generated/dataModel"
import {
  ArrowLeft,
  Check,
  FileText,
  Folder,
  MessageSquare,
  PanelLeft,
} from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { ItemMenu, type PinActions } from "./sidebar-shortcuts"
import type { SearchHit } from "./workspace-header"
import { useWindowedRows } from "./use-windowed-rows"
import { formatEditedAgo } from "@/lib/note-meta"

type Props = {
  space: Doc<"workspaces">
  actions: PinActions
  open: (item: SearchHit) => void
  close: () => void
  newNote: () => void
  newChat: () => void
  toggleSidebar: () => void
}
type Sort = "modified" | "created" | "name"
const filters = ["All", "Notes", "Chats", "Folders", "Unfiled"] as const

class BrowseBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (this.state.failed)
      return (
        <div role="alert">
          Couldn’t load items.{" "}
          <Button
            variant="ghost"
            onClick={() => this.setState({ failed: false })}
          >
            Retry
          </Button>
        </div>
      )
    return this.props.children
  }
}

export function WorkspaceHome(props: Props) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b px-3">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Toggle sidebar"
          onClick={props.toggleSidebar}
        >
          <PanelLeft />
        </Button>
        <Button variant="ghost" size="sm" onClick={props.close}>
          <ArrowLeft />
          Back
        </Button>
      </div>
      <div data-row-scroll className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[808px] px-4 py-8 sm:px-6 sm:pt-14">
          <div className="mb-6 flex flex-wrap items-center gap-2">
            <h1 className="mr-auto min-w-0 basis-full truncate text-2xl font-semibold @min-[510px]/workspace:basis-auto">
              {props.space.name}
            </h1>
            <Button size="sm" variant="outline" onClick={props.newChat}>
              New chat
            </Button>
            <Button size="sm" onClick={props.newNote}>
              New note
            </Button>
          </div>
          <BrowseBoundary>
            <Browser {...props} />
          </BrowseBoundary>
        </div>
      </div>
    </div>
  )
}

function Browser({ space, actions, open }: Props) {
  const [now] = useState(() => Date.now())
  const [all, setAll] = useState(false)
  const [filter, setFilter] = useState<(typeof filters)[number]>("All")
  const [term, setTerm] = useState("")
  const [sort, setSort] = useState<Sort>("modified")
  const [search, setSearch] = useState("")
  useEffect(() => {
    const timer = setTimeout(() => setSearch(term.trim().toLowerCase()), 180)
    return () => clearTimeout(timer)
  }, [term])
  const options = { initialNumItems: 50 }
  const args = {
    workspaceId: space._id,
    sort,
    search,
    membersOnly: !all,
    unfiled: filter === "Unfiled",
  }
  const notes = usePaginatedQuery(
    api.workspaceItems.browse,
    filter === "Chats" || filter === "Folders"
      ? "skip"
      : { ...args, table: "notes" },
    options
  )
  const chats = usePaginatedQuery(
    api.workspaceItems.browse,
    filter === "Notes" || filter === "Folders"
      ? "skip"
      : { ...args, table: "chats" },
    options
  )
  const folders = usePaginatedQuery(
    api.workspaceItems.browse,
    filter === "All" || filter === "Folders"
      ? { ...args, table: "projects" }
      : "skip",
    options
  )
  const pages =
    filter === "Notes"
      ? [notes]
      : filter === "Chats"
        ? [chats]
        : filter === "Folders"
          ? [folders]
          : filter === "Unfiled"
            ? [notes, chats]
            : [notes, chats, folders]
  const more = pages.filter((p) => p.status === "CanLoadMore")
  // Read through sparse filtered pages until each ordered stream has a boundary.
  const sparse = more.filter((p) => !p.results.length)
  useEffect(() => {
    for (const feed of sparse) feed.loadMore(50)
  }, [sparse])
  const loading =
    search !== term.trim().toLowerCase() ||
    sparse.length > 0 ||
    pages.some(
      (p) => p.status === "LoadingFirstPage" || p.status === "LoadingMore"
    )
  type Row = (typeof notes.results)[number]
  const compare = (a: Row, b: Row) =>
    sort === "name"
      ? a.title < b.title
        ? -1
        : a.title > b.title
          ? 1
          : 0
      : sort === "created"
        ? b.created - a.created
        : b.updatedAt - a.updatedAt
  const ends = pages.flatMap((p) =>
    p.status === "Exhausted" ? [] : p.results.slice(-1)
  )
  const rows = pages
    .flatMap((p) => p.results)
    .filter((row) => ends.every((end) => compare(row, end) <= 0))
    .sort((a, b) => compare(a, b) || a._id.localeCompare(b._id))
  const windowed = useWindowedRows(rows.length)
  return (
    <>
      <div className="mb-4 flex gap-1 border-b pb-3">
        {["This workspace", "All items"].map((label, i) => (
          <Button
            variant={all === !!i ? "secondary" : "ghost"}
            size="sm"
            key={label}
            aria-pressed={all === !!i}
            onClick={() => setAll(!!i)}
          >
            {label}
          </Button>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap gap-1">
        {filters.map((f) => (
          <Button
            variant={filter === f ? "secondary" : "ghost"}
            size="sm"
            key={f}
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
          >
            {f}
          </Button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          type="search"
          aria-label="Search items"
          className="min-w-36 flex-1"
          value={term}
          placeholder="Search titles…"
          onChange={(e) => setTerm(e.target.value)}
        />
        <select
          aria-label="Sort items"
          className="rounded-md border bg-background px-2 text-sm"
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
        >
          <option value="modified">Recently modified</option>
          <option value="created">Recently created</option>
          <option value="name">Alphabetical</option>
        </select>
      </div>
      <div className="flow-root" {...windowed.props}>
        {windowed.indices.map((i, k) => {
          const row = rows[i]
          const Icon =
            row.kind === "note"
              ? FileText
              : row.kind === "folder"
                ? Folder
                : MessageSquare
          const title = row.title.trim() || "Untitled"
          return (
            <div
              key={row._id}
              style={{ marginTop: windowed.gaps[k] }}
              className="group flex h-12 items-center gap-1 border-b border-border/60 pr-2 text-sm hover:bg-muted/60"
            >
              <button
                data-index={i}
                className="flex h-full min-w-0 flex-1 items-center gap-2 px-2 text-left focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => open({ id: row._id, title, kind: row.kind })}
              >
                <Icon size={16} className="shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">{title}</span>
                {all && row.member && (
                  <Check size={14} aria-label="In this workspace" />
                )}
                {row.folder && (
                  <span className="max-w-[28%] truncate text-xs text-muted-foreground">
                    {row.folder}
                  </span>
                )}
                <span className="hidden w-24 text-right text-xs text-muted-foreground sm:block">
                  {formatEditedAgo(row.updatedAt, now)}
                </span>
              </button>
              <ItemMenu
                label={title}
                id={row._id}
                actions={
                  row.member ? actions : { ...actions, remove: undefined }
                }
              />
            </div>
          )
        })}
        {windowed.bottom > 0 && (
          <div aria-hidden style={{ height: windowed.bottom }} />
        )}
      </div>
      {loading ? (
        <p role="status" className="py-6 text-sm text-muted-foreground">
          Loading…
        </p>
      ) : (
        <>
          {!rows.length && (
            <div className="py-10 text-center text-sm text-muted-foreground">
              <p>
                {more.length
                  ? "No matches on these pages."
                  : search || filter !== "All"
                    ? "No matching items."
                    : all
                      ? "Your library is empty."
                      : "Open an item to add it to this workspace."}
              </p>
              {!all && (
                <Button
                  className="mt-3"
                  variant="outline"
                  onClick={() => {
                    setAll(true)
                    setFilter("All")
                    setTerm("")
                  }}
                >
                  Browse all items
                </Button>
              )}
            </div>
          )}
          {more.length > 0 && (
            <Button
              variant="ghost"
              className="my-4 w-full"
              onClick={() => more.forEach((p) => p.loadMore(50))}
            >
              Show more
            </Button>
          )}
        </>
      )}
    </>
  )
}
