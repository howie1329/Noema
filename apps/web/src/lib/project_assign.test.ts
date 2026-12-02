import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  normalizeProjectName,
  ProjectAssignError,
} from "../../../../convex/lib/project_assign.ts"

describe("normalizeProjectName", () => {
  it("trims and returns name", () => {
    assert.equal(normalizeProjectName("  Bill splitter  "), "Bill splitter")
  })

  it("throws when empty after trim", () => {
    assert.throws(() => normalizeProjectName("  "), ProjectAssignError)
  })
})