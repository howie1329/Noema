import {
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  PanelRightOpen,
  Share2,
  Star,
  Sparkles,
  Trash2,
  X,
} from "lucide-react"
import { useEffect, useState } from "react"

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

import { ChatView } from "@/components/shell/chat-view"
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
  focusedChatId: Id<"chats"> | null
  noteTitleById: Record<string, string>
  chatTitleById: Record<string, string>
  shellMode: ShellMode
  notesLoading: boolean
  notesEmpty: boolean
  onSelectTab: (itemId: string) => void
  onCloseTab: (itemId: string) => void
  onCreateNote: () => void
  createNotePending: boolean
  onDeleteNote: (noteId: Id<"notes">) => void
  deleteNotePending: boolean
  onDeleteChat: (chatId: Id<"chats">) => void
  deleteChatPending: boolean
  chatPanelOpen: boolean
  onOpenChatPanel: () => void
  chatPanelOpenDisabled?: boolean
  showBackToNote?: boolean
  onBackToNote?: () => void
}

function tabTitle(
  itemId: string,
  noteTitleById: Record<string, string>,
  chatTitleById: Record<string, string>,
): string {
  const fixture = FIXTURE_ITEMS[itemId]
  if (fixture) return fixture.title
  if (itemId in noteTitleById) return noteTitleById[itemId] ?? "Untitled"
  if (itemId in chatTitleById) return chatTitleById[itemId] ?? "Untitled chat"
  return "Untitled"
}

function isFixtureItemId(itemId: string): boolean {
  return itemId in FIXTURE_ITEMS
}

function isNoteTabItem(
  itemId: string,
  noteTitleById: Record<string, string>,
): boolean {
  return itemId in noteTitleById
}

export function MainArea({
  sidebarOpen,
  onExpandSidebar,
  openTabs,
  focusedId,
  focusedItem,
  focusedNoteId,
  focusedChatId,
  noteTitleById,
  chatTitleById,
  shellMode,
  notesLoading,
  notesEmpty,
  onSelectTab,
  onCloseTab,
  onCreateNote,
  createNotePending,
  onDeleteNote,
  deleteNotePending,
  onDeleteChat,
  deleteChatPending,
  chatPanelOpen,
  onOpenChatPanel,
  chatPanelOpenDisabled = false,
  showBackToNote = false,
  onBackToNote,
}: MainAreaProps) {
  const canDeleteNote = Boolean(focusedNoteId) && !deleteNotePending
  const canDeleteChat = Boolean(focusedChatId) && !deleteChatPending
  const moreMenuEnabled = canDeleteNote || canDeleteChat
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
                const title = tabTitle(
                  tab.itemId,
                  noteTitleById,
                  chatTitleById,
                )
                const isActive = tab.itemId === focusedId
                const canClose = openTabs.length > 1
                const isNoteTab = isNoteTabItem(tab.itemId, noteTitleById)
                const tabIsSaving =
                  isActive &&
                  isNoteTab &&
                  tab.itemId === focusedId &&
                  Boolean(focusedNoteId) &&
                  noteSaveStatus === "saving"

                return (
                  <div
                    key={tab.id}
                    className={cn(
                      "group relative flex h-7 max-w-[10rem] shrink-0 items-center gap-1.5 border px-2.5 text-[11px]",
                      isActive
                        ? "-mb-px rounded-t-md border-border/80 border-b-background bg-background font-medium text-foreground shadow-[inset_0_-2px_0_0_hsl(var(--foreground)/0.85)]"
                        : "rounded-md border-transparent text-muted-foreground hover:bg-muted/35 hover:text-foreground",
                    )}
                  >
                    {tabIsSaving ? (
                      <span
                        className="size-1.5 shrink-0 rounded-full bg-amber-500"
                        aria-label="Saving"
                      />
                    ) : null}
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
          {showBackToNote && onBackToNote ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="h-6 gap-1 px-1.5 text-muted-foreground"
              onClick={onBackToNote}
            >
              <ChevronLeft className="size-3.5" />
              Back to note
            </Button>
          ) : null}
          {!chatPanelOpen ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="size-6 text-violet-600 hover:bg-violet-500/10 hover:text-violet-600 dark:text-violet-400 dark:hover:text-violet-400"
              aria-label="Open Ask Noema"
              disabled={chatPanelOpenDisabled}
              onClick={() => onOpenChatPanel()}
            >
              <Sparkles className="size-3.5" />
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="icon-xs"
            className="size-6 text-muted-foreground/55 hover:text-muted-foreground"
            aria-label="Share"
            disabled
          >
            <Share2 className="size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            className="size-6 text-muted-foreground/55 hover:text-muted-foreground"
            aria-label="Favorite"
            disabled
          >
            <Star className="size-3.5" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={!moreMenuEnabled}
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="size-6 text-muted-foreground/55 hover:text-muted-foreground data-popup-open:bg-muted/60"
                  aria-label="More options"
                  disabled={!moreMenuEnabled}
                />
              }
            >
              <Ellipsis className="size-3.5" />
            </DropdownMenuTrigger>
            <ShellDropdownMenuContent align="end" side="bottom" sideOffset={6}>
              {focusedChatId ? (
                <ShellDropdownMenuItem
                  variant="destructive"
                  disabled={!canDeleteChat}
                  onClick={() => {
                    if (!focusedChatId) return
                    onDeleteChat(focusedChatId)
                  }}
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  Delete chat
                </ShellDropdownMenuItem>
              ) : (
                <ShellDropdownMenuItem
                  variant="destructive"
                  disabled={!canDeleteNote}
                  onClick={() => {
                    if (!focusedNoteId) return
                    onDeleteNote(focusedNoteId)
                  }}
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  Delete note
                </ShellDropdownMenuItem>
              )}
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
        ) : focusedChatId ? (
          <ChatView
            className="min-h-0 flex-1"
            chatId={focusedChatId}
          />
        ) : (
          <NoteFixture item={focusedItem} />
        )}
      </div>
    </div>
  )
}