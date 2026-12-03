import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  applyTreeMove,
  noteKey,
  parseTreeKey,
  projectKey,
  showAllKey,
  toTreeRows,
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
