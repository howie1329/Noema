"use client"

import { api } from "@convex/_generated/api"
import type { Doc, Id } from "@convex/_generated/dataModel"
import { createParts } from "@ui-sdk/react/primitive"
import { useSession } from "./workspace-switcher"
import { useWindowedRows } from "./use-windowed-rows"
import { usePaginatedQuery, useQuery } from "convex/react"
import { ChevronRight, FileText, Folder, MessageSquare } from "lucide-react"
import { Fragment, useCallback, useEffect, useMemo, useState } from "react"

import { ShellDropdownMenuItem } from "@/components/shell/shell-dropdown-menu"
import {
  projectsTree,
  type ProjectsTreeRowsChangeDetails,
} from "@/components/shell/projects-tree-primitive"
import {
  anchoredChatKey,
  applyMenuAssign,
  buildFileTree,
  chatKey,
  commitTreeMove,
  noteKey,
  parseTreeKey,
  projectKey,
  showAllKey,
  TREE_CHILD_CAP,
  type SidebarMoveItem,
  type SidebarMovePatch,
  type TreeRow,
} from "@/lib/sidebar-project-tree"
import { ItemMenu, type PinActions } from "./sidebar-shortcuts"
import type { SearchHit } from "./workspace-header"
import { toastConvexError } from "@/lib/toast-convex-error"
import { cn } from "@workspace/ui/lib/utils"

const EXPANDED_STORAGE_KEY = "noema-sidebar-expanded-projects"

const parts = createParts(projectsTree, {
  root: "div",
  row: "div",
  indicator: "button",
})

const rowClassName =
  "flex nav-row w-full items-center gap-2 overflow-hidden rounded-md pl-1 pr-1 text-left leading-tight outline-hidden hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring data-active:bg-sidebar-accent data-active:text-sidebar-accent-foreground data-moving:opacity-80 [&_svg]:size-4 [&_svg]:text-muted-foreground [&_svg]:shrink-0"

type FolderChildren = {
  notes: Doc<"notes">[]
  chats: Doc<"chats">[]
}

function readExpandedProjectIds(key: string): string[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed)
      ? parsed.filter((value) => typeof value === "string")
      : []
  } catch {
    return []
  }
}

function rowsSignature(rows: TreeRow[]): string {
  return rows.map((row) => `${row.key}:${row.depth}`).join("|")
}

function ExpandedFolderChildren({
  projectId,
  onChildren,
}: {
  projectId: Id<"projects">
  onChildren: (
    projectId: Id<"projects">,
    children: FolderChildren | undefined
  ) => void
}) {
  const notes = useQuery(api.notes.listByProject, {
    projectId,
    limit: TREE_CHILD_CAP + 1,
  })
  const chats = useQuery(api.chats.listByProject, {
    projectId,
    limit: TREE_CHILD_CAP + 1,
  })

  useEffect(() => {
    if (notes === undefined || chats === undefined) {
      onChildren(projectId, undefined)
      return
    }
    onChildren(projectId, { notes, chats })
    return () => onChildren(projectId, undefined)
  }, [chats, notes, onChildren, projectId])

  return null
}

function MoveActions({
  item,
  fromProjectId,
  projects,
  rows,
  onMove,
}: {
  item: SidebarMoveItem
  fromProjectId: string | null
  projects: Doc<"projects">[]
  rows: TreeRow[]
  onMove: (patch: SidebarMovePatch) => Promise<void>
}) {
  const destinations = projects.filter(
    (project) => project._id !== fromProjectId
  )
  if (!fromProjectId && destinations.length === 0) return null

  function moveTo(projectId: string | null) {
    const patch = applyMenuAssign(item, projectId, rows)
    void onMove(patch).catch((error) => {
      toastConvexError("Couldn't move item", error)
    })
  }

  return (
    <>
      {fromProjectId ? (
        <ShellDropdownMenuItem onClick={() => moveTo(null)}>
          Move outside folder
        </ShellDropdownMenuItem>
      ) : null}
      {destinations.map((project) => (
        <ShellDropdownMenuItem
          key={project._id}
          onClick={() => moveTo(project._id)}
        >
          Move to {project.name.trim() || "Untitled folder"}
        </ShellDropdownMenuItem>
      ))}
    </>
  )
}

export function FileTree({
  actions,
  account,
  projects: allProjects,
  focusedProjectId,
  focusedNoteId,
  focusedChatId,
  onSelectProject,
  onSelectNote,
  onSelectChat,
  onMove,
}: {
  account: string
  actions: PinActions
  projects: Doc<"projects">[]
  focusedProjectId: Id<"projects"> | null
  focusedNoteId: Id<"notes"> | null
  focusedChatId: Id<"chats"> | null
  onSelectProject: (projectId: Id<"projects">) => void
  onSelectNote: (noteId: Id<"notes">) => void
  onSelectChat: (chatId: Id<"chats">) => void
  onMove?: (patch: SidebarMovePatch) => Promise<void>
}) {
  const space = useSession()?.space
  const workspaceId = space?.backfill ? undefined : space?._id
  const page = usePaginatedQuery(
    api.workspaceItems.list,
    workspaceId ? { workspaceId } : "skip",
    { initialNumItems: 50 }
  )
  // A page of directly opened children can be entirely covered by a folder.
  useEffect(() => {
    if (page.status === "CanLoadMore" && !page.results.length) page.loadMore(50)
  }, [page])
  const hidden = useQuery(
    api.workspaceItems.exclusions,
    workspaceId ? { workspaceId } : "skip"
  )
  const excluded = useMemo(() => new Set(hidden), [hidden])
  const legacyNotes = useQuery(
    api.notes.listLoose,
    workspaceId ? "skip" : { limit: 50 }
  )
  const legacyChats = useQuery(
    api.chats.listLoose,
    workspaceId ? "skip" : { limit: 50 }
  )
  const {
    projects,
    looseNotes,
    looseChats,
    locations: folderLabels,
  } = useMemo(() => {
    const locations = new Map<string, string>()
    if (!workspaceId)
      return {
        projects: allProjects,
        looseNotes: legacyNotes,
        looseChats: legacyChats,
        locations,
      }
    const rows = page.results
    const order = new Map<string, number>()
    for (const row of rows) {
      if (row.kind === "folder") order.set(row._id, row.sidebarOrder)
      if (row.folder) locations.set(row._id, row.folder)
    }
    return {
      projects: allProjects
        .filter((p) => order.has(p._id))
        .map((p) => ({ ...p, sidebarOrder: order.get(p._id) })),
      looseNotes: rows.filter((r) => r.kind === "note"),
      looseChats: rows.filter((r) => r.kind === "chat"),
      locations,
    }
  }, [workspaceId, page.results, legacyNotes, legacyChats, allProjects])
  const storageKey = EXPANDED_STORAGE_KEY + ":" + account
  const [expandedIds, setExpandedIds] = useState<string[]>(() =>
    readExpandedProjectIds(storageKey)
  )
  const [childrenByProject, setChildrenByProject] = useState<
    Partial<Record<string, FolderChildren>>
  >({})
  const [draftRows, setDraftRows] = useState<TreeRow[] | null>(null)

  const onChildren = useCallback(
    (projectId: Id<"projects">, children: FolderChildren | undefined) => {
      setChildrenByProject((prev) => {
        if (children === undefined) {
          if (!(projectId in prev)) return prev
          const next = { ...prev }
          delete next[projectId]
          return next
        }
        return { ...prev, [projectId]: children }
      })
    },
    []
  )

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(expandedIds))
    } catch {
      // ignore quota / private mode
    }
  }, [expandedIds, storageKey])

  const counts = useMemo(() => {
    const map: Record<string, number> = {}
    for (const [key, children] of Object.entries(childrenByProject)) {
      if (children) map[key] = children.notes.length + children.chats.length
    }
    return map
  }, [childrenByProject])
  const notesByProject = useMemo(() => {
    const map: Partial<Record<string, Doc<"notes">[]>> = {}
    for (const [projectId, children] of Object.entries(childrenByProject)) {
      if (!children) continue
      map[projectId] = children.notes.filter((n) => !excluded.has(n._id))
    }
    return map
  }, [childrenByProject, excluded])

  const chatsByProject = useMemo(() => {
    const map: Partial<Record<string, Doc<"chats">[]>> = {}
    for (const [projectId, children] of Object.entries(childrenByProject)) {
      if (!children) continue
      map[projectId] = children.chats.filter((c) => !excluded.has(c._id))
    }
    return map
  }, [childrenByProject, excluded])

  const queryRows = useMemo(
    () =>
      buildFileTree({
        projects,
        looseNotes: looseNotes ?? [],
        looseChats: looseChats ?? [],
        notesByProject,
        chatsByProject,
        counts,
      }),
    [chatsByProject, counts, looseChats, looseNotes, notesByProject, projects]
  )

  useEffect(() => {
    if (!draftRows) return
    if (rowsSignature(draftRows) === rowsSignature(queryRows)) {
      setDraftRows(null)
    }
  }, [draftRows, queryRows])

  const rows = draftRows ?? queryRows
  const windowed = useWindowedRows(rows.length, true)
  const expandedKeys = expandedIds.map((id) => projectKey(id))

  const chatKeyById = useMemo(() => {
    const map = new Map<string, string>()
    for (const chat of looseChats ?? []) {
      map.set(
        chat._id,
        chat.noteId ? anchoredChatKey(chat.noteId, chat._id) : chatKey(chat._id)
      )
    }
    for (const chats of Object.values(chatsByProject)) {
      if (!chats) continue
      for (const chat of chats) {
        map.set(
          chat._id,
          chat.noteId
            ? anchoredChatKey(chat.noteId, chat._id)
            : chatKey(chat._id)
        )
      }
    }
    return map
  }, [chatsByProject, looseChats])

  const selectedKey = focusedChatId
    ? (chatKeyById.get(focusedChatId) ?? chatKey(focusedChatId))
    : focusedNoteId
      ? noteKey(focusedNoteId)
      : focusedProjectId
        ? projectKey(focusedProjectId)
        : null

  const labels = useMemo(() => {
    const map: Record<string, string> = {}
    for (const project of projects) {
      map[projectKey(project._id)] = project.name.trim() || "Untitled folder"
      map[showAllKey(project._id)] = "Show all"
    }
    for (const note of looseNotes ?? []) {
      map[noteKey(note._id)] = note.title.trim() || "Untitled"
    }
    for (const chat of looseChats ?? []) {
      const key = chat.noteId
        ? anchoredChatKey(chat.noteId, chat._id)
        : chatKey(chat._id)
      map[key] = chat.title.trim() || "Untitled chat"
    }
    for (const notes of Object.values(notesByProject)) {
      if (!notes) continue
      for (const note of notes) {
        map[noteKey(note._id)] = note.title.trim() || "Untitled"
      }
    }
    for (const chats of Object.values(chatsByProject)) {
      if (!chats) continue
      for (const chat of chats) {
        const key = chat.noteId
          ? anchoredChatKey(chat.noteId, chat._id)
          : chatKey(chat._id)
        map[key] = chat.title.trim() || "Untitled chat"
      }
    }
    return map
  }, [chatsByProject, looseChats, looseNotes, notesByProject, projects])

  function handleRowsChange(
    nextRows: TreeRow[],
    details: ProjectsTreeRowsChangeDetails
  ) {
    const key = details.key
    if (!key) {
      details.cancel()
      return
    }
    const committed = commitTreeMove(key, nextRows)
    if (!committed) {
      details.cancel()
      return
    }
    setDraftRows(committed.rows)
    if (committed.patch.projectId) {
      const projectId = committed.patch.projectId
      setExpandedIds((ids) =>
        ids.includes(projectId) ? ids : [...ids, projectId]
      )
    }
    if (!onMove) return
    void onMove({
      ...committed.patch,
      fromFolder: !!parentProjectIdOf(key, rows),
    })
      .finally(() => setDraftRows(null))
      .catch((error) => {
        setDraftRows(null)
        toastConvexError("Couldn't move item", error)
      })
  }

  function handleActivate(key: string) {
    const parsed = parseTreeKey(key)
    if (!parsed) return
    if (parsed.kind === "project" || parsed.kind === "show-all") {
      onSelectProject(parsed.id as Id<"projects">)
      return
    }
    if (parsed.kind === "note") {
      onSelectNote(parsed.id as Id<"notes">)
      return
    }
    onSelectChat(parsed.id as Id<"chats">)
  }

  return (
    <>
      {expandedIds
        .filter((id) => projects.some((p) => p._id === id))
        .map((projectId) => (
          <ExpandedFolderChildren
            key={projectId}
            projectId={projectId as Id<"projects">}
            onChildren={onChildren}
          />
        ))}
      {workspaceId && page.status === "LoadingFirstPage" && (
        <p className="px-2 text-muted-foreground">Loading…</p>
      )}
      {(!workspaceId || page.status === "Exhausted") &&
      looseNotes !== undefined &&
      looseChats !== undefined &&
      rows.length === 0 ? (
        <p className="px-2 py-1.5 text-xs text-muted-foreground">
          Create a note, chat, or folder to get started.
        </p>
      ) : null}
      <div {...windowed.props}>
        <parts.Root
          aria-label="Workspace"
          className="flex flex-col"
          rows={rows}
          onRowsChange={handleRowsChange}
          expandedKeys={expandedKeys}
          onExpandedKeysChange={(keys) => {
            setExpandedIds(
              keys.flatMap((key) => {
                const parsed = parseTreeKey(key)
                return parsed?.kind === "project" ? [parsed.id] : []
              })
            )
          }}
          selectedKey={selectedKey ?? ""}
          labels={labels}
          onActivate={handleActivate}
        >
          {windowed.indices.map((i, k) => {
            const row = rows[i]
            const position = {
              "data-index": i,
              style: { marginTop: windowed.gaps[k], marginBottom: 2 },
            }
            const parsed = parseTreeKey(row.key)
            if (!parsed) return null
            const indent = row.depth > 0

            if (parsed.kind === "project") {
              const project = projects.find((item) => item._id === parsed.id)
              if (!project) return null

              const expanded = expandedIds.includes(parsed.id)
              const children = childrenByProject[parsed.id]
              const loaded = children !== undefined
              const empty =
                loaded &&
                children.notes.length === 0 &&
                children.chats.length === 0
              return (
                <Fragment key={row.key}>
                  <parts.Row
                    {...position}
                    value={row.key}
                    className={cn(rowClassName, "group")}
                  >
                    <parts.Indicator
                      value={row.key}
                      className="flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    >
                      <ChevronRight
                        className={cn(
                          "size-3.5 transition-transform",
                          expanded && "rotate-90"
                        )}
                        aria-hidden
                      />
                    </parts.Indicator>
                    <Folder />
                    <span
                      title={project.name}
                      className="min-w-0 flex-1 truncate"
                    >
                      {project.name.trim() || "Untitled folder"}
                    </span>
                    <ItemMenu
                      actions={actions}
                      id={project._id}
                      label={project.name}
                    />
                  </parts.Row>
                  {rows.length <= 80 && expanded && !loaded ? (
                    <p className="px-2 py-1 ps-8 text-xs text-muted-foreground">
                      Loading…
                    </p>
                  ) : null}
                  {rows.length <= 80 && expanded && empty ? (
                    <p className="px-2 py-1 ps-8 text-xs text-muted-foreground">
                      Empty
                    </p>
                  ) : null}
                </Fragment>
              )
            }

            if (parsed.kind === "show-all") {
              return (
                <parts.Row
                  {...position}
                  key={row.key}
                  value={row.key}
                  className={cn(rowClassName, "ps-8 text-muted-foreground")}
                >
                  <span className="min-w-0 flex-1 truncate">Show all</span>
                </parts.Row>
              )
            }

            const label = labels[row.key] ?? "Untitled"
            const parentId = parentProjectIdOf(row.key, rows)
            const movable = parsed.kind === "note" || parsed.kind === "chat"
            const moveItem: SidebarMoveItem | null =
              parsed.kind === "note"
                ? { kind: "note", noteId: parsed.id }
                : parsed.kind === "chat"
                  ? { kind: "chat", chatId: parsed.id }
                  : null

            return (
              <parts.Row
                {...position}
                key={row.key}
                value={row.key}
                className={cn(rowClassName, "group", indent ? "pl-12" : "pl-8")}
              >
                {parsed.kind === "note" ? <FileText /> : <MessageSquare />}
                <span title={label} className="min-w-0 flex-1 truncate">
                  {label}
                </span>
                {!indent && folderLabels.has(parsed.id) && (
                  <span
                    className="max-w-[35%] truncate text-xs text-muted-foreground"
                    title={folderLabels.get(parsed.id)}
                  >
                    {folderLabels.get(parsed.id)}
                  </span>
                )}
                <ItemMenu
                  actions={actions}
                  id={parsed.id as SearchHit["id"]}
                  label={label}
                >
                  {movable && moveItem && onMove ? (
                    <MoveActions
                      item={moveItem}
                      fromProjectId={parentId}
                      projects={projects}
                      rows={rows}
                      onMove={onMove}
                    />
                  ) : null}
                </ItemMenu>
              </parts.Row>
            )
          })}
        </parts.Root>
        {windowed.bottom > 0 && (
          <div aria-hidden style={{ height: windowed.bottom }} />
        )}
      </div>
      {workspaceId &&
        (page.status === "CanLoadMore" || page.status === "LoadingMore") && (
          <button
            className="nav-row w-full rounded-md px-3 text-left text-muted-foreground"
            disabled={page.status === "LoadingMore"}
            onClick={() => page.loadMore(50)}
          >
            {page.status === "LoadingMore" ? "Loading…" : "Show more"}
          </button>
        )}
    </>
  )
}

function parentProjectIdOf(key: string, rows: TreeRow[]): string | null {
  const index = rows.findIndex((row) => row.key === key)
  if (index < 0 || rows[index].depth === 0) return null
  for (let cursor = index; cursor >= 0; cursor -= 1) {
    const row = rows[cursor]
    const parsed = parseTreeKey(row.key)
    if (parsed?.kind === "project" && row.depth === 0) return parsed.id
  }
  return null
}
