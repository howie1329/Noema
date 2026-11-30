import {
  Check,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  Loader2,
  PanelRightOpen,
  Share2,
  Star,
  Trash2,
  X,
} from "lucide-react"
import { useEffect, useState } from "react"

import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  ShellDropdownMenuContent,
  ShellDropdownMenuItem,
} from "@/components/shell/shell-dropdown-menu"
import { ScrollArea, ScrollBar } from "@workspace/ui/components/scroll-area"
import { cn } from "@workspace/ui/lib/utils"

import type { Id } from "@convex/_generated/dataModel"

import { ChatStub } from "@/components/shell/chat-stub"
import { NoteFixture } from "@/components/shell/note-fixture"
import { NotesLibraryEmpty } from "@/components/shell/notes-library-empty"
import {
  NoteEditor,
  type NoteSaveStatus,
} from "@/components/shell/note-editor"
import {
  FIXTURE_ITEMS,
  type FixtureItem,
  type OpenTab,
  type ShellMode,
} from "@/lib/shell-fixtures"

type MainAreaProps = {
  sidebarOpen: boolean
  onExpandSidebar: () => void
  openTabs: OpenTab[]
  focusedId: string
  focusedItem: FixtureItem
  focusedNoteId: Id<"notes"> | null
  noteTitleById: Record<string, string>
  shellMode: ShellMode
  notesLoading: boolean
  notesEmpty: boolean
  onSelectTab: (itemId: string) => void
  onCloseTab: (itemId: string) => void
  onCreateNote: () => void
  createNotePending: boolean
  onDeleteNote: (noteId: Id<"notes">) => void
  deleteNotePending: boolean
}

function tabTitle(
  itemId: string,
  noteTitleById: Record<string, string>,
): string {
  const fixture = FIXTURE_ITEMS[itemId]
  if (fixture) return fixture.title
  return noteTitleById[itemId] ?? "Untitled"
}

function isFixtureItemId(itemId: string): boolean {
  return itemId in FIXTURE_ITEMS
}

export function MainArea({
  sidebarOpen,
  onExpandSidebar,
  openTabs,
  focusedId,
  focusedItem,
  focusedNoteId,
  noteTitleById,
  shellMode,
  notesLoading,
  notesEmpty,
  onSelectTab,
  onCloseTab,
  onCreateNote,
  createNotePending,
  onDeleteNote,
  deleteNotePending,
}: MainAreaProps) {
  const showLibraryLoadingMain =
    shellMode === "library" &&
    notesLoading &&
    !focusedNoteId &&
    !isFixtureItemId(focusedId)
  const showLibraryEmptyMain =
    shellMode === "library" &&
    notesEmpty &&
    !focusedNoteId &&
    !isFixtureItemId(focusedId)

  const [noteSaveStatus, setNoteSaveStatus] = useState<NoteSaveStatus | null>(
    null,
  )

  useEffect(() => {
    if (!focusedNoteId) {
      setNoteSaveStatus(null)
    }
  }, [focusedNoteId])

  return (
    <div className="flex h-full min-h-0 flex-col text-xs">
      <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border/50 px-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {!sidebarOpen ? (
            <Button
              variant="ghost"
              size="icon-xs"
              className="size-6 text-muted-foreground"
              onClick={onExpandSidebar}
              aria-label="Expand sidebar"
            >
              <PanelRightOpen className="size-3.5" />
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-6 text-muted-foreground"
            aria-label="Back"
            disabled
          >
            <ChevronLeft className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-6 text-muted-foreground"
            aria-label="Forward"
            disabled
          >
            <ChevronRight className="size-3.5" />
          </Button>
          <ScrollArea className="min-w-0 flex-1 whitespace-nowrap">
            <div className="flex items-center gap-1 pr-1">
              {openTabs.map((tab) => {
                const title = tabTitle(tab.itemId, noteTitleById)
                const isActive = tab.itemId === focusedId
                const canClose = openTabs.length > 1

                return (
                  <div
                    key={tab.id}
                    className={cn(
                      "group flex h-6 max-w-[8.5rem] shrink-0 items-center gap-0.5 rounded-full border px-2 text-[11px]",
                      isActive
                        ? "border-border bg-muted font-medium text-foreground"
                        : "border-transparent text-muted-foreground hover:bg-muted/40 hover:text-foreground",
                    )}
                  >
                    <button
                      type="button"
                      className="min-w-0 truncate text-left"
                      onClick={() => onSelectTab(tab.itemId)}
                    >
                      {title}
                    </button>
                    {canClose ? (
                      <button
                        type="button"
                        className={cn(
                          "rounded p-0.5 hover:bg-muted",
                          isActive
                            ? "opacity-60"
                            : "opacity-0 group-hover:opacity-60",
                        )}
                        aria-label={`Close ${title}`}
                        onClick={(event) => {
                          event.stopPropagation()
                          onCloseTab(tab.itemId)
                        }}
                      >
                        <X className="size-2.5" />
                      </button>
                    ) : null}
                  </div>
                )
              })}
            </div>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-0.5">
          {focusedNoteId && noteSaveStatus ? (
            <Badge
              variant="secondary"
              className="hidden h-5 gap-1 px-1.5 text-[11px] font-normal sm:inline-flex"
              aria-live="polite"
            >
              {noteSaveStatus === "saving" ? (
                <>
                  <Loader2 className="size-3 animate-spin" aria-hidden />
                  Saving
                </>
              ) : (
                <>
                  <Check className="size-3" aria-hidden />
                  Saved
                </>
              )}
            </Badge>
          ) : null}
          <Button
            variant="ghost"
            size="icon-xs"
            className="size-6 text-muted-foreground"
            aria-label="Share"
            disabled
          >
            <Share2 className="size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            className="size-6 text-muted-foreground"
            aria-label="Favorite"
            disabled
          >
            <Star className="size-3.5" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={!focusedNoteId || deleteNotePending}
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="size-6 text-muted-foreground data-popup-open:bg-muted/60"
                  aria-label="More options"
                  disabled={!focusedNoteId || deleteNotePending}
                />
              }
            >
              <Ellipsis className="size-3.5" />
            </DropdownMenuTrigger>
            <ShellDropdownMenuContent align="end" side="bottom" sideOffset={6}>
              <ShellDropdownMenuItem
                variant="destructive"
                disabled={!focusedNoteId || deleteNotePending}
                onClick={() => {
                  if (!focusedNoteId) return
                  onDeleteNote(focusedNoteId)
                }}
              >
                <Trash2 className="size-3.5" aria-hidden />
                Delete note
              </ShellDropdownMenuItem>
            </ShellDropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col bg-editor">
        {focusedNoteId ? (
          <NoteEditor
            className="min-h-0 flex-1"
            noteId={focusedNoteId}
            onSaveStatusChange={setNoteSaveStatus}
          />
        ) : showLibraryLoadingMain ? (
          <NotesLibraryEmpty variant="main" state="loading" />
        ) : showLibraryEmptyMain ? (
          <NotesLibraryEmpty
            variant="main"
            state="empty"
            onCreateNote={onCreateNote}
            createNotePending={createNotePending}
          />
        ) : focusedItem.kind === "chat" ? (
          <ChatStub item={focusedItem} />
        ) : (
          <NoteFixture item={focusedItem} />
        )}
      </div>
    </div>
  )
}