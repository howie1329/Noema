"use client"

import { api } from "@convex/_generated/api"
import type { Doc, Id } from "@convex/_generated/dataModel"
import { createParts } from "@ui-sdk/react/primitive"
import { useQuery } from "convex/react"
import {
  ChevronRight,
  FileText,
  Folder,
  MessageSquare,
  MoreHorizontal,
} from "lucide-react"
import { Fragment, useCallback, useEffect, useMemo, useState } from "react"

import {
  DropdownMenu,
  DropdownMenuTrigger,
  ShellDropdownMenuContent,
  ShellDropdownMenuItem,
} from "@/components/shell/shell-dropdown-menu"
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
import { toastConvexError } from "@/lib/toast-convex-error"
import { cn } from "@workspace/ui/lib/utils"

const EXPANDED_STORAGE_KEY = "noema-sidebar-expanded-projects"

const parts = createParts(projectsTree, {
  root: "div",
  row: "div",
  indicator: "button",
})

const rowClassName =
  "flex h-7 w-full items-center gap-1 overflow-hidden rounded-md px-2 text-left text-xs outline-hidden hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring data-active:bg-sidebar-accent data-active:font-medium data-active:text-sidebar-accent-foreground data-moving:opacity-80 [&_svg]:size-3.5 [&_svg]:shrink-0"

type FolderChildren = {
  notes: Doc<"notes">[]
  chats: Doc<"chats">[]
}

function readExpandedProjectIds(): string[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(EXPANDED_STORAGE_KEY)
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
    children: FolderChildren | undefined,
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

function ItemMoveMenu({
  item,
  label,
  fromProjectId,
  projects,
  rows,
  onMove,
}: {
  item: SidebarMoveItem
  label: string
  fromProjectId: string | null
  projects: Doc<"projects">[]
  rows: TreeRow[]
  onMove: (patch: SidebarMovePatch) => Promise<void>
}) {
  const destinations = projects.filter((project) => project._id !== fromProjectId)
  if (!fromProjectId && destinations.length === 0) return null

  function moveTo(projectId: string | null) {
    const patch = applyMenuAssign(item, projectId, rows)
    void onMove(patch).catch((error) => {
      toastConvexError("Couldn't move item", error)
    })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className="ml-auto size-5 shrink-0 rounded-sm text-muted-foreground opacity-100 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100"
            aria-label={`Move ${label}`}
            onPointerDown={(event) => {
              event.stopPropagation()
            }}
            onClick={(event) => event.stopPropagation()}
          />
        }
      >
        <MoreHorizontal className="size-3.5" />
      </DropdownMenuTrigger>
      <ShellDropdownMenuContent align="end" side="bottom" sideOffset={4}>
        {fromProjectId ? (
          <ShellDropdownMenuItem onClick={() => moveTo(null)}>
            Loose
          </ShellDropdownMenuItem>
        ) : null}
        {destinations.map((project) => (
          <ShellDropdownMenuItem
            key={project._id}
            onClick={() => moveTo(project._id)}
          >
            {project.name.trim() || "Untitled folder"}
          </ShellDropdownMenuItem>
        ))}
      </ShellDropdownMenuContent>
    </DropdownMenu>
  )
}

export function FileTree({
  projects,
  focusedProjectId,
  focusedNoteId,
  focusedChatId,
  onSelectProject,
  onSelectNote,
  onSelectChat,
  onMove,
}: {
  projects: Doc<"projects">[]
  focusedProjectId: Id<"projects"> | null
  focusedNoteId: Id<"notes"> | null
  focusedChatId: Id<"chats"> | null
  onSelectProject: (projectId: Id<"projects">) => void
  onSelectNote: (noteId: Id<"notes">) => void
  onSelectChat: (chatId: Id<"chats">) => void
  onMove?: (patch: SidebarMovePatch) => Promise<void>
}) {
  const countRows = useQuery(api.notes.countsByProject, {})
  const looseNotes = useQuery(api.notes.listLoose, { limit: 50 })
  const looseChats = useQuery(api.chats.listLoose, { limit: 50 })
  const [expandedIds, setExpandedIds] = useState<string[]>(readExpandedProjectIds)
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
    [],
  )

  useEffect(() => {
    try {
      window.localStorage.setItem(
        EXPANDED_STORAGE_KEY,
        JSON.stringify(expandedIds),
      )
    } catch {
      // ignore quota / private mode
    }
  }, [expandedIds])

  const counts = useMemo(() => {
    const map: Record<string, number> = {}
    for (const row of countRows ?? []) {
      map[row.projectId] = row.count
    }
    return map
  }, [countRows])

  const notesByProject = useMemo(() => {
    const map: Partial<Record<string, Doc<"notes">[]>> = {}
    for (const [projectId, children] of Object.entries(childrenByProject)) {
      if (!children) continue
      map[projectId] = children.notes
    }
    return map
  }, [childrenByProject])

  const chatsByProject = useMemo(() => {
    const map: Partial<Record<string, Doc<"chats">[]>> = {}
    for (const [projectId, children] of Object.entries(childrenByProject)) {
      if (!children) continue
      map[projectId] = children.chats
    }
    return map
  }, [childrenByProject])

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
    [chatsByProject, counts, looseChats, looseNotes, notesByProject, projects],
  )

  useEffect(() => {
    if (!draftRows) return
    if (rowsSignature(draftRows) === rowsSignature(queryRows)) {
      setDraftRows(null)
    }
  }, [draftRows, queryRows])

  const rows = draftRows ?? queryRows
  const expandedKeys = expandedIds.map((id) => projectKey(id))

  const chatKeyById = useMemo(() => {
    const map = new Map<string, string>()
    for (const chat of looseChats ?? []) {
      map.set(
        chat._id,
        chat.noteId ? anchoredChatKey(chat.noteId, chat._id) : chatKey(chat._id),
      )
    }
    for (const chats of Object.values(chatsByProject)) {
      if (!chats) continue
      for (const chat of chats) {
        map.set(
          chat._id,
          chat.noteId
            ? anchoredChatKey(chat.noteId, chat._id)
            : chatKey(chat._id),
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
    details: ProjectsTreeRowsChangeDetails,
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
        ids.includes(projectId) ? ids : [...ids, projectId],
      )
    }
    if (!onMove) return
    void onMove(committed.patch).catch((error) => {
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
      {expandedIds.map((projectId) => (
        <ExpandedFolderChildren
          key={projectId}
          projectId={projectId as Id<"projects">}
          onChildren={onChildren}
        />
      ))}
      {looseNotes !== undefined &&
      looseChats !== undefined &&
      rows.length === 0 ? (
        <p className="px-2 py-1.5 text-xs text-muted-foreground">
          Nothing here yet. Use + to add a note, chat, or folder.
        </p>
      ) : null}
      <parts.Root
        aria-label="Workspace"
        className="flex flex-col gap-0.5"
        rows={rows}
        onRowsChange={handleRowsChange}
        expandedKeys={expandedKeys}
        onExpandedKeysChange={(keys) => {
          setExpandedIds(
            keys.flatMap((key) => {
              const parsed = parseTreeKey(key)
              return parsed?.kind === "project" ? [parsed.id] : []
            }),
          )
        }}
        selectedKey={selectedKey ?? ""}
        labels={labels}
        onActivate={handleActivate}
      >
        {rows.map((row) => {
          const parsed = parseTreeKey(row.key)
          if (!parsed) return null
          const indent = row.depth > 0

          if (parsed.kind === "project") {
            const project = projects.find((item) => item._id === parsed.id)
            if (!project) return null
            const count = counts[parsed.id] ?? 0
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
                  value={row.key}
                  className={cn(rowClassName, "group")}
                >
                  <parts.Indicator
                    value={row.key}
                    className="flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                  >
                    <ChevronRight
                      className={cn(
                        "size-3.5 transition-transform",
                        expanded && "rotate-90",
                      )}
                      aria-hidden
                    />
                  </parts.Indicator>
                  <Folder />
                  <span className="min-w-0 flex-1 truncate">
                    {project.name.trim() || "Untitled folder"}
                  </span>
                  {count > 0 ? (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {count}
                    </span>
                  ) : null}
                </parts.Row>
                {expanded && !loaded ? (
                  <p className="px-2 py-1 ps-8 text-xs text-muted-foreground">
                    Loading…
                  </p>
                ) : null}
                {expanded && empty ? (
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
          const movable =
            parsed.kind === "note" || parsed.kind === "chat"
          const moveItem: SidebarMoveItem | null =
            parsed.kind === "note"
              ? { kind: "note", noteId: parsed.id }
              : parsed.kind === "chat"
                ? { kind: "chat", chatId: parsed.id }
                : null

          return (
            <parts.Row
              key={row.key}
              value={row.key}
              className={cn(rowClassName, "group", indent && "ps-8")}
            >
              {parsed.kind === "note" ? <FileText /> : <MessageSquare />}
              <span className="min-w-0 flex-1 truncate">{label}</span>
              {movable && moveItem && onMove ? (
                <ItemMoveMenu
                  item={moveItem}
                  label={label}
                  fromProjectId={parentId}
                  projects={projects}
                  rows={rows}
                  onMove={onMove}
                />
              ) : null}
            </parts.Row>
          )
        })}
      </parts.Root>
    </>
  )
}

function parentProjectIdOf(key: string, rows: TreeRow[]): string | null {
  const index = rows.findIndex((row) => row.key === key)
  for (let cursor = index; cursor >= 0; cursor -= 1) {
    const row = rows[cursor]
    const parsed = parseTreeKey(row.key)
    if (parsed?.kind === "project" && row.depth === 0) return parsed.id
  }
  return null
}
