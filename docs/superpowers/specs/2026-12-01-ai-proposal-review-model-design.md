# AI proposal / review model — design

> Status: superseded. On Dec 9, 2026 a requested edit started writing through `editNote`. On Dec 12, 2026 the product direction moved to `docs/PRODUCT_BRIEF.md`: `@Noema` is model judgment from the prompt, not only an edit. This file records the accept-before-write design.

Date: 2026-12-01  
Status: draft (awaiting user review)  
Source: generalized usage story (project → notes → `@ Noema` / chat), locked in product conversation 2026-12-01

## Goal

Define how Noema proposes help around notes so the assistant can scaffold and edit without silently owning the user’s structure or prose. On-save proposals scale with a global volume (aggressiveness) setting; **commitment** always requires an explicit accept (or equivalent dismiss/reject).

This is a **product behavior** spec. It updates the brief’s review-first rules and names shared surfaces. It does **not** schedule a single implementation milestone for everything below.

## Motivating story (generalized)

1. Open Noema and start a **project** (e.g. a bill-splitter app).
2. Create loose notes (vision, stack, scraps).
3. On save, Noema may **propose** properties and light structure according to a global aggressiveness setting.
4. Ask for deeper help via **`@ Noema` in the note body** or via **AI chat** scoped to the work.
5. Note-body changes from either path appear as **ghost blocks** with Accept / Reject / Explain.
6. Provisional properties stay grayed until accepted; they are unused until then.
7. Auto-linking **edges** follow the same accept/reject rule (later milestone).

## Locked decisions

| Decision | Choice |
| --- | --- |
| On-save AI | Auto-**propose** into review UI; never auto-**commit** |
| Global setting | Controls **how much** is proposed (volume / aggressiveness) only |
| When proposals run | Not a separate setting for now — on-save proposals exist; `@ Noema` and chat remain explicit ask surfaces |
| Properties | Provisional (e.g. grayed); accept (hover or equivalent) to stick; **unused until accepted** |
| Note body from `@ Noema` | Ghost blocks + Accept / Reject / Explain |
| Note body from chat | **Same** ghost-block surface (one edit-review system) |
| Existing prose | Never silently rewritten; body changes only via ghost review |
| Edges / auto-linking | Review-only accept / reject / never-link; unused until accepted; **later** |
| Bad proposals | Dismiss individual proposals; undo of an AI proposal pass and/or version history as safety net |
| Scope of this doc | Product rules + surfaces; not full UX chrome for settings labels or edge review UI |

## Core rule

**Propose freely (per aggressiveness). Commit only on accept.**

Anything the model invents for structure, properties, relationships, or note body stays in a review state until the user accepts it. Rejected or dismissed proposals do not linger as truth. Unaccepted proposals must not be treated as workspace truth for chat context, search ranking, memory, or relationship graphs.

## Surfaces

### 1. Global aggressiveness setting

A workspace-global setting that only changes **proposal volume** on save (and any analogous background propose passes later).

Illustrative scale (labels not final):

| Level | What may be proposed |
| --- | --- |
| Low | Sparse metadata guesses (type, a few tags) |
| Medium | Metadata + light structure (empty section headings / slots in unused space) |
| High | Metadata + richer structure stubs and more ghost-block suggestions in empty regions |

All levels still land as **review**, not silent commit. Exact tier names and copy are out of scope here.

### 2. Provisional properties

- Shown on the note (e.g. grayed / muted) while `proposed`.
- User accepts to make them stick (`accepted`); dismiss/reject clears them from the note’s committed property set.
- Until accepted: **not** used in chat context assembly, search, memory extraction inputs that depend on “true” properties, or edge suggestion features that key off committed type/tags.
- Interaction sketch: hover (or focus) reveals Accept / Dismiss; accepting promotes the property to normal styling and committed storage.

### 3. In-note `@ Noema`

- Users can invoke the assistant **from the note body** with `@ Noema` (alongside normal AI chat).
- Deeper help that would change the note body returns **ghost blocks** in the document: Accept / Reject / Explain.
- This is the intentional ask path for writing help; it shares the edit-review widget with chat-originated edits.

Open product detail (do not block this spec): exact trigger UX (`@ Noema` chip vs slash “Ask Noema” vs selection “Ask AI”) may converge on one system; behavior after the ask is locked as ghost review.

### 4. AI chat → same ghost blocks

- Conversational chat remains a first-class surface (project- and note-scoped chats as the roadmap delivers them).
- When the user asks chat to change a note, proposed body edits appear as the **same** ghost blocks on that note — not a silent `update_note` commit, and not a chat-only “apply” that bypasses review.
- Chat may still explain, outline, or discuss without editing; only body mutations go through ghost review.

### 5. Edges (later)

- AI-proposed relationships stay in `proposed` until Accept / Reject / Never-link (`blocked`), per the product brief’s three-layer model.
- Unaccepted edges are not real navigation links and are not injected as accepted relationship context into chat.
- Review queue and per-note suggested-links UI remain future work; this spec only locks the **review-only** rule so on-save aggressiveness never silently creates edges.

## Recovery

| Mechanism | Role |
| --- | --- |
| Per-proposal dismiss / reject | Immediate “get rid of this suggestion” |
| Undo of an AI proposal pass | Revert a batch of proposals from a save/ask turn where practical |
| Version history | Deeper safety net once note history exists (roadmap notes polish) |

Prefer dismiss + pass-level undo for proposal UX; version history covers mistakes that landed after accept or that undo cannot cover.

## Relationship to current software

| Piece | Today | This model |
| --- | --- | --- |
| Projects | Not built (0.3) | Required for the motivating story; unchanged as a milestone |
| Notes + editor | Built (0.1) | Host for provisional properties + ghost blocks |
| Note-scoped chat rail | Built | Ask surface; edits must gain ghost review later |
| Streaming chat | Built (0.2) | Must not silently commit note body updates |
| In-note edit review | Not built (killer AI feature) | Primary body-mutation UX; triggered by `@ Noema` and by chat |
| Properties / aggressiveness setting | Not built | New product rules above |
| Edges / review queue | Not built | Later; review-only locked here |
| Memory / search / context chip | Later milestones | Must respect “unused until accepted” for properties and edges |

## Brief conflicts resolved by this doc

These replace earlier readings of the brief where they disagree:

1. **Silent fill on save** — rejected. On-save help is **proposal**, not commit.
2. **Chat `update_note` (undoable)** — body updates from chat go through **ghost review** first; undo alone is not enough as the primary trust model for prose.
3. **Killer feature trigger** — not only selection toolbar; includes **`@ Noema` in the note** and **chat-originated** edit proposals into the same widget.
4. **Aggressiveness** — user-controlled volume setting; does not weaken accept gates.

Unchanged from the brief: explicit folders/`[[links]]` remain user-owned truth; AI edges stay a separate layer; Violet only for AI; Markdown as source of truth for committed note body.

## Implementation phasing (guidance only)

Not a build plan — ordering so docs and milestones stay coherent:

1. **Edit-review widget** (ghost blocks) for in-note asks, then wire chat mutations through it.
2. **Provisional properties** + unused-until-accepted enforcement in any context builders.
3. **Aggressiveness setting** + on-save propose job (agent server), volume tiers.
4. **Projects / scoped chat context** (0.3) so the motivating story works end-to-end.
5. **Edges + review queue** (later numbered slot).
6. **Version history** as recovery backstop.

## Out of scope

- Final settings copy and control layout
- Exact `@` parser rules vs `@type/name` objects (still an open brief question)
- Composio, web tools, memory extraction details
- Graph view
- Mobile-specific proposal chrome beyond “same rules”
- Schema field lists for properties (type, tags, status, etc.) — follow brief when implementing

## Done when (for adopting this product model)

1. PRODUCT_BRIEF (or this spec as linked source of truth) states propose-vs-commit, shared ghost review, provisional properties, aggressiveness-as-volume, and edges review-only.
2. Future feature specs for edit review, properties, on-save propose, and edges **cite this model** instead of inventing silent-apply paths.
3. No implementation is required for this doc itself to be “done.”
