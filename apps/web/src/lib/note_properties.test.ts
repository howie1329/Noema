import assert from "node:assert/strict"
import { describe, it } from "node:test"

import type { Doc, Id } from "../../../../convex/_generated/dataModel.ts"
import {
  buildNoteFields,
  normalizeNoteTags,
  normalizeNoteType,
} from "../../../../convex/lib/note_properties.ts"

function existingNote(
  partial: Partial<
    Pick<
      Doc<"notes">,
      "title" | "body" | "type" | "status" | "tags" | "projectId" | "sidebarOrder"
    >
  > = {},
): Pick<
  Doc<"notes">,
  "userId" | "title" | "body" | "type" | "status" | "tags" | "projectId" | "sidebarOrder"
> {
  return {
    userId: "users_1" as Id<"users">,
    title: partial.title ?? "Title",
    body: partial.body ?? "",
    type: partial.type,
    status: partial.status,
    tags: partial.tags,
    projectId: partial.projectId,
    sidebarOrder: partial.sidebarOrder,
  }
}

describe("normalizeNoteType", () => {
  it("strips one leading @ and trims", () => {
    assert.equal(normalizeNoteType("@schema/edges"), "schema/edges")
    assert.equal(normalizeNoteType("  @schema/edges  "), "schema/edges")
  })

  it("returns undefined for blank or null (clear)", () => {
    assert.equal(normalizeNoteType("  "), undefined)
    assert.equal(normalizeNoteType(""), undefined)
    assert.equal(normalizeNoteType(null), undefined)
  })
})

describe("normalizeNoteTags", () => {
  it("lowercases, trims, dedupes, drops empty", () => {
    assert.deepEqual(normalizeNoteTags(["AI", " ai ", "", "Beta", "AI"]), [
      "ai",
      "beta",
    ])
  })

  it("returns empty array when nothing remains", () => {
    assert.deepEqual(normalizeNoteTags(["", "  "]), [])
  })
})

describe("buildNoteFields", () => {
  it("clears type via null and omits empty tags", () => {
    const result = buildNoteFields(
      existingNote({ type: "schema/edges", tags: ["old"] }),
      {
        type: null,
        tags: [],
        updatedAt: 99,
      },
    )
    assert.equal(result.updatedAt, 99)
    assert.equal(result.title, "Title")
    assert.equal("type" in result, false)
    assert.equal("tags" in result, false)
  })

  it("preserves properties when patch omits them", () => {
    const result = buildNoteFields(
      existingNote({
        type: "schema/edges",
        status: "active",
        tags: ["ai"],
      }),
      {
        title: "Renamed",
        updatedAt: 100,
      },
    )
    assert.equal(result.title, "Renamed")
    assert.equal(result.type, "schema/edges")
    assert.equal(result.status, "active")
    assert.deepEqual(result.tags, ["ai"])
  })

  it("normalizes incoming type and tags", () => {
    const result = buildNoteFields(existingNote(), {
      type: "@foo",
      status: "draft",
      tags: ["X", "x"],
      updatedAt: 1,
    })
    assert.equal(result.type, "foo")
    assert.equal(result.status, "draft")
    assert.deepEqual(result.tags, ["x"])
  })

  it("preserves sidebarOrder when the patch omits it", () => {
    const result = buildNoteFields(
      existingNote({ sidebarOrder: 3 }),
      { updatedAt: 1 },
    )
    assert.equal(result.sidebarOrder, 3)
  })

  it("clears sidebarOrder via null", () => {
    const result = buildNoteFields(
      existingNote({ sidebarOrder: 3 }),
      { sidebarOrder: null, updatedAt: 1 },
    )
    assert.equal("sidebarOrder" in result, false)
  })
})