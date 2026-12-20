export const TREE_CHILD_CAP = 24

export const PROJECT_KEY_PREFIX = "project:"
export const NOTE_KEY_PREFIX = "note:"
export const CHAT_KEY_PREFIX = "chat:"
export const ANCHORED_CHAT_KEY_PREFIX = "anchored-chat:"
export const SHOW_ALL_KEY_PREFIX = "show-all:"

export type TreeRow = { key: string; depth: number }

export type TreeMove = {
  key: string
  parent: string | null
  index: number
}

export type ParsedTreeKey = {
  kind: "project" | "note" | "chat" | "anchored-chat" | "show-all"
  id: string
  noteId?: string
}

export type SidebarSiblingOrder =
  | { kind: "note"; noteId: string; sidebarOrder: number }
  | { kind: "chat"; chatId: string; sidebarOrder: number }
  | { kind: "project"; projectId: string; sidebarOrder: number }

export type SidebarMoveItem =
  { kind: "note"; noteId: string } | { kind: "chat"; chatId: string }

export type SidebarMovePatch = {
  fromFolder?: boolean
  item: SidebarMoveItem
  projectId: string | null
  siblingOrders: SidebarSiblingOrder[]
}

type OrderFields = {
  _id: string
  sidebarOrder?: number
  updatedAt: number
}

type ChatSource = OrderFields & { noteId?: string }

type Movable = OrderFields & { kind: "project" | "note" | "chat" }

export type FileTreeInput = {
  projects: OrderFields[]
  looseNotes: OrderFields[]
  looseChats: ChatSource[]
  notesByProject: Partial<Record<string, OrderFields[]>>
  chatsByProject: Partial<Record<string, ChatSource[]>>
  counts: Partial<Record<string, number>>
  cap?: number
}

export function projectKey(id: string): string {
  return `${PROJECT_KEY_PREFIX}${id}`
}

export function noteKey(id: string): string {
  return `${NOTE_KEY_PREFIX}${id}`
}

export function chatKey(id: string): string {
  return `${CHAT_KEY_PREFIX}${id}`
}

export function anchoredChatKey(noteId: string, chatId: string): string {
  return `${ANCHORED_CHAT_KEY_PREFIX}${noteId}:${chatId}`
}

export function showAllKey(id: string): string {
  return `${SHOW_ALL_KEY_PREFIX}${id}`
}

export function parseTreeKey(key: string): ParsedTreeKey | null {
  if (key.startsWith(PROJECT_KEY_PREFIX)) {
    return { kind: "project", id: key.slice(PROJECT_KEY_PREFIX.length) }
  }
  if (key.startsWith(NOTE_KEY_PREFIX)) {
    return { kind: "note", id: key.slice(NOTE_KEY_PREFIX.length) }
  }
  if (key.startsWith(SHOW_ALL_KEY_PREFIX)) {
    return { kind: "show-all", id: key.slice(SHOW_ALL_KEY_PREFIX.length) }
  }
  if (key.startsWith(ANCHORED_CHAT_KEY_PREFIX)) {
    const rest = key.slice(ANCHORED_CHAT_KEY_PREFIX.length)
    const splitAt = rest.indexOf(":")
    if (splitAt <= 0 || splitAt === rest.length - 1) return null
    return {
      kind: "anchored-chat",
      noteId: rest.slice(0, splitAt),
      id: rest.slice(splitAt + 1),
    }
  }
  if (key.startsWith(CHAT_KEY_PREFIX)) {
    return { kind: "chat", id: key.slice(CHAT_KEY_PREFIX.length) }
  }
  return null
}

export function isTreePickupDisabled(key: string): boolean {
  const parsed = parseTreeKey(key)
  return parsed?.kind !== "note" && parsed?.kind !== "chat"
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

function sortBySidebar<T extends { sidebarOrder?: number; updatedAt: number }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const aOrdered = a.sidebarOrder !== undefined
    const bOrdered = b.sidebarOrder !== undefined
    if (aOrdered && bOrdered) {
      if (a.sidebarOrder !== b.sidebarOrder) {
        return (a.sidebarOrder as number) - (b.sidebarOrder as number)
      }
      return b.updatedAt - a.updatedAt
    }
    if (aOrdered) return -1
    if (bOrdered) return 1
    return b.updatedAt - a.updatedAt
  })
}

function rowKey(item: Movable): string {
  if (item.kind === "project") return projectKey(item._id)
  if (item.kind === "note") return noteKey(item._id)
  return chatKey(item._id)
}

function composeMovable(
  movable: Movable[],
  anchored: ChatSource[],
  depth: number
): TreeRow[] {
  const byNote = new Map<string, ChatSource[]>()
  for (const chat of anchored) {
    if (!chat.noteId) continue
    const list = byNote.get(chat.noteId) ?? []
    list.push(chat)
    byNote.set(chat.noteId, list)
  }
  for (const list of byNote.values()) {
    list.sort((a, b) => b.updatedAt - a.updatedAt)
  }

  const rows: TreeRow[] = []
  for (const item of sortBySidebar(movable)) {
    rows.push({ key: rowKey(item), depth })
    if (item.kind !== "note") continue
    for (const chat of byNote.get(item._id) ?? []) {
      rows.push({ key: anchoredChatKey(item._id, chat._id), depth })
    }
  }
  // A shared chat can be opened independently or land on an earlier page.
  const present = new Set(movable.map((item) => item._id))
  for (const chat of anchored)
    if (chat.noteId && !present.has(chat.noteId))
      rows.push({ key: anchoredChatKey(chat.noteId, chat._id), depth })
  return rows
}

function asMovable(kind: Movable["kind"], item: OrderFields): Movable {
  return { kind, ...item }
}

export function buildFileTree({
  projects,
  looseNotes,
  looseChats,
  notesByProject,
  chatsByProject,
  counts,
  cap = TREE_CHILD_CAP,
}: FileTreeInput): TreeRow[] {
  const freeLooseChats = looseChats.filter((chat) => chat.noteId === undefined)
  const anchoredLoose = looseChats.filter((chat) => chat.noteId !== undefined)
  const rootMovable: Movable[] = [
    ...projects.map((project) => asMovable("project", project)),
    ...looseNotes.map((note) => asMovable("note", note)),
    ...freeLooseChats.map((chat) => asMovable("chat", chat)),
  ]
  const manual = rootMovable.some((item) => item.sidebarOrder !== undefined)
  const rootRows = manual
    ? composeMovable(rootMovable, anchoredLoose, 0)
    : [
        ...projects
          .slice()
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .map((project) => ({ key: projectKey(project._id), depth: 0 })),
        ...composeMovable(
          [
            ...looseNotes.map((note) => asMovable("note", note)),
            ...freeLooseChats.map((chat) => asMovable("chat", chat)),
          ],
          anchoredLoose,
          0
        ),
      ]

  const rows: TreeRow[] = []
  for (const row of rootRows) {
    rows.push(row)
    const parsed = parseTreeKey(row.key)
    if (parsed?.kind !== "project") continue
    const notes = notesByProject[parsed.id]
    if (notes === undefined) continue
    const chats = chatsByProject[parsed.id] ?? []
    const childRows = composeMovable(
      [
        ...notes.map((note) => asMovable("note", note)),
        ...chats
          .filter((chat) => chat.noteId === undefined)
          .map((chat) => asMovable("chat", chat)),
      ],
      chats.filter((chat) => chat.noteId !== undefined),
      1
    )
    const visible = childRows.slice(0, cap)
    rows.push(...visible)
    const count = counts[parsed.id] ?? childRows.length
    if (count > cap || childRows.length > cap) {
      rows.push({ key: showAllKey(parsed.id), depth: 1 })
    }
  }
  return rows
}

function isOrderableKey(key: string): boolean {
  const parsed = parseTreeKey(key)
  return (
    parsed?.kind === "note" ||
    parsed?.kind === "chat" ||
    parsed?.kind === "project"
  )
}

function rootOrderableKeys(rows: TreeRow[]): string[] {
  return rows
    .filter((row) => row.depth === 0 && isOrderableKey(row.key))
    .map((row) => row.key)
}

function childOrderableKeys(rows: TreeRow[], projectId: string): string[] {
  const start = rows.findIndex((row) => row.key === projectKey(projectId))
  if (start < 0) return []
  const keys: string[] = []
  for (let index = start + 1; index < rows.length; index += 1) {
    const row = rows[index]
    if (row.depth === 0) break
    if (isOrderableKey(row.key)) keys.push(row.key)
  }
  return keys
}

function siblingOrder(
  key: string,
  sidebarOrder: number
): SidebarSiblingOrder | null {
  const parsed = parseTreeKey(key)
  if (parsed?.kind === "note") {
    return { kind: "note", noteId: parsed.id, sidebarOrder }
  }
  if (parsed?.kind === "chat") {
    return { kind: "chat", chatId: parsed.id, sidebarOrder }
  }
  if (parsed?.kind === "project") {
    return { kind: "project", projectId: parsed.id, sidebarOrder }
  }
  return null
}

function ordersFor(keys: string[]): SidebarSiblingOrder[] {
  const orders: SidebarSiblingOrder[] = []
  keys.forEach((key, sidebarOrder) => {
    const order = siblingOrder(key, sidebarOrder)
    if (order) orders.push(order)
  })
  return orders
}

export function placeOfRow(key: string, rows: TreeRow[]): TreeMove | null {
  const index = rows.findIndex((row) => row.key === key)
  if (index < 0) return null
  const row = rows[index]
  if (row.depth === 0) {
    const peers = rootOrderableKeys(rows)
    return {
      key,
      parent: null,
      index: Math.max(0, peers.indexOf(key)),
    }
  }

  let parentIndex = -1
  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    if (rows[cursor].depth === 0) {
      parentIndex = cursor
      break
    }
  }
  if (parentIndex < 0) {
    return { key, parent: null, index: 0 }
  }
  const parent = rows[parentIndex].key
  const peers: string[] = []
  for (let cursor = parentIndex + 1; cursor < rows.length; cursor += 1) {
    if (rows[cursor].depth === 0) break
    if (isOrderableKey(rows[cursor].key)) peers.push(rows[cursor].key)
  }
  return { key, parent, index: Math.max(0, peers.indexOf(key)) }
}

export function treeMoveFromRows(
  key: string,
  rows: TreeRow[]
): TreeMove | null {
  return placeOfRow(key, rows)
}

function itemFor(parsed: ParsedTreeKey): SidebarMoveItem | null {
  if (parsed.kind === "note") return { kind: "note", noteId: parsed.id }
  if (parsed.kind === "chat") return { kind: "chat", chatId: parsed.id }
  return null
}

export function applyTreeMove(
  move: TreeMove,
  rows: TreeRow[]
): SidebarMovePatch | null {
  const moving = parseTreeKey(move.key)
  if (!moving) return null
  const item = itemFor(moving)
  if (!item) return null

  if (move.parent === null) {
    const peers = rootOrderableKeys(rows).filter((key) => key !== move.key)
    const insertAt = Math.max(0, Math.min(move.index, peers.length))
    peers.splice(insertAt, 0, move.key)
    return { item, projectId: null, siblingOrders: ordersFor(peers) }
  }

  const parent = parseTreeKey(move.parent)
  if (!parent || parent.kind !== "project") return null
  const peers = childOrderableKeys(rows, parent.id).filter(
    (key) => key !== move.key
  )
  const insertAt = Math.max(0, Math.min(move.index, peers.length))
  peers.splice(insertAt, 0, move.key)
  return { item, projectId: parent.id, siblingOrders: ordersFor(peers) }
}

export function applyMenuAssign(
  item: SidebarMoveItem,
  projectId: string | null,
  rows: TreeRow[]
): SidebarMovePatch {
  if (projectId === null) {
    return { item, projectId: null, siblingOrders: [] }
  }
  const key = item.kind === "note" ? noteKey(item.noteId) : chatKey(item.chatId)
  return (
    applyTreeMove(
      { key, parent: projectKey(projectId), index: Number.MAX_SAFE_INTEGER },
      rows
    ) ?? {
      item,
      projectId,
      siblingOrders:
        item.kind === "note"
          ? [{ kind: "note", noteId: item.noteId, sidebarOrder: 0 }]
          : [{ kind: "chat", chatId: item.chatId, sidebarOrder: 0 }],
    }
  )
}

function withAnchoredChats(rows: TreeRow[], noteKeyValue: string): TreeRow[] {
  const note = parseTreeKey(noteKeyValue)
  if (note?.kind !== "note") return rows
  const anchored = rows.filter((row) => {
    const parsed = parseTreeKey(row.key)
    return parsed?.kind === "anchored-chat" && parsed.noteId === note.id
  })
  if (anchored.length === 0) return rows
  const anchoredKeys = new Set(anchored.map((row) => row.key))
  const without = rows.filter((row) => !anchoredKeys.has(row.key))
  const noteIndex = without.findIndex((row) => row.key === noteKeyValue)
  if (noteIndex < 0) return rows
  const depth = without[noteIndex].depth
  const next = [...without]
  next.splice(
    noteIndex + 1,
    0,
    ...anchored.map((row) => ({ key: row.key, depth }))
  )
  return next
}

export function commitTreeMove(
  key: string,
  rows: TreeRow[]
): { patch: SidebarMovePatch; rows: TreeRow[] } | null {
  const move = placeOfRow(key, rows)
  if (!move) return null
  const patch = applyTreeMove(move, rows)
  if (!patch) return null
  const nextRows =
    patch.item.kind === "note" ? withAnchoredChats(rows, key) : rows
  return { patch, rows: nextRows }
}
