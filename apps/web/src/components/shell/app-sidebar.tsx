import {
  Bot,
  Files,
  Inbox,
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  Loader2,
  MessageSquare,
  LogOut,
  PanelLeftClose,
  Plus,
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

import { useTheme } from "@/components/theme-provider"
import {
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@workspace/ui/components/dropdown-menu"
import { SidebarSection } from "./sidebar-section"
import { ShortcutRows, type PinActions } from "./sidebar-shortcuts"
import type { SearchHit } from "./workspace-header"
import { FileTree } from "@/components/shell/projects-tree"
import { SidebarListStatus } from "@/components/shell/sidebar-list-status"
import type { SidebarMovePatch } from "@/lib/sidebar-project-tree"

import type { Doc, Id } from "@convex/_generated/dataModel"

import { WORKSPACE_NAME } from "@/lib/shell-fixtures"

type AppSidebarProps = {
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

function Preview({ icon: Icon, label }: { icon: typeof Bot; label: string }) {
  return (
    <button
      type="button"
      disabled
      className="flex h-8 w-full items-center gap-2 px-2 text-sm text-muted-foreground"
    >
      <Icon className="size-4" />
      {label}
      <span className="ml-auto text-xs">Soon</span>
    </button>
  )
}

export function AppSidebar({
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
  const { signOut, user } = useClerk()
  const { theme, setTheme } = useTheme()
  const name = user?.firstName || user?.username || "Account"
  const initials = (name[0] + (user?.lastName?.[0] ?? "")).toUpperCase()
  const activeId = focusedChatId ?? focusedNoteId ?? focusedProjectId
  const navigate = useNavigate()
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
        <SidebarHeader className="gap-2 p-0">
          <div className="flex h-[46px] shrink-0 items-center gap-1 border-b border-border/60 px-2">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Collapse sidebar"
              aria-expanded={true}
              onClick={onToggleSidebar}
            >
              <PanelLeftClose />
            </Button>
            <span className="min-w-0 flex-1 truncate text-[15px] leading-tight font-semibold">
              {WORKSPACE_NAME}
            </span>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 gap-1 px-2 text-sm hover:bg-sidebar-accent"
                    aria-label="New"
                  />
                }
              >
                <Plus className="size-4" /> New
              </DropdownMenuTrigger>
              <ShellDropdownMenuContent
                align="end"
                side="bottom"
                sideOffset={6}
              >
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
          </div>
          <div className="flex flex-col gap-1 px-2">
            {searchTrigger}
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  size="sm"
                  isActive={false}
                  disabled={askNoemaDisabled}
                  onClick={() => onOpenAskNoema()}
                  render={<button type="button" />}
                  className="h-8 rounded-md px-2 text-sm leading-tight [&_svg]:size-4"
                >
                  <Sparkles className="text-ai-accent" />
                  <span>Ask Noema</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
            <Preview label="Inbox" icon={Inbox} />
          </div>
        </SidebarHeader>

        <SidebarContent className="gap-5 px-2 py-5">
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
          {recent.length > 0 && (
            <SidebarSection account={account} label="Recent">
              <ShortcutRows
                items={recent}
                actions={actions}
                activeId={activeId}
                onSelect={onOpenItem}
              />
            </SidebarSection>
          )}
          <SidebarSection
            account={account}
            label="Workspace"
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
          </SidebarSection>
        </SidebarContent>
        <SidebarFooter className="gap-0 border-t border-border/60 px-2 py-2">
          <Preview icon={Files} label="Vault" />
          <Preview icon={Bot} label="Agents" />
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  type="button"
                  className="mt-2 flex h-9 items-center gap-2 rounded-md px-2 text-sm hover:bg-sidebar-accent"
                  aria-label="Account menu"
                />
              }
            >
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                {initials}
              </span>
              <span className="truncate">{name}</span>
              <ChevronDown className="ml-auto size-4 text-muted-foreground" />
            </DropdownMenuTrigger>
            <ShellDropdownMenuContent align="start" side="top" className="w-48">
              <div className="px-2 py-1 text-xs text-muted-foreground">
                Appearance
              </div>
              <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
                {["System", "Light", "Dark"].map((mode) => (
                  <DropdownMenuRadioItem
                    key={mode}
                    value={mode.toLowerCase()}
                    className="text-xs"
                  >
                    {mode}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <ShellDropdownMenuItem disabled>
                <Settings />
                Settings
              </ShellDropdownMenuItem>
              <ShellDropdownMenuItem disabled>
                <Trash2 />
                Trash
              </ShellDropdownMenuItem>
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
