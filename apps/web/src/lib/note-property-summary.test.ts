import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { notePropertySummary } from "./note-property-summary.ts"

describe("notePropertySummary", () => {
  it("returns nothing when the note has no properties", () => {
    assert.equal(
      notePropertySummary({
        projectName: "  ",
        type: "",
        status: null,
        tags: [],
      }),
      null,
    )
  })

  it("joins the filled values in page order", () => {
    assert.equal(
      notePropertySummary({
        projectName: "Noema",
        type: "schema/edges",
        status: "active",
        tags: ["design"],
      }),
      "Noema · schema/edges · Active · design",
    )
  })

  it("counts more than one tag", () => {
    assert.equal(
      notePropertySummary({ tags: ["a", "b"] }),
      "2 tags",
    )
  })
})
