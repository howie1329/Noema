import { MemoryContext } from "./memory"
import { WorkspaceDots, WorkspaceName, useSession } from "./workspace-switcher"
import {
  Brain,
  ChevronRight,
  FileText,
  Folder,
  Loader2,
  MessageSquare,
  LogOut,
  Settings,
  PanelLeftClose,
  Plus,
} from "lucide-react"
import { useClerk } from "@clerk/tanstack-react-start"
import { useNavigate } from "@tanstack/react-router"
import { useContext, useEffect, useRef, useState } from "react"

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

import { PreferencesContext } from "./preferences"
import { DropdownMenuSeparator } from "@workspace/ui/components/dropdown-menu"
import { SidebarSection } from "./sidebar-section"
import { ShortcutRows, type PinActions } from "./sidebar-shortcuts"
import type { SearchHit } from "./workspace-header"
import { FileTree } from "@/components/shell/projects-tree"
import { SidebarListStatus } from "@/components/shell/sidebar-list-status"
import type { SidebarMovePatch } from "@/lib/sidebar-project-tree"

import type { Doc, Id } from "@convex/_generated/dataModel"

import "./workspace-sidebar.css"

type AppSidebarProps = {
  beforeSwitch: () => Promise<void>
  beforeDelete: () => Promise<boolean>
  onHome?: () => void
  onSettings: () => void
  searchTrigger: React.ReactNode
  onToggleSidebar: () => void
  account: string
  actions: PinActions
  recent: SearchHit[]
  onOpenItem: (item: SearchHit) => void
  isDraftingFolder: boolean
  setIsDraftingFolder: (drafting: boolean) => void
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
  historyControls: React.ReactNode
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
  listLoading: boolean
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
        className="nav-row rounded-md px-2 leading-tight data-active:font-normal [&_svg]:size-3.5"
      >
        <Folder />
        <span className="truncate">
          {project.name.trim() || "Untitled folder"}
        </span>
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
      <div className="flex nav-row items-center gap-2 rounded-md border border-border bg-transparent px-2 focus-within:border-ring focus-within:ring-2 focus-within:ring-sidebar-ring">
        <Folder className="size-3.5 shrink-0 text-muted-foreground" />
        <input
          ref={inputRef}
          value={value}
          disabled={disabled}
          aria-label="New folder name"
          placeholder="Folder name"
          className="min-w-0 flex-1 bg-transparent leading-tight outline-none placeholder:text-xs placeholder:text-muted-foreground disabled:opacity-50"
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
  beforeSwitch,
  beforeDelete,
  onHome,
  onSettings,
  searchTrigger,
  onToggleSidebar,
  account,
  actions,
  recent,
  onOpenItem,
  isDraftingFolder,
  setIsDraftingFolder,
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
  historyControls,
  projects,
  archivedProjects,
  projectsLoading,
  focusedProjectId,
  onSelectProject,
  onCreateProject,
  createProjectPending,
  onMove,
}: AppSidebarProps) {
  const openMemory = useContext(MemoryContext)
  const session = useSession()
  const { signOut, user } = useClerk()
  const [showAll, setShowAll] = useState(false)
  const { recent: limit } = useContext(PreferencesContext)
  useEffect(() => setShowAll(false), [limit])
  const name = user?.firstName || user?.username || "Account"
  const initials = (name[0] + (user?.lastName?.[0] ?? "")).toUpperCase()
  const activeId = focusedChatId ?? focusedNoteId ?? focusedProjectId
  const navigate = useNavigate()
  const projectsState = listChromeState(
    convexAuthLoading,
    isAuthenticated,
    projectsLoading
  )

  async function handleSignOut() {
    await signOut({ redirectUrl: "/" })
    await navigate({ to: "/", replace: true })
  }

  return (
    <SidebarProvider className="flex h-full min-h-0 w-full">
      <Sidebar
        collapsible="none"
        className="workspace-sidebar h-full w-full border-0 leading-tight"
      >
        <SidebarHeader className="gap-0 p-0">
          <div className="flex h-12 shrink-0 items-center gap-1 px-2">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Collapse sidebar"
              aria-expanded={true}
              onClick={onToggleSidebar}
            >
              <PanelLeftClose />
            </Button>
            <div className="ml-auto flex items-center">{historyControls}</div>
          </div>
          <div className="flex flex-col gap-0.5 px-2">
            <div className="flex items-center">
              <button
                type="button"
                className="sidebar-action flex-1"
                disabled={!isAuthenticated || createChatPending}
                onClick={onCreateChat}
              >
                {createChatPending ? (
                  <Loader2 className="motion-safe:animate-spin" />
                ) : (
                  <MessageSquare />
                )}{" "}
                New chat
              </button>
              {searchTrigger}
            </div>
            <button
              type="button"
              className="sidebar-action"
              disabled={!isAuthenticated || createNotePending}
              onClick={onCreateNote}
            >
              {createNotePending ? (
                <Loader2 className="motion-safe:animate-spin" />
              ) : (
                <FileText />
              )}{" "}
              New note
            </button>
          </div>
        </SidebarHeader>

        <SidebarContent
          data-direction={session?.active ? session.direction : undefined}
          className="gap-5 px-2 py-4"
        >
          <WorkspaceName beforeDelete={beforeDelete} />
          {actions.pins.length > 0 && (
            <SidebarSection account={account} label="Pinned">
              <ShortcutRows
                items={actions.pins}
                actions={actions}
                activeId={activeId}
                onSelect={onOpenItem}
              />
            </SidebarSection>
          )}
          <SidebarSection
            account={account}
            label="Workspace"
            onOpen={onHome}
            expand={isDraftingFolder}
            action={
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="New folder"
                disabled={
                  createProjectPending ||
                  isDraftingFolder ||
                  projectsState !== "ready"
                }
                onClick={() => setIsDraftingFolder(true)}
              >
                <Plus className="size-4" />
              </Button>
            }
          >
            {isDraftingFolder ? (
              <SidebarMenu className="gap-1">
                <ProjectDraftRow
                  disabled={createProjectPending}
                  onCancel={() => setIsDraftingFolder(false)}
                  onCommit={async (folderName) => {
                    await onCreateProject(folderName)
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
                account={account}
                actions={actions}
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
                <CollapsibleTrigger className="flex nav-row w-full items-center gap-1 px-2 leading-tight text-muted-foreground hover:text-foreground [&[data-panel-open]_svg]:rotate-90">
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
          </SidebarSection>
          {limit > 0 && recent.length > 0 && (
            <SidebarSection account={account} label="Recent">
              <ShortcutRows
                items={showAll ? recent : recent.slice(0, limit)}
                actions={actions}
                activeId={activeId}
                onSelect={onOpenItem}
              />
              {recent.length > limit && (
                <button
                  type="button"
                  aria-expanded={showAll}
                  className="sidebar-action w-full text-muted-foreground"
                  onClick={() => setShowAll(!showAll)}
                >
                  {showAll ? "Show less" : "Show more"}
                </button>
              )}
            </SidebarSection>
          )}
        </SidebarContent>
        <WorkspaceDots beforeSwitch={beforeSwitch} />
        <SidebarFooter className="flex-row justify-end p-2">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  type="button"
                  className="flex size-8 items-center justify-center rounded-full hover:bg-sidebar-accent"
                  aria-label="Account menu"
                />
              }
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-sidebar-accent text-xs font-medium">
                {initials}
              </span>
            </DropdownMenuTrigger>
            <ShellDropdownMenuContent align="end" side="top" className="w-48">
              <div className="px-2 py-1 text-xs text-muted-foreground">
                <div className="mb-2 truncate text-foreground">{name}</div>
              </div>
              <ShellDropdownMenuItem
                disabled={!account}
                onClick={() => openMemory(null)}
              >
                <Brain /> Personal Memory
              </ShellDropdownMenuItem>
              <ShellDropdownMenuItem onClick={onSettings} disabled={!account}>
                <Settings /> Settings{" "}
                <span className="ml-auto text-muted-foreground">⌘ ,</span>
              </ShellDropdownMenuItem>
              <DropdownMenuSeparator />
              <ShellDropdownMenuItem onClick={() => void handleSignOut()}>
                <LogOut />
                Sign out
              </ShellDropdownMenuItem>
            </ShellDropdownMenuContent>
          </DropdownMenu>
        </SidebarFooter>
      </Sidebar>
    </SidebarProvider>
  )
}
