export const TREE_CHILD_CAP = 24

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
  cap = TREE_CHILD_CAP,
}: {
  projects: { _id: string }[]
  notesByProject: Partial<Record<string, { _id: string }[]>>
  counts: Partial<Record<string, number>>
  cap?: number
}): TreeRow[] {
  const rows: TreeRow[] = []
  for (const project of projects) {
    rows.push({ key: projectKey(project._id), depth: 0 })
    const children = notesByProject[project._id]
    if (children === undefined) continue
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
    if (row.depth === 0) break
    const parsed = parseTreeKey(row.key)
    if (parsed?.kind === "note") ids.push(parsed.id)
  }
  return ids
}

export function isTreePickupDisabled(key: string): boolean {
  return parseTreeKey(key)?.kind !== "note"
}

export function withoutLooseNotes(rows: TreeRow[]): TreeRow[] {
  return rows.filter((row) => {
    const parsed = parseTreeKey(row.key)
    return !(parsed?.kind === "note" && row.depth === 0)
  })
}

export function applyMenuAssign(
  noteId: string,
  projectId: string | null,
  rows: TreeRow[],
): SidebarMovePatch {
  if (projectId === null) {
    return { noteId, projectId: null, siblingOrders: [] }
  }
  return (
    applyTreeMove(
      {
        key: noteKey(noteId),
        parent: projectKey(projectId),
        index: Number.MAX_SAFE_INTEGER,
      },
      rows,
    ) ?? {
      noteId,
      projectId,
      siblingOrders: [{ noteId, sidebarOrder: 0 }],
    }
  )
}

export function inheritProjectId({
  focusedProjectId,
  focusedNoteProjectId,
}: {
  focusedProjectId: string | null
  focusedNoteProjectId: string | null | undefined
}): string | undefined {
  if (focusedProjectId) return focusedProjectId
  if (focusedNoteProjectId) return focusedNoteProjectId
  return undefined
}

export function placeOfRow(key: string, rows: TreeRow[]): TreeMove | null {
  const index = rows.findIndex((row) => row.key === key)
  if (index < 0) return null
  const row = rows[index]
  if (row.depth === 0) {
    return { key, parent: null, index: 0 }
  }
  let parent: string | null = null
  let childIndex = 0
  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    const previous = rows[cursor]
    if (previous.depth === 0) {
      parent = previous.key
      break
    }
    if (previous.depth === row.depth) childIndex += 1
  }
  return { key, parent, index: childIndex }
}

export function treeMoveFromRows(key: string, rows: TreeRow[]): TreeMove | null {
  const place = placeOfRow(key, rows)
  if (!place) return null
  if (place.parent !== null) return place

  const index = rows.findIndex((row) => row.key === key)
  if (index > 0) {
    const previous = rows[index - 1]
    if (previous.depth === 0) {
      const parsed = parseTreeKey(previous.key)
      if (parsed?.kind === "project") {
        return { key, parent: previous.key, index: 0 }
      }
    }
  }
  return place
}

function nestNoteUnderProject(
  rows: TreeRow[],
  movingKey: string,
  parentKey: string,
  childIndex: number,
): TreeRow[] {
  const without = rows.filter((row) => row.key !== movingKey)
  const parentIndex = without.findIndex((row) => row.key === parentKey)
  if (parentIndex < 0) return without
  let insertAt = parentIndex + 1
  let seen = 0
  while (insertAt < without.length && without[insertAt].depth > 0) {
    const parsed = parseTreeKey(without[insertAt].key)
    if (parsed?.kind === "note") {
      if (seen === childIndex) break
      seen += 1
    }
    insertAt += 1
  }
  const next = [...without]
  next.splice(insertAt, 0, { key: movingKey, depth: 1 })
  return next
}

export function commitTreeMove(
  key: string,
  rows: TreeRow[],
): { patch: SidebarMovePatch; rows: TreeRow[] } | null {
  const move = treeMoveFromRows(key, rows)
  if (!move) return null
  const patch = applyTreeMove(move, rows)
  if (!patch) return null
  if (patch.projectId === null) {
    return { patch, rows: withoutLooseNotes(rows) }
  }
  return {
    patch,
    rows: nestNoteUnderProject(
      rows,
      key,
      projectKey(patch.projectId),
      move.index,
    ),
  }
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
