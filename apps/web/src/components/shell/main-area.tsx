import { MemoryPage, memoryTitle } from "./memory"
import { VersionPreview } from "./note-version-history"
import {
  FileText,
  ChevronLeft,
  PanelLeftOpen,
  PanelRight,
  Plus,
  X,
} from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { ScrollArea, ScrollBar } from "@workspace/ui/components/scroll-area"
import { cn } from "@workspace/ui/lib/utils"

import type { Doc, Id } from "@convex/_generated/dataModel"

import { ChatProjectControl } from "@/components/shell/chat-project-control"
import { ChatView, type ExpandedNote } from "@/components/shell/chat-view"
import { DraftNoteEditor } from "@/components/shell/draft-note-editor"
import type { SearchHit } from "./workspace-header"
import type { MentionTarget } from "@/lib/open-mention"
import { ProjectHome } from "@/components/shell/project-home"
import { WorkspaceMainEmpty } from "@/components/shell/workspace-main-empty"
import { NoteEditor } from "@/components/shell/note-editor"
import type { DraftResume, DraftTabController } from "@/lib/draft-note"
import { draftChatTabTitle, isDraftChatId } from "@/lib/draft-chat"
import type { OpenTab } from "@/lib/shell-fixtures"
import type { MutableRefObject } from "react"

type MainAreaProps = {
  preview?: Doc<"noteVersions">
  onBackToCurrent: () => void
  onLiveBody?: (body: string) => void
  historyControls: React.ReactNode
  collapsedSearch: React.ReactNode
  onToggleSidebar: () => void
  dirtyMemory: Set<string>
  openTabs: OpenTab[]
  focusedId: string | null
  isAuthenticated: boolean
  focusedNoteId: Id<"notes"> | null
  focusedDraftId: string | null
  expandedNote?: ExpandedNote
  initialQuestion?: string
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
  takeDraft: (id: string) => DraftResume | undefined
  noteTitleMetaRef: MutableRefObject<
    Map<string, { userEditedTitle: boolean; aiTitleAttempted: boolean }>
  >
  onCreateNote: () => void
  createNotePending: boolean
  panelOpen: boolean
  onAskSelection: (text: string) => void
  onTogglePanel: () => void
  panelDisabled?: boolean
  showBackToNote?: boolean
  onBackToNote?: () => void
  onOpenItem: (item: SearchHit) => void
  onOpenMention: (target: MentionTarget) => void
  draftProjectId?: Id<"projects">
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
  if (itemId.startsWith("memory:")) return memoryTitle(itemId, projectNameById)
  if (itemId in projectNameById) return projectNameById[itemId] ?? "Folder"
  if (itemId in noteTitleById) return noteTitleById[itemId] ?? "Untitled"
  if (isDraftChatId(itemId)) return draftChatTabTitle()
  if (itemId in chatTitleById) return chatTitleById[itemId] ?? "Untitled chat"
  return "Untitled"
}

export function MainArea({
  preview,
  onBackToCurrent,
  onLiveBody,
  historyControls,
  collapsedSearch,
  onToggleSidebar,
  dirtyMemory,
  openTabs,
  focusedId,
  isAuthenticated,
  focusedNoteId,
  focusedDraftId,
  expandedNote,
  initialQuestion,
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
  takeDraft,
  noteTitleMetaRef,
  onCreateNote,
  createNotePending,
  panelOpen,
  onAskSelection,
  onTogglePanel,
  panelDisabled = false,
  showBackToNote = false,
  onBackToNote,
  onOpenItem,
  onOpenMention,
  draftProjectId,
  onCreateNoteInProject,
  onCreateChatInProject,
  createChatPending,
}: MainAreaProps) {
  const focusedChat = focusedChatId ? chatsById[focusedChatId] : undefined
  const activeChatThreadId = focusedDraftChatId ?? focusedChatId

  return (
    <div className="flex h-full min-h-0 flex-col text-xs">
      <header className="@container flex h-12 shrink-0 items-center gap-2 overflow-x-auto border-b border-border/60 px-2">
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
          {collapsedSearch && (
            <div className="hidden @[420px]:flex">{historyControls}</div>
          )}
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
                return (
                  <div
                    key={tab.id}
                    className={cn(
                      "group relative flex h-[30px] max-w-[12rem] shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium",
                      isActive
                        ? openTabs.length === 1
                          ? "text-foreground"
                          : "bg-[#ededed] text-[#222] dark:bg-[#303030] dark:text-[#e0e0e0]"
                        : "text-[#636363] hover:bg-[#f5f5f5] dark:text-[#989898] dark:hover:bg-[#232323]",
                    )}
                  >
                    <button
                      type="button"
                      className="min-w-0 truncate text-left"
                      aria-current={isActive ? "page" : undefined}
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
                          : "opacity-0 group-hover:opacity-60 group-focus-within:opacity-100 [@media(pointer:coarse)]:opacity-100",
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
              {openTabs.length > 0 && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="New note"
                  title="New note"
                  onClick={onCreateNote}
                  disabled={!isAuthenticated || createNotePending}
                >
                  <Plus />
                </Button>
              )}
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
                <FileText className="size-3.5" />
                <span className="max-w-[min(25cqw,14rem)] truncate">
                  {expandedNote?.source.title ?? "Back to note"}
                </span>
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="icon-sm"
              className="rounded-md aria-expanded:bg-muted"
              aria-expanded={panelOpen}
              aria-label={panelOpen ? "Close right panel" : "Open right panel"}
              title="Toggle right panel (⌘.)"
              disabled={panelDisabled}
              onClick={onTogglePanel}
            >
              <PanelRight />
            </Button>
          </div>
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col bg-editor">
        {openTabs.map(
          ({ itemId }) =>
            itemId.startsWith("memory:") && (
              <div
                key={itemId}
                className={
                  itemId === focusedId
                    ? "flex min-h-0 flex-1 flex-col"
                    : "hidden"
                }
              >
                <MemoryPage
                  id={itemId}
                  title={memoryTitle(itemId, projectNameById)}
                  dirty={dirtyMemory}
                />
              </div>
            ),
        )}
        {focusedId?.startsWith("memory:") ? null : focusedDraftId ? (
          <DraftNoteEditor
            key={focusedDraftId}
            draftId={focusedDraftId}
            className="min-h-0 flex-1"
            registerTabController={registerTabController}
            onDraftFieldsChange={(fields) =>
              onDraftFieldsChange(focusedDraftId, fields)
            }
            onPromote={({ title, body }) =>
              onPromoteDraft({ draftId: focusedDraftId, title, body })
            }
            projectId={draftProjectId}
            onOpenMention={onOpenMention}
          />
        ) : focusedNoteId ? (
          <>
            {preview && (
              <VersionPreview
                key={preview._id}
                version={preview}
                onBack={onBackToCurrent}
              />
            )}
            <div
              className="flex min-h-0 flex-1 flex-col"
              style={preview ? { display: "none" } : undefined}
            >
              <NoteEditor
                onLiveBody={onLiveBody}
                takeDraft={takeDraft}
                onAskSelection={onAskSelection}
                onOpenMention={onOpenMention}
                className="min-h-0 flex-1"
                noteId={focusedNoteId}
                registerTabController={registerTabController}
                initialUserEditedTitle={
                  noteTitleMetaRef.current.get(focusedNoteId)?.userEditedTitle
                }
                initialAiTitleAttempted={
                  noteTitleMetaRef.current.get(focusedNoteId)?.aiTitleAttempted
                }
              />
            </div>
          </>
        ) : focusedProjectId && focusedProject ? (
          <ProjectHome
            className="min-h-0 flex-1"
            projectId={focusedProjectId}
            project={focusedProject}
            key={focusedProjectId}
            onOpenItem={onOpenItem}
            onCreateNote={onCreateNoteInProject}
            onCreateChat={onCreateChatInProject}
            createNotePending={createNotePending}
            createChatPending={createChatPending}
          />
        ) : activeChatThreadId ? (
          <ChatView
            expandedNote={expandedNote}
            initialQuestion={initialQuestion}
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
