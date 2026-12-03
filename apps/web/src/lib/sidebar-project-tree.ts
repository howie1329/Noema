export const PROJECT_KEY_PREFIX = "project:"
export const NOTE_KEY_PREFIX = "note:"
export const SHOW_ALL_KEY_PREFIX = "show-all:"

export type TreeRow = { key: string; depth: number }

export type TreeMove = {
  key: string
  parent: string | null
  index: number
}

export type SidebarMovePatch = {
  noteId: string
  projectId: string | null
  siblingOrders: { noteId: string; sidebarOrder: number }[]
}

export function projectKey(id: string): string {
  return `${PROJECT_KEY_PREFIX}${id}`
}

export function noteKey(id: string): string {
  return `${NOTE_KEY_PREFIX}${id}`
}

export function showAllKey(id: string): string {
  return `${SHOW_ALL_KEY_PREFIX}${id}`
}

export function parseTreeKey(
  key: string,
): { kind: "project" | "note" | "show-all"; id: string } | null {
  if (key.startsWith(PROJECT_KEY_PREFIX)) {
    return { kind: "project", id: key.slice(PROJECT_KEY_PREFIX.length) }
  }
  if (key.startsWith(NOTE_KEY_PREFIX)) {
    return { kind: "note", id: key.slice(NOTE_KEY_PREFIX.length) }
  }
  if (key.startsWith(SHOW_ALL_KEY_PREFIX)) {
    return { kind: "show-all", id: key.slice(SHOW_ALL_KEY_PREFIX.length) }
  }
  return null
}

export function toTreeRows({
  projects,
  notesByProject,
  counts,
  cap = 24,
}: {
  projects: { _id: string }[]
  notesByProject: Record<string, { _id: string }[]>
  counts: Record<string, number>
  cap?: number
}): TreeRow[] {
  const rows: TreeRow[] = []
  for (const project of projects) {
    rows.push({ key: projectKey(project._id), depth: 0 })
    const children = notesByProject[project._id]
    if (!children) continue
    const visible = children.slice(0, cap)
    for (const note of visible) {
      rows.push({ key: noteKey(note._id), depth: 1 })
    }
    if ((counts[project._id] ?? children.length) > cap) {
      rows.push({ key: showAllKey(project._id), depth: 1 })
    }
  }
  return rows
}

function childNoteIds(rows: TreeRow[], projectId: string): string[] {
  const parentKey = projectKey(projectId)
  const start = rows.findIndex((row) => row.key === parentKey)
  if (start < 0) return []
  const ids: string[] = []
  for (let index = start + 1; index < rows.length; index += 1) {
    const row = rows[index]
    if (!row || row.depth === 0) break
    const parsed = parseTreeKey(row.key)
    if (parsed?.kind === "note") ids.push(parsed.id)
  }
  return ids
}

export function applyTreeMove(
  move: TreeMove,
  rows: TreeRow[],
): SidebarMovePatch | null {
  const moving = parseTreeKey(move.key)
  if (!moving || moving.kind !== "note") return null

  if (move.parent === null) {
    return {
      noteId: moving.id,
      projectId: null,
      siblingOrders: [],
    }
  }

  const parent = parseTreeKey(move.parent)
  if (!parent || parent.kind !== "project") return null

  const siblings = childNoteIds(rows, parent.id).filter((id) => id !== moving.id)
  const insertAt = Math.max(0, Math.min(move.index, siblings.length))
  siblings.splice(insertAt, 0, moving.id)

  return {
    noteId: moving.id,
    projectId: parent.id,
    siblingOrders: siblings.map((noteId, sidebarOrder) => ({
      noteId,
      sidebarOrder,
    })),
  }
}
