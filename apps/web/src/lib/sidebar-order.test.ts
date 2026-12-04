import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  TREE_CHILD_CAP,
  sortSidebarNotes,
} from "../../../../convex/lib/sidebar_order.ts"

describe("sortSidebarNotes", () => {
  it("puts ordered notes first by sidebarOrder, then unordered by updatedAt desc", () => {
    const notes = [
      { id: "u-old", updatedAt: 1 },
      { id: "o-2", sidebarOrder: 2, updatedAt: 9 },
      { id: "u-new", updatedAt: 8 },
      { id: "o-0", sidebarOrder: 0, updatedAt: 3 },
      { id: "o-1", sidebarOrder: 1, updatedAt: 4 },
    ]
    assert.deepEqual(
      sortSidebarNotes(notes).map((note) => note.id),
      ["o-0", "o-1", "o-2", "u-new", "u-old"],
    )
  })

  it("breaks ties on the same sidebarOrder by updatedAt desc", () => {
    const notes = [
      { id: "older", sidebarOrder: 0, updatedAt: 1 },
      { id: "newer", sidebarOrder: 0, updatedAt: 5 },
    ]
    assert.equal(sortSidebarNotes(notes)[0]?.id, "newer")
  })
})

describe("TREE_CHILD_CAP", () => {
  it("is 24", () => {
    assert.equal(TREE_CHILD_CAP, 24)
  })
})
