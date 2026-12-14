import {
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  PanelLeftOpen,
  Share2,
  Pin,
  Sparkles,
  Trash2,
  X,
} from "lucide-react"
import { useState } from "react"

import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  ShellDropdownMenuContent,
  ShellDropdownMenuItem,
} from "@/components/shell/shell-dropdown-menu"
import { ScrollArea, ScrollBar } from "@workspace/ui/components/scroll-area"
import { cn } from "@workspace/ui/lib/utils"

import type { Doc, Id } from "@convex/_generated/dataModel"

import { ChatProjectControl } from "@/components/shell/chat-project-control"
import { ChatView } from "@/components/shell/chat-view"
import { DraftNoteEditor } from "@/components/shell/draft-note-editor"
import { ProjectHome } from "@/components/shell/project-home"
import { WorkspaceMainEmpty } from "@/components/shell/workspace-main-empty"
import { NoteEditor, type NoteSaveStatus } from "@/components/shell/note-editor"
import { useQuietSaveView } from "@/hooks/use-quiet-save-view"
import type { DraftTabController } from "@/lib/draft-note"
import type { QuietSaveView } from "@/lib/quiet-save-status"
import { draftChatTabTitle, isDraftChatId } from "@/lib/draft-chat"
import { isDraftNoteId } from "@/lib/draft-note"
import type { OpenTab } from "@/lib/shell-fixtures"
import type { MutableRefObject } from "react"

type MainAreaProps = {
  collapsedSearch: React.ReactNode
  onToggleSidebar: () => void
  pin: { pinned: boolean; toggle: () => void } | null
  openTabs: OpenTab[]
  focusedId: string | null
  isAuthenticated: boolean
  focusedNoteId: Id<"notes"> | null
  focusedDraftId: string | null
  focusedDraftChatId: string | null
  focusedChatId: Id<"chats"> | null
  ensureChatId: (id: string) => Promise<string>
  onCommitDraftChat: (draftId: string) => void
  focusedProjectId: Id<"projects"> | null
  focusedProject: Doc<"projects"> | null
  noteTitleById: Record<string, string>
  chatTitleById: Record<string, string>
  projectNameById: Record<string, string>
  activeProjects: Doc<"projects">[]
  chatsById: Record<Id<"chats">, Doc<"chats">>
  onSelectTab: (itemId: string) => void
  onCloseTab: (itemId: string) => void | Promise<void>
  registerTabController: (
    tabId: string,
    controller: DraftTabController | null,
  ) => void
  onPromoteDraft: (args: {
    draftId: string
    title: string
    body: string
  }) => Promise<Id<"notes">>
  onDraftFieldsChange: (
    draftId: string,
    fields: {
      title: string
      body: string
      userEditedTitle: boolean
      aiTitleAttempted: boolean
    },
  ) => void
  noteTitleMetaRef: MutableRefObject<
    Map<string, { userEditedTitle: boolean; aiTitleAttempted: boolean }>
  >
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
  onSelectNote: (noteId: Id<"notes">) => void
  onSelectChat: (chatId: Id<"chats">) => void
  onCreateNoteInProject: (projectId: Id<"projects">) => void
  onCreateChatInProject: (projectId: Id<"projects">) => void
  createChatPending: boolean
}

function tabTitle(
  itemId: string,
  noteTitleById: Record<string, string>,
  chatTitleById: Record<string, string>,
  projectNameById: Record<string, string>,
): string {
  if (itemId in projectNameById) return projectNameById[itemId] ?? "Project"
  if (itemId in noteTitleById) return noteTitleById[itemId] ?? "Untitled"
  if (isDraftChatId(itemId)) return draftChatTabTitle()
  if (itemId in chatTitleById) return chatTitleById[itemId] ?? "Untitled chat"
  return "Untitled"
}

function isNoteTabItem(
  itemId: string,
  noteTitleById: Record<string, string>,
): boolean {
  return itemId in noteTitleById || isDraftNoteId(itemId)
}

function NoteTabSaveMark({ view }: { view: QuietSaveView }) {
  if (view === "hidden") return null
  if (view === "saving") {
    return (
      <span
        role="status"
        className="size-1.5 shrink-0 rounded-full bg-amber-500"
        aria-label="Saving"
      />
    )
  }
  if (view === "saved") {
    return (
      <span
        role="status"
        className="shrink-0 font-normal text-muted-foreground"
      >
        Saved
      </span>
    )
  }
  return (
    <span
      role="status"
      className="size-1.5 shrink-0 rounded-full bg-destructive"
      aria-label="Couldn't save"
    />
  )
}

export function MainArea({
  collapsedSearch,
  onToggleSidebar,
  pin,
  openTabs,
  focusedId,
  isAuthenticated,
  focusedNoteId,
  focusedDraftId,
  focusedDraftChatId,
  focusedChatId,
  ensureChatId,
  onCommitDraftChat,
  focusedProjectId,
  focusedProject,
  noteTitleById,
  chatTitleById,
  projectNameById,
  activeProjects,
  chatsById,
  onSelectTab,
  onCloseTab,
  registerTabController,
  onPromoteDraft,
  onDraftFieldsChange,
  noteTitleMetaRef,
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
  onSelectNote,
  onSelectChat,
  onCreateNoteInProject,
  onCreateChatInProject,
  createChatPending,
}: MainAreaProps) {
  const focusedChat = focusedChatId ? chatsById[focusedChatId] : undefined
  const canDeleteNote = Boolean(focusedNoteId) && !deleteNotePending
  const canDeleteChat = Boolean(focusedChatId) && !deleteChatPending
  const moreMenuEnabled = canDeleteNote || canDeleteChat
  const activeChatThreadId = focusedDraftChatId ?? focusedChatId

  const [noteSaveStatus, setNoteSaveStatus] = useState<NoteSaveStatus | null>(
    null,
  )
  const noteFocusKey = focusedNoteId ?? focusedDraftId ?? ""
  const [noteFocusTracked, setNoteFocusTracked] = useState(noteFocusKey)
  if (noteFocusTracked !== noteFocusKey) {
    setNoteFocusTracked(noteFocusKey)
    setNoteSaveStatus(null)
  }
  const quietSaveView = useQuietSaveView(noteFocusKey ? noteSaveStatus : null)

  return (
    <div className="flex h-full min-h-0 flex-col text-xs">
      <header className="@container flex h-[46px] shrink-0 items-center gap-2 overflow-x-auto border-b border-border/60 px-2">
        {collapsedSearch && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Expand sidebar"
            aria-expanded={false}
            onClick={onToggleSidebar}
          >
            <PanelLeftOpen />
          </Button>
        )}
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="hidden size-6 text-muted-foreground @[420px]:inline-flex"
            aria-label="Back"
            disabled
          >
            <ChevronLeft className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="hidden size-6 text-muted-foreground @[420px]:inline-flex"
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
                  projectNameById,
                )
                const isActive = tab.itemId === focusedId
                const isNoteTab = isNoteTabItem(tab.itemId, noteTitleById)
                const showNoteSave =
                  isActive &&
                  isNoteTab &&
                  tab.itemId === focusedId &&
                  Boolean(focusedNoteId || focusedDraftId)

                return (
                  <div
                    key={tab.id}
                    className={cn(
                      "group relative flex h-7 max-w-[12rem] shrink-0 items-center gap-1.5 border px-2.5 text-xs",
                      isActive
                        ? "-mb-px rounded-t-md border-border/80 border-b-background bg-background font-medium text-foreground shadow-[inset_0_-2px_0_0_var(--foreground)]"
                        : "rounded-md border-transparent text-muted-foreground hover:bg-muted/35 hover:text-foreground",
                    )}
                  >
                    {showNoteSave ? (
                      <NoteTabSaveMark view={quietSaveView} />
                    ) : null}
                    <button
                      type="button"
                      className="min-w-0 truncate text-left"
                      onClick={() => onSelectTab(tab.itemId)}
                    >
                      {title}
                    </button>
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
                        void onCloseTab(tab.itemId)
                      }}
                    >
                      <X className="size-2.5" />
                    </button>
                  </div>
                )
              })}
            </div>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        </div>

        {collapsedSearch}
        {openTabs.length > 0 && (
          <div className="flex shrink-0 items-center justify-end gap-2">
            {focusedChatId &&
            focusedChat &&
            !focusedChat.noteId &&
            !focusedDraftChatId ? (
              <div className="hidden w-[10rem] @[560px]:block">
                <ChatProjectControl
                  chat={focusedChat}
                  projects={activeProjects}
                  className="h-7 text-xs"
                />
              </div>
            ) : null}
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
                className="size-6 text-ai-accent hover:bg-ai-subtle hover:text-ai-accent"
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
              className="size-6 text-muted-foreground hover:text-foreground aria-pressed:text-foreground"
              aria-label={pin?.pinned ? "Unpin" : "Pin"}
              title={pin?.pinned ? "Unpin" : "Pin"}
              aria-pressed={pin?.pinned ?? false}
              disabled={!pin}
              onClick={pin?.toggle}
            >
              <Pin
                className={pin?.pinned ? "size-3.5 fill-current" : "size-3.5"}
              />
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
              <ShellDropdownMenuContent
                align="end"
                side="bottom"
                sideOffset={6}
              >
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
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col bg-editor">
        {focusedDraftId ? (
          <DraftNoteEditor
            key={focusedDraftId}
            draftId={focusedDraftId}
            className="min-h-0 flex-1"
            onSaveStatusChange={setNoteSaveStatus}
            registerTabController={registerTabController}
            onDraftFieldsChange={(fields) =>
              onDraftFieldsChange(focusedDraftId, fields)
            }
            onPromote={({ title, body }) =>
              onPromoteDraft({ draftId: focusedDraftId, title, body })
            }
          />
        ) : focusedNoteId ? (
          <NoteEditor
            className="min-h-0 flex-1"
            noteId={focusedNoteId}
            onSaveStatusChange={setNoteSaveStatus}
            registerTabController={registerTabController}
            initialUserEditedTitle={
              noteTitleMetaRef.current.get(focusedNoteId)?.userEditedTitle
            }
            initialAiTitleAttempted={
              noteTitleMetaRef.current.get(focusedNoteId)?.aiTitleAttempted
            }
          />
        ) : focusedProjectId && focusedProject ? (
          <ProjectHome
            className="min-h-0 flex-1"
            projectId={focusedProjectId}
            project={focusedProject}
            onSelectNote={onSelectNote}
            onSelectChat={onSelectChat}
            onCreateNote={onCreateNoteInProject}
            onCreateChat={onCreateChatInProject}
            createNotePending={createNotePending}
            createChatPending={createChatPending}
          />
        ) : activeChatThreadId ? (
          <ChatView
            key={activeChatThreadId}
            className="min-h-0 flex-1"
            chatId={activeChatThreadId}
            ensureChatId={ensureChatId}
            onCommitDraftChat={onCommitDraftChat}
          />
        ) : (
          <WorkspaceMainEmpty
            isAuthenticated={isAuthenticated}
            onCreateNote={onCreateNote}
            createNotePending={createNotePending}
          />
        )}
      </div>
    </div>
  )
}
