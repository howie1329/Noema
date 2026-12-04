import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  applyMenuAssign,
  applyTreeMove,
  commitTreeMove,
  inheritProjectId,
  isTreePickupDisabled,
  noteKey,
  parseTreeKey,
  placeOfRow,
  projectKey,
  showAllKey,
  toTreeRows,
  treeMoveFromRows,
  withoutLooseNotes,
} from "./sidebar-project-tree.ts"

describe("tree keys", () => {
  it("round-trips project and note keys", () => {
    assert.deepEqual(parseTreeKey(projectKey("proj_1")), {
      kind: "project",
      id: "proj_1",
    })
    assert.deepEqual(parseTreeKey(noteKey("notes_1")), {
      kind: "note",
      id: "notes_1",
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

describe("pickup and loose rows", () => {
  it("only notes can be picked up", () => {
    assert.equal(isTreePickupDisabled(noteKey("n1")), false)
    assert.equal(isTreePickupDisabled(projectKey("p1")), true)
    assert.equal(isTreePickupDisabled(showAllKey("p1")), true)
  })

  it("drops depth-0 notes from the tree after an outdent", () => {
    const rows = [
      { key: projectKey("p1"), depth: 0 },
      { key: noteKey("n1"), depth: 0 },
      { key: projectKey("p2"), depth: 0 },
    ]
    assert.deepEqual(withoutLooseNotes(rows), [
      { key: projectKey("p1"), depth: 0 },
      { key: projectKey("p2"), depth: 0 },
    ])
  })
})

describe("applyMenuAssign", () => {
  const rows = toTreeRows({
    projects: [{ _id: "p1" }, { _id: "p2" }],
    notesByProject: {
      p1: [{ _id: "a" }],
      p2: [{ _id: "c" }],
    },
    counts: { p1: 1, p2: 1 },
  })

  it("appends a note onto the destination project", () => {
    assert.deepEqual(applyMenuAssign("a", "p2", rows), {
      noteId: "a",
      projectId: "p2",
      siblingOrders: [
        { noteId: "c", sidebarOrder: 0 },
        { noteId: "a", sidebarOrder: 1 },
      ],
    })
  })

  it("clears the project when moving to Loose", () => {
    assert.deepEqual(applyMenuAssign("a", null, rows), {
      noteId: "a",
      projectId: null,
      siblingOrders: [],
    })
  })
})

describe("toTreeRows", () => {
  it("emits project rows and children only when notes are provided", () => {
    const rows = toTreeRows({
      projects: [{ _id: "p1" }, { _id: "p2" }],
      notesByProject: {
        p1: [{ _id: "n1" }, { _id: "n2" }],
      },
      counts: { p1: 2, p2: 1 },
    })
    assert.deepEqual(rows, [
      { key: projectKey("p1"), depth: 0 },
      { key: noteKey("n1"), depth: 1 },
      { key: noteKey("n2"), depth: 1 },
      { key: projectKey("p2"), depth: 0 },
    ])
  })

  it("caps children and appends a show-all row when count exceeds the cap", () => {
    const notes = Array.from({ length: 26 }, (_, index) => ({
      _id: `n${index}`,
    }))
    const rows = toTreeRows({
      projects: [{ _id: "p1" }],
      notesByProject: { p1: notes },
      counts: { p1: 26 },
      cap: 24,
    })
    assert.equal(rows.length, 1 + 24 + 1)
    assert.equal(rows[24]?.key, noteKey("n23"))
    assert.equal(rows[25]?.key, showAllKey("p1"))
    assert.equal(rows[25]?.depth, 1)
  })
})

describe("applyTreeMove", () => {
  const rows = toTreeRows({
    projects: [{ _id: "p1" }, { _id: "p2" }],
    notesByProject: {
      p1: [{ _id: "a" }, { _id: "b" }],
      p2: [{ _id: "c" }],
    },
    counts: { p1: 2, p2: 1 },
  })

  it("reorders siblings in the same project", () => {
    const patch = applyTreeMove(
      { key: noteKey("a"), parent: projectKey("p1"), index: 1 },
      rows,
    )
    assert.deepEqual(patch, {
      noteId: "a",
      projectId: "p1",
      siblingOrders: [
        { noteId: "b", sidebarOrder: 0 },
        { noteId: "a", sidebarOrder: 1 },
      ],
    })
  })

  it("assigns a note to another project at the given index", () => {
    const patch = applyTreeMove(
      { key: noteKey("a"), parent: projectKey("p2"), index: 0 },
      rows,
    )
    assert.deepEqual(patch, {
      noteId: "a",
      projectId: "p2",
      siblingOrders: [
        { noteId: "a", sidebarOrder: 0 },
        { noteId: "c", sidebarOrder: 1 },
      ],
    })
  })

  it("makes a note loose when parent is null", () => {
    const patch = applyTreeMove(
      { key: noteKey("a"), parent: null, index: 0 },
      rows,
    )
    assert.deepEqual(patch, {
      noteId: "a",
      projectId: null,
      siblingOrders: [],
    })
  })

  it("refuses moving a project or show-all row", () => {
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
  })

  it("infers parent and index from the flattened rows", () => {
    assert.deepEqual(placeOfRow(noteKey("b"), rows), {
      key: noteKey("b"),
      parent: projectKey("p1"),
      index: 1,
    })
    assert.deepEqual(placeOfRow(noteKey("a"), rows), {
      key: noteKey("a"),
      parent: projectKey("p1"),
      index: 0,
    })
  })

  it("refuses nesting a note under a note", () => {
    assert.equal(
      applyTreeMove(
        { key: noteKey("a"), parent: noteKey("c"), index: 0 },
        rows,
      ),
      null,
    )
  })
})

describe("treeMoveFromRows", () => {
  it("treats a depth-0 note sitting on a project row as a drop onto that project", () => {
    const dropped = [
      { key: projectKey("p1"), depth: 0 },
      { key: projectKey("p2"), depth: 0 },
      { key: noteKey("a"), depth: 0 },
    ]
    assert.deepEqual(treeMoveFromRows(noteKey("a"), dropped), {
      key: noteKey("a"),
      parent: projectKey("p2"),
      index: 0,
    })
  })

  it("keeps a depth-0 note after another project's children as loose", () => {
    const dropped = [
      { key: projectKey("p1"), depth: 0 },
      { key: projectKey("p2"), depth: 0 },
      { key: noteKey("c"), depth: 1 },
      { key: noteKey("a"), depth: 0 },
    ]
    assert.deepEqual(treeMoveFromRows(noteKey("a"), dropped), {
      key: noteKey("a"),
      parent: null,
      index: 0,
    })
  })
})

describe("commitTreeMove", () => {
  it("nests a note dropped onto a collapsed project so it stays visible", () => {
    const dropped = [
      { key: projectKey("p1"), depth: 0 },
      { key: projectKey("p2"), depth: 0 },
      { key: noteKey("a"), depth: 0 },
    ]
    const committed = commitTreeMove(noteKey("a"), dropped)
    assert.deepEqual(committed?.patch, {
      noteId: "a",
      projectId: "p2",
      siblingOrders: [{ noteId: "a", sidebarOrder: 0 }],
    })
    assert.deepEqual(committed?.rows, [
      { key: projectKey("p1"), depth: 0 },
      { key: projectKey("p2"), depth: 0 },
      { key: noteKey("a"), depth: 1 },
    ])
  })
})
