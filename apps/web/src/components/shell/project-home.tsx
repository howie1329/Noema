import { MemoryContext } from "./memory"
import { api } from "@convex/_generated/api"
import type { Doc, Id } from "@convex/_generated/dataModel"
import { useMutation, usePaginatedQuery } from "convex/react"
import {
  Archive,
  ChevronDown,
  Brain,
  ChevronRight,
  Ellipsis,
  FileText,
  FolderOpen,
  FolderPlus,
  MessageSquare,
  Pencil,
  Plus,
  Sparkles,
} from "lucide-react"
import { useContext, useCallback, useEffect, useRef, useState } from "react"

import { Button } from "@workspace/ui/components/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@workspace/ui/components/dialog"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  ShellDropdownMenuContent,
  ShellDropdownMenuItem,
} from "./shell-dropdown-menu"
import type { SearchHit } from "./workspace-header"
import { formatEditedAgo } from "@/lib/note-meta"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { Textarea } from "@workspace/ui/components/textarea"
import { toastConvexError } from "@/lib/toast-convex-error"
import { cn } from "@workspace/ui/lib/utils"

type ProjectHomeProps = {
  projectId: Id<"projects">
  project: Doc<"projects">
  onOpenItem: (item: SearchHit) => void
  onCreateNote: (projectId: Id<"projects">) => void
  onCreateChat: (projectId: Id<"projects">) => void
  createNotePending: boolean
  createChatPending: boolean
  className?: string
}

const pageSize = 30
const filters = ["All", "Notes", "Chats"] as const

export function ProjectHome({
  projectId,
  project,
  onOpenItem,
  onCreateNote,
  onCreateChat,
  createNotePending,
  createChatPending,
  className,
}: ProjectHomeProps) {
  const openMemory = useContext(MemoryContext)
  const updateProject = useMutation(api.projects.update)
  const assignNote = useMutation(api.notes.update)
  const [nameDraft, setNameDraft] = useState(project.name)
  const [instructionsDraft, setInstructionsDraft] = useState(
    project.instructions ?? ""
  )
  const instructionsTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [addNoteOpen, setAddNoteOpen] = useState(false)

  const nameInput = useRef<HTMLInputElement>(null)
  const [filter, setFilter] = useState<(typeof filters)[number]>("All")
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])

  const notes = usePaginatedQuery(
    api.projects.items,
    { projectId, table: "notes" },
    { initialNumItems: pageSize }
  )
  const chats = usePaginatedQuery(
    api.projects.items,
    { projectId, table: "chats" },
    { initialNumItems: pageSize }
  )
  const loose = usePaginatedQuery(
    api.notes.loosePage,
    addNoteOpen ? {} : "skip",
    { initialNumItems: 50 }
  )
  const looseNotes =
    loose.status === "LoadingFirstPage" ? undefined : loose.results
  const pages =
    filter === "All" ? [notes, chats] : [filter === "Notes" ? notes : chats]
  const loading = pages.some((page) => page.status === "LoadingFirstPage")
  const more = pages.filter((page) => page.status !== "Exhausted")
  // Only show the range covered by both feeds, so loading more never inserts rows above the last page.
  const cutoff = Math.max(
    -Infinity,
    ...more.map((page) => page.results.at(-1)?.updatedAt ?? Infinity)
  )
  const items = pages
    .flatMap((page) => page.results)
    .filter((item) => item.updatedAt >= cutoff)
    .sort((a, b) => b.updatedAt - a.updatedAt)

  useEffect(() => setNameDraft(project.name), [project.name])
  useEffect(() => {
    if (!instructionsTimer.current)
      setInstructionsDraft(project.instructions ?? "")
  }, [project.instructions])

  const saveName = useCallback(async () => {
    const trimmed = nameDraft.trim()
    if (!trimmed || trimmed === project.name) {
      setNameDraft(project.name)
      return
    }
    try {
      await updateProject({ projectId, name: trimmed })
    } catch (error) {
      toastConvexError("Couldn't save folder name", error)
      setNameDraft(project.name)
    }
  }, [nameDraft, project.name, projectId, updateProject])

  const saveInstructions = useCallback(
    async (value: string) => {
      const trimmed = value.trim()
      const current = project.instructions ?? ""
      if (trimmed === current) return
      try {
        await updateProject({
          projectId,
          instructions: trimmed === "" ? null : trimmed,
        })
      } catch (error) {
        toastConvexError("Couldn't save instructions", error)
        setInstructionsDraft(current)
      }
    },
    [project.instructions, projectId, updateProject]
  )

  const onInstructionsChange = useCallback(
    (value: string) => {
      setInstructionsDraft(value)
      if (instructionsTimer.current) {
        clearTimeout(instructionsTimer.current)
      }
      instructionsTimer.current = setTimeout(() => {
        instructionsTimer.current = null
        void saveInstructions(value)
      }, 600)
    },
    [saveInstructions]
  )

  const toggleArchived = useCallback(async () => {
    try {
      await updateProject({ projectId, archived: !project.archived })
    } catch (error) {
      toastConvexError("Couldn't update folder", error)
    }
  }, [project.archived, projectId, updateProject])

  const addLooseNote = useCallback(
    async (note: Pick<Doc<"notes">, "_id" | "title">) => {
      try {
        await assignNote({ noteId: note._id, projectId })
        setAddNoteOpen(false)
        onOpenItem({ kind: "note", id: note._id, title: note.title })
      } catch (error) {
        toastConvexError("Couldn't assign note", error)
      }
    },
    [assignNote, onOpenItem, projectId]
  )

  return (
    <ScrollArea className={cn("@container min-h-0 flex-1", className)}>
      <div className="mx-auto w-full max-w-[808px] px-4 py-8 font-sans @[540px]:px-6 @[540px]:pt-14">
        <div className="flex items-center gap-2">
          <FolderOpen className="size-[26px] shrink-0 text-muted-foreground" />
          <input
            ref={nameInput}
            aria-label="Folder name"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={() => void saveName()}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === "Enter") e.currentTarget.blur()
              if (e.key === "Escape") setNameDraft(project.name)
            }}
            className="min-w-0 flex-1 rounded-md bg-transparent px-1 font-serif text-[28px] leading-[1.25] font-[550] tracking-tight outline-none hover:bg-muted/40 focus-visible:ring-1 focus-visible:ring-ring @[540px]:text-[34px]"
          />
          {!project.archived && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Folder memory"
              title="Folder memory"
              onClick={() => openMemory(projectId)}
            >
              <Brain />
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button size="sm" className="rounded-lg" />}
            >
              <Plus />
              New
              <ChevronDown />
            </DropdownMenuTrigger>
            <ShellDropdownMenuContent align="end">
              <ShellDropdownMenuItem
                disabled={createNotePending}
                onClick={() => onCreateNote(projectId)}
              >
                <FileText />
                New note
              </ShellDropdownMenuItem>
              <ShellDropdownMenuItem
                disabled={createChatPending}
                onClick={() => onCreateChat(projectId)}
              >
                <MessageSquare />
                New chat
              </ShellDropdownMenuItem>
              <ShellDropdownMenuItem onClick={() => setAddNoteOpen(true)}>
                <FolderPlus />
                Add existing note
              </ShellDropdownMenuItem>
            </ShellDropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Folder options"
                />
              }
            >
              <Ellipsis />
            </DropdownMenuTrigger>
            <ShellDropdownMenuContent
              align="end"
              finalFocus={() =>
                document.activeElement === nameInput.current ? false : true
              }
            >
              <ShellDropdownMenuItem
                onClick={() => {
                  nameInput.current?.focus()
                  nameInput.current?.select()
                }}
              >
                <Pencil />
                Rename folder
              </ShellDropdownMenuItem>
              {!project.archived && (
                <ShellDropdownMenuItem onClick={() => openMemory(projectId)}>
                  <Brain />
                  Folder memory
                </ShellDropdownMenuItem>
              )}
              <ShellDropdownMenuItem onClick={() => void toggleArchived()}>
                <Archive />
                {project.archived ? "Unarchive folder" : "Archive folder"}
              </ShellDropdownMenuItem>
            </ShellDropdownMenuContent>
          </DropdownMenu>
        </div>
        <Collapsible className="mt-3 mb-8">
          <CollapsibleTrigger className="group flex items-center gap-2 rounded-md py-1 text-[13px] text-muted-foreground hover:text-foreground">
            <Sparkles className="size-4 text-ai-accent" />
            Chat instructions
            <ChevronRight className="size-3.5 group-aria-expanded:rotate-90" />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <Textarea
              aria-label="Chat instructions"
              value={instructionsDraft}
              onChange={(e) => onInstructionsChange(e.target.value)}
              onBlur={() => {
                if (!instructionsTimer.current) return
                clearTimeout(instructionsTimer.current)
                instructionsTimer.current = null
                void saveInstructions(instructionsDraft)
              }}
              placeholder="How should Noema respond in chats in this folder?"
              className="mt-2 min-h-24 resize-y rounded-xl px-3.5 text-sm"
            />
          </CollapsibleContent>
        </Collapsible>
        {loading ? (
          <p role="status" className="text-sm text-muted-foreground">
            Loading…
          </p>
        ) : !notes.results.length && !chats.results.length && !more.length ? (
          <div className="py-16 text-center">
            <h2 className="font-serif text-2xl font-medium">
              This folder is empty
            </h2>
            <p className="mt-2 text-sm wrap-anywhere text-muted-foreground">
              Start a note or a conversation in {project.name}.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Button
                size="sm"
                disabled={createNotePending}
                onClick={() => onCreateNote(projectId)}
              >
                <Plus />
                New note
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={createChatPending}
                onClick={() => onCreateChat(projectId)}
              >
                <MessageSquare />
                New chat
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div
              role="group"
              aria-label="Filter folder contents"
              className="flex items-center gap-5 border-b border-border/70 text-muted-foreground"
            >
              {filters.map((label) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={filter === label}
                  onClick={() => setFilter(label)}
                  className="border-b-2 border-transparent py-3 text-[13px] font-medium hover:text-foreground aria-pressed:border-foreground aria-pressed:text-foreground"
                >
                  {label}
                </button>
              ))}
              <span className="ml-auto hidden text-xs @[400px]:inline">
                Last updated
              </span>
            </div>
            {items.map((item) => {
              const Icon = item.kind === "note" ? FileText : MessageSquare
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenItem(item)}
                  className="flex h-[50px] w-full items-center gap-3 border-b border-border/50 px-2 text-left hover:bg-muted/50 focus-visible:bg-muted/50"
                >
                  <Icon className="size-4 shrink-0 text-muted-foreground" />
                  <span className="sr-only">{item.kind} </span>
                  <span
                    className="min-w-0 flex-1 truncate text-[15px]"
                    title={item.title}
                  >
                    {item.title}
                  </span>
                  <time
                    className="shrink-0 text-xs text-muted-foreground"
                    dateTime={new Date(item.updatedAt).toISOString()}
                    title={new Date(item.updatedAt).toLocaleString()}
                  >
                    {formatEditedAgo(item.updatedAt, now)}
                  </time>
                </button>
              )
            })}
            {!items.length && !more.length && (
              <p className="py-6 text-sm text-muted-foreground">
                No {filter.toLowerCase()} in this folder yet.
              </p>
            )}
            {more.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="mx-auto mt-4 flex"
                disabled={more.some((page) => page.status === "LoadingMore")}
                onClick={() => more.forEach((page) => page.loadMore(pageSize))}
              >
                Load more
              </Button>
            )}
          </>
        )}
      </div>
      <Dialog open={addNoteOpen} onOpenChange={setAddNoteOpen}>
        <DialogContent className="gap-3 rounded-xl">
          <DialogTitle>Add existing note</DialogTitle>
          <DialogDescription>
            Choose an unfiled note to move into {project.name}.
          </DialogDescription>
          <div className="max-h-[50vh] overflow-y-auto text-sm">
            {looseNotes === undefined
              ? "Loading…"
              : looseNotes.length === 0
                ? "No unfiled notes."
                : looseNotes.map((note) => (
                    <button
                      key={note._id}
                      type="button"
                      className="flex w-full items-center gap-2 rounded-md px-2 py-2 hover:bg-muted"
                      onClick={() => void addLooseNote(note)}
                    >
                      <FileText className="size-4 shrink-0" />
                      <span className="truncate">
                        {note.title.trim() || "Untitled"}
                      </span>
                    </button>
                  ))}
            {loose.status === "CanLoadMore" && (
              <Button variant="ghost" onClick={() => loose.loadMore(50)}>
                Show more
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </ScrollArea>
  )
}
