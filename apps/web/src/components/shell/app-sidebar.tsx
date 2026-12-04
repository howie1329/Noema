import {
  Bell,
  BookOpen,
  ChevronRight,
  FileText,
  FolderKanban,
  Home,
  Loader2,
  MessageSquare,
  LogOut,
  PanelLeftClose,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
} from "lucide-react"
import { useClerk } from "@clerk/tanstack-react-start"
import { useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"

import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  ShellDropdownMenuContent,
  ShellDropdownMenuItem,
} from "@/components/shell/shell-dropdown-menu"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "@workspace/ui/components/sidebar"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible"
import { Tabs, TabsList, TabsTrigger } from "@workspace/ui/components/tabs"

import { ModeToggle } from "@/components/mode-toggle"
import { ProjectsTree } from "@/components/shell/projects-tree"
import { SidebarListErrorBoundary } from "@/components/shell/sidebar-list-error-boundary"
import { SidebarListStatus } from "@/components/shell/sidebar-list-status"
import { recentChats, recentNotes } from "@/lib/sidebar-recent"
import type { SidebarMovePatch } from "@/lib/sidebar-project-tree"

import type { Doc, Id } from "@convex/_generated/dataModel"

import { WORKSPACE_NAME, type ShellMode } from "@/lib/shell-fixtures"

type AppSidebarProps = {
  mode: ShellMode
  onModeChange: (mode: ShellMode) => void
  onCollapse: () => void
  isAuthenticated: boolean
  convexAuthLoading: boolean
  notes: Doc<"notes">[]
  notesLoading: boolean
  notesEmpty: boolean
  focusedNoteId: Id<"notes"> | null
  onSelectNote: (noteId: Id<"notes">) => void
  onCreateNote: () => void
  createNotePending: boolean
  notesRetryKey: number
  onRetryNotes: () => void
  chats: Doc<"chats">[]
  chatsLoading: boolean
  chatsEmpty: boolean
  focusedChatId: Id<"chats"> | null
  onSelectChat: (chatId: Id<"chats">) => void
  onCreateChat: () => void
  createChatPending: boolean
  chatsRetryKey: number
  onRetryChats: () => void
  onOpenAskNoema: () => void
  askNoemaDisabled?: boolean
  projects: Doc<"projects">[]
  archivedProjects: Doc<"projects">[]
  projectsLoading: boolean
  focusedProjectId: Id<"projects"> | null
  onSelectProject: (projectId: Id<"projects">) => void
  onCreateProject: (name: string) => Promise<void>
  createProjectPending: boolean
  onMoveNote?: (patch: SidebarMovePatch) => Promise<void>
}

type ListChromeState = "signed-out" | "loading" | "empty" | "ready"

function listChromeState(
  convexAuthLoading: boolean,
  isAuthenticated: boolean,
  listLoading: boolean,
  listEmpty: boolean,
): ListChromeState {
  if (convexAuthLoading) return "loading"
  if (!isAuthenticated) return "signed-out"
  if (listLoading) return "loading"
  if (listEmpty) return "empty"
  return "ready"
}

function ProjectSidebarRow({
  project,
  isActive,
  onSelect,
}: {
  project: Doc<"projects">
  isActive: boolean
  onSelect: () => void
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        size="sm"
        isActive={isActive}
        onClick={onSelect}
        render={<button type="button" />}
        className="rounded-md px-2 [&_svg]:size-3.5"
      >
        <FolderKanban />
        <span className="truncate">{project.name}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

function ProjectDraftRow({
  disabled,
  onCommit,
  onCancel,
}: {
  disabled?: boolean
  onCommit: (name: string) => Promise<void>
  onCancel: () => void
}) {
  const [value, setValue] = useState("")
  const inputRef = useRef<HTMLInputElement>(null)
  const settledRef = useRef(false)

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  const settleCancel = () => {
    if (settledRef.current) return
    settledRef.current = true
    onCancel()
  }

  const settleCommit = async () => {
    if (settledRef.current || disabled) return
    const trimmed = value.trim()
    if (!trimmed) {
      settleCancel()
      return
    }
    settledRef.current = true
    try {
      await onCommit(trimmed)
    } catch {
      settledRef.current = false
      inputRef.current?.focus()
    }
  }

  return (
    <SidebarMenuItem>
      <div className="flex h-7 items-center gap-2 rounded-md bg-muted/50 px-2">
        <FolderKanban className="size-3.5 shrink-0 text-muted-foreground" />
        <input
          ref={inputRef}
          value={value}
          disabled={disabled}
          aria-label="New project name"
          placeholder="Project name"
          className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground disabled:opacity-50"
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              void settleCommit()
            } else if (event.key === "Escape") {
              event.preventDefault()
              settleCancel()
            }
          }}
          onBlur={() => {
            void settleCommit()
          }}
        />
      </div>
    </SidebarMenuItem>
  )
}

function HomeModeContent({
  convexAuthLoading,
  isAuthenticated,
  projects,
  archivedProjects,
  projectsLoading,
  focusedProjectId,
  onSelectProject,
  onCreateProject,
  createProjectPending,
  onMoveNote,
  notes,
  notesLoading,
  notesEmpty,
  chats,
  chatsLoading,
  chatsEmpty,
  focusedNoteId,
  focusedChatId,
  onSelectNote,
  onSelectChat,
  notesRetryKey,
  chatsRetryKey,
  onRetryNotes,
  onRetryChats,
}: {
  projects: Doc<"projects">[]
  archivedProjects: Doc<"projects">[]
  projectsLoading: boolean
  focusedProjectId: Id<"projects"> | null
  onSelectProject: (projectId: Id<"projects">) => void
  onCreateProject: (name: string) => Promise<void>
  createProjectPending: boolean
  onMoveNote?: (patch: SidebarMovePatch) => Promise<void>
  convexAuthLoading: boolean
  isAuthenticated: boolean
  notes: Doc<"notes">[]
  notesLoading: boolean
  notesEmpty: boolean
  chats: Doc<"chats">[]
  chatsLoading: boolean
  chatsEmpty: boolean
  focusedNoteId: Id<"notes"> | null
  focusedChatId: Id<"chats"> | null
  onSelectNote: (noteId: Id<"notes">) => void
  onSelectChat: (chatId: Id<"chats">) => void
  notesRetryKey: number
  chatsRetryKey: number
  onRetryNotes: () => void
  onRetryChats: () => void
}) {
  const [isDraftingProject, setIsDraftingProject] = useState(false)
  const notesState = listChromeState(
    convexAuthLoading,
    isAuthenticated,
    notesLoading,
    notesEmpty,
  )
  const chatsState = listChromeState(
    convexAuthLoading,
    isAuthenticated,
    chatsLoading,
    chatsEmpty,
  )
  const recentNoteRows = recentNotes(notes)
  const recentChatRows = recentChats(chats)
  const projectsState = listChromeState(
    convexAuthLoading,
    isAuthenticated,
    projectsLoading,
    projects.length === 0,
  )

  return (
    <>
      <SidebarGroup className="py-1">
        <div className="flex items-center justify-between gap-1 px-2">
          <SidebarGroupLabel className="h-6 px-0 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Projects
          </SidebarGroupLabel>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-6 text-muted-foreground"
            disabled={
              createProjectPending ||
              !isAuthenticated ||
              isDraftingProject ||
              projectsState === "loading" ||
              projectsState === "signed-out"
            }
            aria-label="New project"
            onClick={() => setIsDraftingProject(true)}
          >
            {createProjectPending ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Plus className="size-3.5" />
            )}
          </Button>
        </div>
        <SidebarGroupContent>
          {projectsState === "signed-out" || projectsState === "loading" ? (
            <SidebarMenu className="gap-0.5">
              <SidebarListStatus
                state={projectsState}
                kind="home-notes"
                onRetry={() => undefined}
              />
            </SidebarMenu>
          ) : (
            <>
              {isDraftingProject ? (
                <SidebarMenu className="gap-0.5">
                  <ProjectDraftRow
                    disabled={createProjectPending}
                    onCancel={() => setIsDraftingProject(false)}
                    onCommit={async (name) => {
                      await onCreateProject(name)
                      setIsDraftingProject(false)
                    }}
                  />
                </SidebarMenu>
              ) : null}
              {projects.length > 0 ? (
                <ProjectsTree
                  projects={projects}
                  focusedProjectId={focusedProjectId}
                  focusedNoteId={focusedNoteId}
                  focusedNoteProjectId={
                    notes.find((note) => note._id === focusedNoteId)
                      ?.projectId
                  }
                  onSelectProject={onSelectProject}
                  onSelectNote={onSelectNote}
                  onMoveNote={onMoveNote}
                />
              ) : null}
              {projects.length === 0 && !isDraftingProject ? (
                <p className="px-2 py-1.5 text-xs text-muted-foreground">
                  No projects yet. Use + to add one.
                </p>
              ) : null}
            </>
          )}
        </SidebarGroupContent>
      </SidebarGroup>

      {archivedProjects.length > 0 ? (
        <Collapsible defaultOpen={false} className="px-1 py-1">
          <CollapsibleTrigger className="flex w-full items-center gap-1 px-2 text-xs font-medium text-muted-foreground hover:text-foreground [&[data-panel-open]_svg]:rotate-90">
            <ChevronRight className="size-3.5 transition-transform" />
            Archived
          </CollapsibleTrigger>
          <CollapsibleContent>
            <SidebarMenu className="mt-1 gap-0.5">
              {archivedProjects.map((project) => (
                <ProjectSidebarRow
                  key={project._id}
                  project={project}
                  isActive={focusedProjectId === project._id}
                  onSelect={() => onSelectProject(project._id)}
                />
              ))}
            </SidebarMenu>
          </CollapsibleContent>
        </Collapsible>
      ) : null}

      <SidebarGroup className="py-1">
        <SidebarGroupLabel className="h-6 px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Recent notes
        </SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu className="gap-0.5">
            <SidebarListErrorBoundary
              kind="home-notes"
              resetKey={notesRetryKey}
              onRetry={onRetryNotes}
            >
              {notesState !== "ready" ? (
                <SidebarListStatus
                  state={notesState}
                  kind="home-notes"
                  onRetry={onRetryNotes}
                />
              ) : (
                recentNoteRows.map((note) => (
                  <LibraryNoteRow
                    key={note._id}
                    note={note}
                    isActive={focusedNoteId === note._id}
                    onSelect={() => onSelectNote(note._id)}
                  />
                ))
              )}
            </SidebarListErrorBoundary>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>

      <SidebarGroup className="py-1">
        <SidebarGroupLabel className="h-6 px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Recent chats
        </SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu className="gap-0.5">
            <SidebarListErrorBoundary
              kind="home-chats"
              resetKey={chatsRetryKey}
              onRetry={onRetryChats}
            >
              {chatsState !== "ready" ? (
                <SidebarListStatus
                  state={chatsState}
                  kind="home-chats"
                  onRetry={onRetryChats}
                />
              ) : (
                recentChatRows.map((chat) => (
                  <ChatsListRow
                    key={chat._id}
                    chat={chat}
                    isActive={focusedChatId === chat._id}
                    onSelect={() => onSelectChat(chat._id)}
                  />
                ))
              )}
            </SidebarListErrorBoundary>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    </>
  )
}

function ChatsListRow({
  chat,
  isActive,
  onSelect,
}: {
  chat: Doc<"chats">
  isActive: boolean
  onSelect: () => void
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        size="sm"
        isActive={isActive}
        onClick={onSelect}
        render={<button type="button" />}
        className="h-auto min-h-7 items-start rounded-md px-2 py-1.5 [&_svg]:mt-0.5 [&_svg]:size-3.5"
      >
        <MessageSquare />
        <span className="flex min-w-0 flex-col items-start gap-0 overflow-hidden text-left">
          <span className="w-full truncate text-xs">
            {chat.title.trim() || "Untitled chat"}
          </span>
        </span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

function ChatsModeContent({
  convexAuthLoading,
  isAuthenticated,
  chats,
  chatsLoading,
  chatsEmpty,
  focusedChatId,
  onSelectChat,
  chatsRetryKey,
  onRetryChats,
}: {
  convexAuthLoading: boolean
  isAuthenticated: boolean
  chats: Doc<"chats">[]
  chatsLoading: boolean
  chatsEmpty: boolean
  focusedChatId: Id<"chats"> | null
  onSelectChat: (chatId: Id<"chats">) => void
  chatsRetryKey: number
  onRetryChats: () => void
}) {
  const listState = listChromeState(
    convexAuthLoading,
    isAuthenticated,
    chatsLoading,
    chatsEmpty,
  )

  return (
    <SidebarGroup className="py-1">
      <SidebarGroupLabel className="h-6 px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
        Chats
      </SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu className="gap-0.5">
          <SidebarListErrorBoundary
            kind="chats"
            resetKey={chatsRetryKey}
            onRetry={onRetryChats}
          >
            {listState !== "ready" ? (
              <SidebarListStatus
                state={listState}
                kind="chats"
                onRetry={onRetryChats}
              />
            ) : (
              chats.map((chat) => (
                <ChatsListRow
                  key={chat._id}
                  chat={chat}
                  isActive={focusedChatId === chat._id}
                  onSelect={() => onSelectChat(chat._id)}
                />
              ))
            )}
          </SidebarListErrorBoundary>
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}

function LibraryNoteRow({
  note,
  isActive,
  onSelect,
}: {
  note: Doc<"notes">
  isActive: boolean
  onSelect: () => void
}) {
  const title = note.title.trim() || "Untitled"

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        size="sm"
        isActive={isActive}
        onClick={onSelect}
        render={<button type="button" />}
        className="rounded-md px-2 [&_svg]:size-3.5"
      >
        <FileText />
        <span className="truncate">{title}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

function LibraryModeContent({
  convexAuthLoading,
  isAuthenticated,
  notes,
  notesLoading,
  notesEmpty,
  focusedNoteId,
  onSelectNote,
  notesRetryKey,
  onRetryNotes,
}: {
  convexAuthLoading: boolean
  isAuthenticated: boolean
  notes: Doc<"notes">[]
  notesLoading: boolean
  notesEmpty: boolean
  focusedNoteId: Id<"notes"> | null
  onSelectNote: (noteId: Id<"notes">) => void
  notesRetryKey: number
  onRetryNotes: () => void
}) {
  const listState = listChromeState(
    convexAuthLoading,
    isAuthenticated,
    notesLoading,
    notesEmpty,
  )

  return (
    <SidebarGroup className="py-1">
      <SidebarGroupLabel className="h-6 px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
        Notes
      </SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu className="gap-0.5">
          <SidebarListErrorBoundary
            kind="notes"
            resetKey={notesRetryKey}
            onRetry={onRetryNotes}
          >
            {listState !== "ready" ? (
              <SidebarListStatus
                state={listState}
                kind="notes"
                onRetry={onRetryNotes}
              />
            ) : (
              notes.map((note) => (
                <LibraryNoteRow
                  key={note._id}
                  note={note}
                  isActive={focusedNoteId === note._id}
                  onSelect={() => onSelectNote(note._id)}
                />
              ))
            )}
          </SidebarListErrorBoundary>
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}

export function AppSidebar({
  mode,
  onModeChange,
  onCollapse,
  isAuthenticated,
  convexAuthLoading,
  notes,
  notesLoading,
  notesEmpty,
  focusedNoteId,
  onSelectNote,
  onCreateNote,
  createNotePending,
  notesRetryKey,
  onRetryNotes,
  chats,
  chatsLoading,
  chatsEmpty,
  focusedChatId,
  onSelectChat,
  onCreateChat,
  createChatPending,
  chatsRetryKey,
  onRetryChats,
  onOpenAskNoema,
  askNoemaDisabled = false,
  projects,
  archivedProjects,
  projectsLoading,
  focusedProjectId,
  onSelectProject,
  onCreateProject,
  createProjectPending,
  onMoveNote,
}: AppSidebarProps) {
  const { signOut } = useClerk()
  const navigate = useNavigate()

  async function handleSignOut() {
    await signOut({ redirectUrl: "/" })
    await navigate({ to: "/", replace: true })
  }
  function handleModeChange(value: string) {
    if (value === "home" || value === "chats" || value === "library") {
      onModeChange(value)
    }
  }

  return (
    <SidebarProvider className="flex h-full min-h-0 w-full">
      <Sidebar
        collapsible="none"
        className="h-full w-full border-0 bg-transparent text-xs"
      >
        <SidebarHeader className="gap-2 border-b px-2 py-2">
          <div className="flex items-center gap-0.5">
            <span className="min-w-0 flex-1 truncate px-1 text-xs font-medium tracking-tight">
              {WORKSPACE_NAME}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="relative size-7 shrink-0 text-muted-foreground"
              aria-label="Notifications"
            >
              <Bell className="size-3.5" />
              <Badge
                variant="secondary"
                className="pointer-events-none absolute -top-0.5 -right-0.5 size-3.5 justify-center rounded-full p-0 text-[9px] leading-none"
              >
                2
              </Badge>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="size-7 shrink-0 text-muted-foreground data-popup-open:bg-muted/60"
                    aria-label="New"
                  />
                }
              >
                <Plus className="size-3.5" />
              </DropdownMenuTrigger>
              <ShellDropdownMenuContent align="end" side="bottom" sideOffset={6}>
                <ShellDropdownMenuItem
                  disabled={createNotePending}
                  onClick={() => onCreateNote()}
                >
                  {createNotePending ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <FileText className="size-3.5" aria-hidden />
                  )}
                  {createNotePending ? "Creating…" : "New Note"}
                </ShellDropdownMenuItem>
                <ShellDropdownMenuItem
                  disabled={createChatPending}
                  onClick={() => onCreateChat()}
                >
                  {createChatPending ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <MessageSquare className="size-3.5" aria-hidden />
                  )}
                  {createChatPending ? "Creating…" : "New Chat"}
                </ShellDropdownMenuItem>
              </ShellDropdownMenuContent>
            </DropdownMenu>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="size-7 shrink-0 text-muted-foreground"
              onClick={onCollapse}
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="size-3.5" />
            </Button>
          </div>

          <Tabs value={mode} onValueChange={handleModeChange}>
            <TabsList className="grid h-7 w-full grid-cols-3 p-0.5">
              <TabsTrigger value="home" className="gap-1 px-1.5 text-xs">
                <Home className="size-3" />
                Home
              </TabsTrigger>
              <TabsTrigger value="chats" className="gap-1 px-1.5 text-xs">
                <MessageSquare className="size-3" />
                Chats
              </TabsTrigger>
              <TabsTrigger
                value="library"
                className="gap-1 px-1.5 text-xs"
              >
                <BookOpen className="size-3" />
                Library
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <SidebarMenu className="gap-0.5">
            <SidebarMenuItem>
              <SidebarMenuButton
                size="sm"
                render={<button type="button" />}
                className="rounded-md px-2 text-muted-foreground [&_svg]:size-3.5"
              >
                <Search />
                <span>Search</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                size="sm"
                isActive={false}
                disabled={askNoemaDisabled}
                onClick={() => onOpenAskNoema()}
                render={<button type="button" />}
                className="rounded-md px-2 [&_svg]:size-3.5"
              >
                <Sparkles className="text-violet-600 dark:text-violet-400" />
                <span>Ask Noema</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                size="sm"
                render={<button type="button" />}
                className="rounded-md px-2 text-muted-foreground [&_svg]:size-3.5"
              >
                <Plus />
                <span>New tab</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent className="gap-0 px-1 py-1">
          {mode === "home" ? (
            <HomeModeContent
              convexAuthLoading={convexAuthLoading}
              isAuthenticated={isAuthenticated}
              projects={projects}
              archivedProjects={archivedProjects}
              projectsLoading={projectsLoading}
              focusedProjectId={focusedProjectId}
              onSelectProject={onSelectProject}
              onCreateProject={onCreateProject}
              createProjectPending={createProjectPending}
              onMoveNote={onMoveNote}
              notes={notes}
              notesLoading={notesLoading}
              notesEmpty={notesEmpty}
              chats={chats}
              chatsLoading={chatsLoading}
              chatsEmpty={chatsEmpty}
              focusedNoteId={focusedNoteId}
              focusedChatId={focusedChatId}
              onSelectNote={onSelectNote}
              onSelectChat={onSelectChat}
              notesRetryKey={notesRetryKey}
              chatsRetryKey={chatsRetryKey}
              onRetryNotes={onRetryNotes}
              onRetryChats={onRetryChats}
            />
          ) : null}
          {mode === "chats" ? (
            <ChatsModeContent
              convexAuthLoading={convexAuthLoading}
              isAuthenticated={isAuthenticated}
              chats={chats}
              chatsLoading={chatsLoading}
              chatsEmpty={chatsEmpty}
              focusedChatId={focusedChatId}
              onSelectChat={onSelectChat}
              chatsRetryKey={chatsRetryKey}
              onRetryChats={onRetryChats}
            />
          ) : null}
          {mode === "library" ? (
            <LibraryModeContent
              convexAuthLoading={convexAuthLoading}
              isAuthenticated={isAuthenticated}
              notes={notes}
              notesLoading={notesLoading}
              notesEmpty={notesEmpty}
              focusedNoteId={focusedNoteId}
              onSelectNote={onSelectNote}
              notesRetryKey={notesRetryKey}
              onRetryNotes={onRetryNotes}
            />
          ) : null}
        </SidebarContent>

        <SidebarFooter className="border-t px-1.5 py-1.5">
          <div className="flex items-center gap-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="size-7 text-muted-foreground"
              aria-label="Trash"
            >
              <Trash2 className="size-3.5" />
            </Button>
            <ModeToggle variant="ghost" />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="size-7 text-muted-foreground"
              aria-label="Sign out"
              onClick={() => {
                void handleSignOut()
              }}
            >
              <LogOut className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="ml-auto size-7 text-muted-foreground"
              aria-label="Settings"
            >
              <Settings className="size-3.5" />
            </Button>
          </div>
        </SidebarFooter>
      </Sidebar>
    </SidebarProvider>
  )
}