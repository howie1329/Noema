# Note properties (Convex) Implementation Plan

Status: implemented. Historical plan, not a description of the current app.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist note Type, Status, and Tags on Convex `notes` with normalized create/update APIs and no UI.

**Architecture:** Pure normalize helpers in `convex/lib/note_properties.ts`; flat optional fields on `notes`; `notes.update` merges then `db.replace` so cleared `type`/`status`/empty tags are absent from the document. Created/Updated stay `_creationTime` / `updatedAt`.

**Tech Stack:** Convex schema + mutations (`convex/`), Node built-in test runner (same pattern as `apps/web/src/lib/sidebar-recent.test.ts`).

## Global Constraints

- Spec: [docs/superpowers/specs/2026-12-01-note-properties-design.md](../specs/2026-12-01-note-properties-design.md)
- No properties UI, autofill, `projectId`, edges, or new indexes
- Invalid `status` rejected by Convex arg validators (`v.union(noteStatus, v.null())`) — never stored
- Empty tags after normalize → omit field (not `[]`)
- Follow existing Convex call style in this repo: `ctx.db.patch(id, …)` / `ctx.db.replace(id, …)` (id first)
- Do not invent npm scripts; do not commit secrets

## File map

| Path | Responsibility |
| --- | --- |
| `convex/lib/note_properties.ts` | Status literals/validator + `normalizeNoteType` / `normalizeNoteTags` / merge helper for writes |
| `apps/web/src/lib/note_properties.test.ts` | Node unit tests (outside `convex/` so deploy does not bundle them) |
| `convex/schema.ts` | Add optional `type`, `status`, `tags` on `notes` |
| `convex/notes.ts` | Extend `noteDoc`, create/update args + write path |
| `CONTEXT.md` | Glossary: note type, note status, note tags |

---

### Task 1: Normalize helpers + tests

**Files:**
- Create: `convex/lib/note_properties.ts`
- Create: `apps/web/src/lib/note_properties.test.ts`

### Task 2: Schema + notes API

**Files:**
- Modify: `convex/schema.ts`
- Modify: `convex/notes.ts`

### Task 3: Glossary

**Files:**
- Modify: `CONTEXT.md`

### Task 4: Verify

- `node --experimental-strip-types --test apps/web/src/lib/note_properties.test.ts`
- `pnpm typecheck`