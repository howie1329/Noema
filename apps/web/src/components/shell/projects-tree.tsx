"use client"

import { api } from "@convex/_generated/api"
import type { Doc, Id } from "@convex/_generated/dataModel"
import { createParts } from "@ui-sdk/react/primitive"
import { useQuery } from "convex/react"
import { ChevronRight, FileText, FolderKanban, MoreHorizontal } from "lucide-react"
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
  applyMenuAssign,
  commitTreeMove,
  noteKey,
  parseTreeKey,
  projectKey,
  showAllKey,
  toTreeRows,
  TREE_CHILD_CAP,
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

function ExpandedProjectNotes({
  projectId,
  onNotes,
}: {
  projectId: Id<"projects">
  onNotes: (
    projectId: Id<"projects">,
    notes: Doc<"notes">[] | undefined,
  ) => void
}) {
  const notes = useQuery(api.notes.listByProject, {
    projectId,
    limit: TREE_CHILD_CAP + 1,
  })

  useEffect(() => {
    if (notes !== undefined) onNotes(projectId, notes)
    return () => onNotes(projectId, undefined)
  }, [notes, onNotes, projectId])

  return null
}

function NoteMoveMenu({
  noteId,
  fromProjectId,
  projects,
  rows,
  onMoveNote,
}: {
  noteId: Id<"notes">
  fromProjectId: Id<"projects">
  projects: Doc<"projects">[]
  rows: TreeRow[]
  onMoveNote: (patch: SidebarMovePatch) => Promise<void>
}) {
  const destinations = projects.filter(
    (project) => project._id !== fromProjectId,
  )

  function moveTo(projectId: string | null) {
    const patch = applyMenuAssign(noteId, projectId, rows)
    void onMoveNote(patch).catch((error) => {
      toastConvexError("Couldn't move note", error)
    })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className="ml-auto size-5 shrink-0 rounded-sm text-muted-foreground opacity-100 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100"
            aria-label="Move note"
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
        <ShellDropdownMenuItem onClick={() => moveTo(null)}>
          Loose
        </ShellDropdownMenuItem>
        {destinations.map((project) => (
          <ShellDropdownMenuItem
            key={project._id}
            onClick={() => moveTo(project._id)}
          >
            {project.name.trim() || "Untitled project"}
          </ShellDropdownMenuItem>
        ))}
      </ShellDropdownMenuContent>
    </DropdownMenu>
  )
}

export function ProjectsTree({
  projects,
  focusedProjectId,
  focusedNoteId,
  focusedNoteProjectId,
  onSelectProject,
  onSelectNote,
  onMoveNote,
}: {
  projects: Doc<"projects">[]
  focusedProjectId: Id<"projects"> | null
  focusedNoteId: Id<"notes"> | null
  focusedNoteProjectId?: Id<"projects">
  onSelectProject: (projectId: Id<"projects">) => void
  onSelectNote: (noteId: Id<"notes">) => void
  onMoveNote?: (patch: SidebarMovePatch) => Promise<void>
}) {
  const countRows = useQuery(api.notes.countsByProject, {})
  const [expandedIds, setExpandedIds] = useState<string[]>(readExpandedProjectIds)
  const [notesByProject, setNotesByProject] = useState<
    Partial<Record<string, Doc<"notes">[]>>
  >({})
  const [draftRows, setDraftRows] = useState<TreeRow[] | null>(null)

  const onNotes = useCallback(
    (projectId: Id<"projects">, notes: Doc<"notes">[] | undefined) => {
      setNotesByProject((prev) => {
        if (notes === undefined) {
          if (!(projectId in prev)) return prev
          const next = { ...prev }
          delete next[projectId]
          return next
        }
        return { ...prev, [projectId]: notes }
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

  const queryRows = useMemo(
    () =>
      toTreeRows({
        projects,
        notesByProject,
        counts,
      }),
    [counts, notesByProject, projects],
  )

  useEffect(() => {
    if (!draftRows) return
    if (rowsSignature(draftRows) === rowsSignature(queryRows)) {
      setDraftRows(null)
    }
  }, [draftRows, queryRows])

  const rows = draftRows ?? queryRows
  const expandedKeys = expandedIds.map((id) => projectKey(id))
  const focusProjectId = focusedProjectId ?? focusedNoteProjectId ?? null
  const selectedKey = focusedProjectId
    ? projectKey(focusedProjectId)
    : focusedNoteId
      ? noteKey(focusedNoteId)
      : null

  const labels = useMemo(() => {
    const map: Record<string, string> = {}
    for (const project of projects) {
      map[projectKey(project._id)] = project.name.trim() || "Untitled project"
      map[showAllKey(project._id)] = "Show all"
    }
    for (const notes of Object.values(notesByProject)) {
      if (!notes) continue
      for (const note of notes) {
        map[noteKey(note._id)] = note.title.trim() || "Untitled"
      }
    }
    return map
  }, [notesByProject, projects])

  const noteById = useMemo(() => {
    const map: Partial<Record<string, Doc<"notes">>> = {}
    for (const notes of Object.values(notesByProject)) {
      if (!notes) continue
      for (const note of notes) {
        map[note._id] = note
      }
    }
    return map
  }, [notesByProject])

  const projectById = useMemo(() => {
    const map: Record<string, Doc<"projects">> = {}
    for (const project of projects) {
      map[project._id] = project
    }
    return map
  }, [projects])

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
    if (!onMoveNote) return
    void onMoveNote(committed.patch).catch((error) => {
      setDraftRows(null)
      toastConvexError("Couldn't move note", error)
    })
  }

  function handleActivate(key: string) {
    const parsed = parseTreeKey(key)
    if (!parsed) return
    if (parsed.kind === "project" || parsed.kind === "show-all") {
      onSelectProject(parsed.id as Id<"projects">)
      return
    }
    onSelectNote(parsed.id as Id<"notes">)
  }

  return (
    <>
      {expandedIds.map((projectId) => (
        <ExpandedProjectNotes
          key={projectId}
          projectId={projectId as Id<"projects">}
          onNotes={onNotes}
        />
      ))}
      <parts.Root
        aria-label="Projects"
        className="flex flex-col gap-0.5"
        rows={rows}
        onRowsChange={handleRowsChange}
        expandedKeys={expandedKeys}
        onExpandedKeysChange={(keys) => {
          setExpandedIds(
            keys
              .map((key) => parseTreeKey(key))
              .filter(
                (parsed): parsed is { kind: "project"; id: string } =>
                  parsed?.kind === "project",
              )
              .map((parsed) => parsed.id),
          )
        }}
        selectedKey={selectedKey ?? ""}
        labels={labels}
        onActivate={handleActivate}
      >
        {rows.map((row) => {
          const parsed = parseTreeKey(row.key)
          if (!parsed) return null
          const dimmed =
            focusProjectId !== null &&
            ((parsed.kind === "project" && parsed.id !== focusProjectId) ||
              (parsed.kind !== "project" &&
                parentProjectIdOf(row.key, rows) !== focusProjectId))

          if (parsed.kind === "project") {
            const project = projectById[parsed.id]
            const count = counts[parsed.id] ?? 0
            const expanded = expandedIds.includes(parsed.id)
            const childNotes = notesByProject[parsed.id]
            const loaded = childNotes !== undefined
            return (
              <Fragment key={row.key}>
                <parts.Row
                  value={row.key}
                  className={cn(
                    rowClassName,
                    "group",
                    dimmed && "opacity-50",
                  )}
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
                  <FolderKanban />
                  <span className="min-w-0 flex-1 truncate">
                    {project.name.trim() || "Untitled project"}
                  </span>
                  {count > 0 ? (
                    <span className="tabular-nums text-[10px] text-muted-foreground">
                      {count}
                    </span>
                  ) : null}
                </parts.Row>
                {expanded && !loaded ? (
                  <p className="px-2 py-1 ps-8 text-xs text-muted-foreground">
                    Loading…
                  </p>
                ) : null}
                {expanded && loaded && childNotes.length === 0 ? (
                  <p className="px-2 py-1 ps-8 text-xs text-muted-foreground">
                    No notes yet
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
                className={cn(
                  rowClassName,
                  "ps-8 text-muted-foreground",
                  dimmed && "opacity-50",
                )}
              >
                <span className="min-w-0 flex-1 truncate">Show all</span>
              </parts.Row>
            )
          }

          const note = noteById[parsed.id]
          const parentId = parentProjectIdOf(row.key, rows)
          return (
            <parts.Row
              key={row.key}
              value={row.key}
              className={cn(
                rowClassName,
                "group ps-8",
                dimmed && "opacity-50",
              )}
            >
              <FileText />
              <span className="min-w-0 flex-1 truncate">
                {(note?.title ?? "").trim() || "Untitled"}
              </span>
              {parentId && onMoveNote ? (
                <NoteMoveMenu
                  noteId={parsed.id as Id<"notes">}
                  fromProjectId={parentId as Id<"projects">}
                  projects={projects}
                  rows={rows}
                  onMoveNote={onMoveNote}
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
