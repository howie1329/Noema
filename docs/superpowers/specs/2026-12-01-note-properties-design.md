# Note properties (Convex fields) — Design

Date: 2026-12-01  
Status: Approved for implementation planning  
Scope: Schema + Convex note APIs only (no UI, no autofill)

## Goal

Add the first real note property fields to Convex so Type, Status, and Tags persist on notes. Created and Updated stay derived from existing timestamps. Project and Linked-from stay out until those systems exist. Autofill and properties UI placement are explicitly later.

## Decisions

| Topic | Decision |
| --- | --- |
| Property set | Type, Status, Tags stored; Created/Updated derived; Project deferred; Linked-from deferred |
| Storage shape | Flat optional fields on `notes` (not nested `properties`, not a side table) |
| Type | Optional freeform `string`; normalize trim + strip one leading `@`; empty → clear |
| Status | Optional shared enum: `draft` \| `active` \| `blocked` \| `done` \| `archived` |
| Tags | Optional `string[]`; normalize in mutations: trim, lowercase, drop empty, dedupe (first-seen order) |
| Project | Not on the note doc until 0.3 (`projectId`) |
| Linked from | Not stored; derived later from edges |
| Delivery | Convex only — no editor/sidebar UI in this slice |
| Autofill | Out of scope |

## Data model

Extend `notes` in `convex/schema.ts`:

```ts
notes: defineTable({
  userId: v.id("users"),
  title: v.string(),
  body: v.string(),
  type: v.optional(v.string()),
  status: v.optional(noteStatus), // draft | active | blocked | done | archived
  tags: v.optional(v.array(v.string())),
  updatedAt: v.number(),
})
```

Derived (not new columns):

- **Created** → `_creationTime`
- **Updated** → `updatedAt` (bumped on title, body, or property patches)

Existing notes remain valid: all new fields are optional; no backfill.

No new indexes in this slice. A later filter UI may add `by_userId_and_status` (and similar).

## Convex API

Update the shared `noteDoc` validator so `notes.list` and `notes.get` return the new fields.

### `notes.create`

Optional args: `type`, `status`, `tags`.  
Defaults: omit property fields until set (do not write empty `tags: []` on bare creates) so new notes match legacy docs.

### `notes.update`

Optional patch args: `type`, `status`, `tags` (alongside existing `title` / `body`).  
Any successful patch bumps `updatedAt`.

**Clearing:**

- Mutation args accept `null` for `type` and `status` to mean clear.
- Cleared `type` / `status` must be **absent** from the stored document (not stored as `null`), via `replace` or equivalent omit-then-write — plain `patch({ type: undefined })` is not relied on.
- `tags: []` clears tags (stored as `[]` or field omitted; pick **omit empty tags** on write so “no tags” matches legacy notes).

**Normalization** (one shared helper used by create and update):

| Field | Rules |
| --- | --- |
| `type` | Trim; strip a single leading `@` if present; empty after trim → clear |
| `status` | Must be one of the enum literals, or clear |
| `tags` | Map trim → lowercase → drop empties → dedupe preserving first-seen order |

Auth unchanged: owner-only via existing `requireCurrentUser` / `requireOwnedNote` helpers.

## Out of scope

- Properties UI (under title, right sidebar, or elsewhere)
- Silent AI autofill / light structure on save
- `projectId` / projects table
- Linked-from counts and edges
- Types / typed-objects table and `@` autocomplete
- Sidebar filtering by status or tags
- New indexes until a consumer needs them

## Testing

- Unit tests for the normalize helper: type `@Foo` → `Foo`, blank type clears, tag case/dedupe/empty drop, invalid status rejected or cleared per helper contract.
- Repo bar for this pass: helper tests + `pnpm` typecheck for touched packages. Add Convex function tests only if an existing pattern is already in use nearby.

## Glossary (add to CONTEXT.md in implementation)

- **Note type**: Optional freeform label on a note. Stored without a required `@` prefix; UI may display `@type/…`.
- **Note status**: Optional lifecycle value on a note: `draft`, `active`, `blocked`, `done`, or `archived`.
- **Note tags**: Normalized string labels on a note (lowercase, trimmed, unique).

## Done when

- Schema and note validators include `type`, `status`, `tags`.
- Create/update apply normalization and clearing rules above.
- List/get return the new fields.
- Normalize helper is covered by unit tests; typecheck passes.
- No properties UI ships in this slice.
