import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  anchoredChatKey,
  applyMenuAssign,
  applyTreeMove,
  buildFileTree,
  chatKey,
  commitTreeMove,
  inheritProjectId,
  isTreePickupDisabled,
  noteKey,
  parseTreeKey,
  placeOfRow,
  projectKey,
  showAllKey,
} from "./sidebar-project-tree.ts"

describe("tree keys", () => {
  it("round-trips project, note, chat, and anchored chat keys", () => {
    assert.deepEqual(parseTreeKey(projectKey("proj_1")), {
      kind: "project",
      id: "proj_1",
    })
    assert.deepEqual(parseTreeKey(noteKey("notes_1")), {
      kind: "note",
      id: "notes_1",
    })
    assert.deepEqual(parseTreeKey(chatKey("chats_1")), {
      kind: "chat",
      id: "chats_1",
    })
    assert.deepEqual(parseTreeKey(anchoredChatKey("notes_1", "chats_1")), {
      kind: "anchored-chat",
      id: "chats_1",
      noteId: "notes_1",
    })
    assert.deepEqual(parseTreeKey(showAllKey("proj_1")), {
      kind: "show-all",
      id: "proj_1",
    })
    assert.equal(parseTreeKey("other"), null)
  })
})

describe("inheritProjectId", () => {
  it("prefers the focused project tab over the note", () => {
    assert.equal(
      inheritProjectId({
        focusedProjectId: "p1",
        focusedNoteProjectId: "p2",
      }),
      "p1",
    )
  })

  it("uses the focused note's project when no project tab is focused", () => {
    assert.equal(
      inheritProjectId({
        focusedProjectId: null,
        focusedNoteProjectId: "p2",
      }),
      "p2",
    )
  })

  it("returns undefined when neither has a project", () => {
    assert.equal(
      inheritProjectId({
        focusedProjectId: null,
        focusedNoteProjectId: undefined,
      }),
      undefined,
    )
  })
})

describe("pickup", () => {
  it("picks up notes and loose chats only", () => {
    assert.equal(isTreePickupDisabled(noteKey("n1")), false)
    assert.equal(isTreePickupDisabled(chatKey("c1")), false)
    assert.equal(isTreePickupDisabled(anchoredChatKey("n1", "c1")), true)
    assert.equal(isTreePickupDisabled(projectKey("p1")), true)
    assert.equal(isTreePickupDisabled(showAllKey("p1")), true)
  })
})

describe("buildFileTree", () => {
  it("lists folders first, then loose notes and chats, with a note's chat beside that note", () => {
    const rows = buildFileTree({
      projects: [
        { _id: "p-old", updatedAt: 1 },
        { _id: "p-new", updatedAt: 5 },
      ],
      looseNotes: [
        { _id: "n1", updatedAt: 9 },
        { _id: "n2", updatedAt: 3 },
      ],
      looseChats: [
        { _id: "c-free", updatedAt: 8 },
        { _id: "c-anchored", updatedAt: 7, noteId: "n1" },
      ],
      notesByProject: {},
      chatsByProject: {},
      counts: {},
    })

    assert.deepEqual(
      rows.map((row) => row.key),
      [
        projectKey("p-new"),
        projectKey("p-old"),
        noteKey("n1"),
        anchoredChatKey("n1", "c-anchored"),
        chatKey("c-free"),
        noteKey("n2"),
      ],
    )
    assert.ok(rows.every((row) => row.depth === 0))
  })

  it("uses one manual order for folders and loose items", () => {
    const rows = buildFileTree({
      projects: [
        { _id: "p1", updatedAt: 1, sidebarOrder: 2 },
        { _id: "p2", updatedAt: 9, sidebarOrder: 0 },
      ],
      looseNotes: [{ _id: "n1", updatedAt: 1, sidebarOrder: 1 }],
      looseChats: [],
      notesByProject: {},
      chatsByProject: {},
      counts: {},
    })

    assert.deepEqual(
      rows.map((row) => row.key),
      [projectKey("p2"), noteKey("n1"), projectKey("p1")],
    )
  })

  it("mixes notes and loose chats inside an open folder and pins a note chat to its note", () => {
    const rows = buildFileTree({
      projects: [{ _id: "p1", updatedAt: 1 }],
      looseNotes: [],
      looseChats: [],
      notesByProject: {
        p1: [
          { _id: "a", updatedAt: 2 },
          { _id: "b", updatedAt: 5, sidebarOrder: 0 },
        ],
      },
      chatsByProject: {
        p1: [
          { _id: "c1", updatedAt: 4, noteId: "b" },
          { _id: "c2", updatedAt: 3 },
        ],
      },
      counts: { p1: 4 },
    })

    assert.deepEqual(rows, [
      { key: projectKey("p1"), depth: 0 },
      { key: noteKey("b"), depth: 1 },
      { key: anchoredChatKey("b", "c1"), depth: 1 },
      { key: chatKey("c2"), depth: 1 },
      { key: noteKey("a"), depth: 1 },
    ])
  })

  it("hides folder children until that folder's items are loaded", () => {
    const rows = buildFileTree({
      projects: [{ _id: "p1", updatedAt: 1 }, { _id: "p2", updatedAt: 1 }],
      looseNotes: [],
      looseChats: [],
      notesByProject: {
        p1: [{ _id: "n1", updatedAt: 1 }],
      },
      chatsByProject: { p1: [] },
      counts: { p1: 1, p2: 3 },
    })

    assert.deepEqual(
      rows.map((row) => row.key),
      [projectKey("p1"), noteKey("n1"), projectKey("p2")],
    )
  })

  it("caps children and appends show all", () => {
    const notes = Array.from({ length: 26 }, (_, index) => ({
      _id: `n${index}`,
      updatedAt: 100 - index,
    }))
    const rows = buildFileTree({
      projects: [{ _id: "p1", updatedAt: 1 }],
      looseNotes: [],
      looseChats: [],
      notesByProject: { p1: notes },
      chatsByProject: { p1: [] },
      counts: { p1: 26 },
      cap: 24,
    })

    assert.equal(rows.length, 1 + 24 + 1)
    assert.equal(rows[25]?.key, showAllKey("p1"))
    assert.equal(rows[25]?.depth, 1)
  })
})

describe("applyTreeMove", () => {
  const rows = buildFileTree({
    projects: [
      { _id: "p1", updatedAt: 2 },
      { _id: "p2", updatedAt: 1 },
    ],
    looseNotes: [],
    looseChats: [],
    notesByProject: {
      p1: [
        { _id: "a", updatedAt: 2, sidebarOrder: 0 },
        { _id: "b", updatedAt: 1, sidebarOrder: 1 },
      ],
      p2: [{ _id: "c", updatedAt: 1, sidebarOrder: 0 }],
    },
    chatsByProject: {
      p1: [{ _id: "anchored", updatedAt: 3, noteId: "a" }],
      p2: [{ _id: "free", updatedAt: 1, sidebarOrder: 1 }],
    },
    counts: { p1: 3, p2: 2 },
  })

  it("reorders notes and loose chats in the same folder, skipping note chats", () => {
    const patch = applyTreeMove(
      { key: noteKey("b"), parent: projectKey("p1"), index: 0 },
      rows,
    )
    assert.deepEqual(patch, {
      item: { kind: "note", noteId: "b" },
      projectId: "p1",
      siblingOrders: [
        { kind: "note", noteId: "b", sidebarOrder: 0 },
        { kind: "note", noteId: "a", sidebarOrder: 1 },
      ],
    })
  })

  it("moves a loose chat into another folder", () => {
    const patch = applyTreeMove(
      { key: chatKey("free"), parent: projectKey("p1"), index: 1 },
      rows,
    )
    assert.deepEqual(patch, {
      item: { kind: "chat", chatId: "free" },
      projectId: "p1",
      siblingOrders: [
        { kind: "note", noteId: "a", sidebarOrder: 0 },
        { kind: "chat", chatId: "free", sidebarOrder: 1 },
        { kind: "note", noteId: "b", sidebarOrder: 2 },
      ],
    })
  })

  it("keeps a depth-0 drop on the root and orders it with the folders", () => {
    const dropped = [
      { key: projectKey("p1"), depth: 0 },
      { key: projectKey("p2"), depth: 0 },
      { key: noteKey("a"), depth: 0 },
    ]
    assert.deepEqual(placeOfRow(noteKey("a"), dropped), {
      key: noteKey("a"),
      parent: null,
      index: 2,
    })
    assert.deepEqual(applyTreeMove(
      { key: noteKey("a"), parent: null, index: 2 },
      dropped,
    ), {
      item: { kind: "note", noteId: "a" },
      projectId: null,
      siblingOrders: [
        { kind: "project", projectId: "p1", sidebarOrder: 0 },
        { kind: "project", projectId: "p2", sidebarOrder: 1 },
        { kind: "note", noteId: "a", sidebarOrder: 2 },
      ],
    })
  })

  it("refuses a folder, show all, a note chat, or a note nested under a note", () => {
    assert.equal(
      applyTreeMove({ key: projectKey("p1"), parent: null, index: 0 }, rows),
      null,
    )
    assert.equal(
      applyTreeMove(
        { key: showAllKey("p1"), parent: projectKey("p2"), index: 0 },
        rows,
      ),
      null,
    )
    assert.equal(
      applyTreeMove(
        {
          key: anchoredChatKey("a", "anchored"),
          parent: projectKey("p2"),
          index: 0,
        },
        rows,
      ),
      null,
    )
    assert.equal(
      applyTreeMove(
        { key: noteKey("a"), parent: noteKey("c"), index: 0 },
        rows,
      ),
      null,
    )
  })
})

describe("applyMenuAssign", () => {
  const rows = buildFileTree({
    projects: [
      { _id: "p1", updatedAt: 2 },
      { _id: "p2", updatedAt: 1 },
    ],
    looseNotes: [],
    looseChats: [],
    notesByProject: {
      p1: [{ _id: "a", updatedAt: 1 }],
      p2: [{ _id: "c", updatedAt: 2 }, { _id: "d", updatedAt: 1 }],
    },
    chatsByProject: {
      p2: [{ _id: "free", updatedAt: 3 }],
    },
    counts: {},
  })

  it("appends a note after the destination folder's notes and loose chats", () => {
    assert.deepEqual(
      applyMenuAssign({ kind: "note", noteId: "a" }, "p2", rows),
      {
        item: { kind: "note", noteId: "a" },
        projectId: "p2",
        siblingOrders: [
          { kind: "chat", chatId: "free", sidebarOrder: 0 },
          { kind: "note", noteId: "c", sidebarOrder: 1 },
          { kind: "note", noteId: "d", sidebarOrder: 2 },
          { kind: "note", noteId: "a", sidebarOrder: 3 },
        ],
      },
    )
  })

  it("clears the folder when moving to loose", () => {
    assert.deepEqual(
      applyMenuAssign({ kind: "note", noteId: "a" }, null, rows),
      {
        item: { kind: "note", noteId: "a" },
        projectId: null,
        siblingOrders: [],
      },
    )
  })
})

describe("commitTreeMove", () => {
  it("leaves a root drop at the root and carries the note chat with the note", () => {
    const dropped = [
      { key: projectKey("p1"), depth: 0 },
      { key: anchoredChatKey("a", "c"), depth: 1 },
      { key: projectKey("p2"), depth: 0 },
      { key: noteKey("a"), depth: 0 },
    ]
    const committed = commitTreeMove(noteKey("a"), dropped)
    assert.deepEqual(committed?.patch, {
      item: { kind: "note", noteId: "a" },
      projectId: null,
      siblingOrders: [
        { kind: "project", projectId: "p1", sidebarOrder: 0 },
        { kind: "project", projectId: "p2", sidebarOrder: 1 },
        { kind: "note", noteId: "a", sidebarOrder: 2 },
      ],
    })
    assert.deepEqual(committed.rows, [
      { key: projectKey("p1"), depth: 0 },
      { key: projectKey("p2"), depth: 0 },
      { key: noteKey("a"), depth: 0 },
      { key: anchoredChatKey("a", "c"), depth: 0 },
    ])
  })
})

it("keeps an independently opened note chat reachable before its note loads",()=>{
 const input={projects:[],looseChats:[{_id:"chat",noteId:"note",updatedAt:3}],chatsByProject:{},notesByProject:{},counts:{}}
 const chat={key:anchoredChatKey("note","chat"),depth:0}
 assert.deepEqual(buildFileTree({...input,looseNotes:[]}),[chat])
 assert.deepEqual(buildFileTree({...input,looseNotes:[{_id:"note",updatedAt:1}]}),[{key:noteKey("note"),depth:0},chat])
})
