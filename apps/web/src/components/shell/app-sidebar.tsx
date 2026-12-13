import {
  Bell,
  ChevronRight,
  FileText,
  Folder,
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

import { ModeToggle } from "@/components/mode-toggle"
import { FileTree } from "@/components/shell/projects-tree"
import { SidebarListStatus } from "@/components/shell/sidebar-list-status"
import type { SidebarMovePatch } from "@/lib/sidebar-project-tree"

import type { Doc, Id } from "@convex/_generated/dataModel"

import { WORKSPACE_NAME } from "@/lib/shell-fixtures"

type AppSidebarProps = {
  onCollapse: () => void
  isAuthenticated: boolean
  convexAuthLoading: boolean
  focusedNoteId: Id<"notes"> | null
  onSelectNote: (noteId: Id<"notes">) => void
  onCreateNote: () => void
  createNotePending: boolean
  focusedChatId: Id<"chats"> | null
  onSelectChat: (chatId: Id<"chats">) => void
  onCreateChat: () => void
  createChatPending: boolean
  onOpenAskNoema: () => void
  askNoemaDisabled?: boolean
  projects: Doc<"projects">[]
  archivedProjects: Doc<"projects">[]
  projectsLoading: boolean
  focusedProjectId: Id<"projects"> | null
  onSelectProject: (projectId: Id<"projects">) => void
  onCreateProject: (name: string) => Promise<void>
  createProjectPending: boolean
  onMove?: (patch: SidebarMovePatch) => Promise<void>
}

type ListChromeState = "signed-out" | "loading" | "empty" | "ready"

function listChromeState(
  convexAuthLoading: boolean,
  isAuthenticated: boolean,
  listLoading: boolean,
): ListChromeState {
  if (convexAuthLoading) return "loading"
  if (!isAuthenticated) return "signed-out"
  if (listLoading) return "loading"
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
        className="h-8 rounded-md px-2 text-sm leading-tight data-active:font-normal [&_svg]:size-3.5"
      >
        <Folder />
        <span className="truncate">{project.name.trim() || "Untitled folder"}</span>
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
      <div className="flex h-8 items-center gap-2 rounded-md border border-border bg-transparent px-2 focus-within:border-ring focus-within:ring-2 focus-within:ring-sidebar-ring">
        <Folder className="size-3.5 shrink-0 text-muted-foreground" />
        <input
          ref={inputRef}
          value={value}
          disabled={disabled}
          aria-label="New folder name"
          placeholder="Folder name"
          className="min-w-0 flex-1 bg-transparent text-sm leading-tight outline-none placeholder:text-xs placeholder:text-muted-foreground disabled:opacity-50"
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

export function AppSidebar({
  onCollapse,
  isAuthenticated,
  convexAuthLoading,
  focusedNoteId,
  onSelectNote,
  onCreateNote,
  createNotePending,
  focusedChatId,
  onSelectChat,
  onCreateChat,
  createChatPending,
  onOpenAskNoema,
  askNoemaDisabled = false,
  projects,
  archivedProjects,
  projectsLoading,
  focusedProjectId,
  onSelectProject,
  onCreateProject,
  createProjectPending,
  onMove,
}: AppSidebarProps) {
  const { signOut } = useClerk()
  const navigate = useNavigate()
  const [isDraftingFolder, setIsDraftingFolder] = useState(false)
  const projectsState = listChromeState(
    convexAuthLoading,
    isAuthenticated,
    projectsLoading,
  )

  async function handleSignOut() {
    await signOut({ redirectUrl: "/" })
    await navigate({ to: "/", replace: true })
  }

  return (
    <SidebarProvider className="flex h-full min-h-0 w-full">
      <Sidebar
        collapsible="none"
        className="h-full w-full border-0 bg-transparent text-sm leading-tight"
      >
        <SidebarHeader className="gap-2 border-b px-2 py-2">
          <div className="flex items-center gap-1">
            <span className="min-w-0 flex-1 truncate px-1 text-sm leading-tight font-medium">
              {WORKSPACE_NAME}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="size-7 shrink-0 text-muted-foreground"
              aria-label="Notifications"
            >
              <Bell className="size-3.5" />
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
                  {createNotePending ? "Creating…" : "New note"}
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
                  {createChatPending ? "Creating…" : "New chat"}
                </ShellDropdownMenuItem>
                <ShellDropdownMenuItem
                  disabled={
                    createProjectPending ||
                    !isAuthenticated ||
                    isDraftingFolder ||
                    projectsState !== "ready"
                  }
                  onClick={() => setIsDraftingFolder(true)}
                >
                  {createProjectPending ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Folder className="size-3.5" aria-hidden />
                  )}
                  New folder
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

          <div className="flex flex-col gap-1">
            <label className="flex h-8 items-center gap-2 rounded-md border border-border px-2 text-muted-foreground focus-within:border-ring focus-within:ring-2 focus-within:ring-sidebar-ring">
              <Search className="size-3.5 shrink-0" aria-hidden />
              <input
                type="text"
                readOnly
                aria-label="Search"
                placeholder="Search"
                className="min-w-0 flex-1 cursor-text bg-transparent text-sm leading-tight text-foreground outline-none placeholder:text-muted-foreground"
              />
            </label>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  size="sm"
                  isActive={false}
                  disabled={askNoemaDisabled}
                  onClick={() => onOpenAskNoema()}
                  render={<button type="button" />}
                  className="rounded-md px-2 text-sm leading-tight data-active:font-normal [&_svg]:size-3.5"
                >
                  <Sparkles className="text-violet-600 dark:text-violet-400" />
                  <span>Ask Noema</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </div>
        </SidebarHeader>

        <SidebarContent className="gap-0 px-1 py-1">
          {isDraftingFolder ? (
            <SidebarMenu className="gap-1">
              <ProjectDraftRow
                disabled={createProjectPending}
                onCancel={() => setIsDraftingFolder(false)}
                onCommit={async (name) => {
                  await onCreateProject(name)
                  setIsDraftingFolder(false)
                }}
              />
            </SidebarMenu>
          ) : null}
          {projectsState === "signed-out" || projectsState === "loading" ? (
            <SidebarMenu className="gap-1">
              <SidebarListStatus
                state={projectsState}
                kind="notes"
                onRetry={() => undefined}
              />
            </SidebarMenu>
          ) : (
            <FileTree
              projects={projects}
              focusedProjectId={focusedProjectId}
              focusedNoteId={focusedNoteId}
              focusedChatId={focusedChatId}
              onSelectProject={onSelectProject}
              onSelectNote={onSelectNote}
              onSelectChat={onSelectChat}
              onMove={onMove}
            />
          )}

          {archivedProjects.length > 0 ? (
            <Collapsible defaultOpen={false} className="px-1 py-1">
              <CollapsibleTrigger className="flex h-8 w-full items-center gap-1 px-2 text-sm leading-tight text-muted-foreground hover:text-foreground [&[data-panel-open]_svg]:rotate-90">
                <ChevronRight className="size-3.5 transition-transform" />
                Archived
              </CollapsibleTrigger>
              <CollapsibleContent>
                <SidebarMenu className="mt-1 gap-1">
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
        </SidebarContent>

        <SidebarFooter className="border-t px-2 py-2">
          <div className="flex items-center gap-1">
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
