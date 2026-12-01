# Noema

Noema is a personal AI workspace: the place a person thinks, writes, and gets things done, which gets smarter the more they use it.

## Language

**Marketing page**:
The public page where someone who does not yet have an account meets Noema.
_Avoid_: Landing page, Home, splash

**Home**:
The in-app place that opens onto the whole workspace.
_Avoid_: Marketing page, dashboard

**Prospective tester**:
A person who already keeps notes and uses a chatbot, does not yet know Noema, and would be on the invite list.
_Avoid_: Customer, visitor, user

## Notes

**Note**:
A user-owned document in the workspace with a display title, a Markdown body, and a last-updated time.
_Avoid_: Page, document (unless distinguishing from chat), file

**Note body**:
The canonical Markdown source for a note’s main content, stored separately from the display title.
_Avoid_: Content, plaintext, ProseMirror document, JSON

**Document title**:
The short label for a note shown in tabs, lists, and the editor heading; not inferred from the first heading in the note body.
_Avoid_: H1, filename, subject line

**Note editor**:
The in-app surface where a person reads and changes a note’s document title and note body.
_Avoid_: Viewer, textarea, document pane

**Note type**:
An optional freeform label on a note. Stored without a required `@` prefix; the UI may display `@type/…`.
_Avoid_: Typed object (until a types system exists), document type

**Note status**:
An optional lifecycle value on a note: `draft`, `active`, `blocked`, `done`, or `archived`.
_Avoid_: Message status, chat state

**Note tags**:
Normalized string labels on a note (lowercase, trimmed, unique).
_Avoid_: Hash tags in the body, provisional tags (until autofill UI exists)

**Ghost block**:
An in-note AI proposed edit shown as a reviewable diff or suggestion with Accept, Reject, or Explain; not part of committed note body until accepted.
_Avoid_: Autocomplete, ghost text (reserved for optional inline autocomplete), silent apply

**Provisional property**:
A model-suggested note property (for example type or tags) shown in a muted review state until the person accepts it; unused for context, search, memory, or edges until accepted.
_Avoid_: Draft field, soft tag (unless distinguishing UI copy)

**Proposal aggressiveness**:
A global setting that only controls how much Noema auto-proposes on save (volume); it does not allow silent commit.
_Avoid_: Autopilot, auto-apply level

**Automation note**:
A normal note (workspace or project) where a person lists recurring workflow intents in prose for the assistant to propose as schedule cards.
_Avoid_: Zap, recipe, macro (unless UI copy), cron config page

**Automation contract**:
The accepted schedule/workflow card: when it runs, what tools/sources it may use, and the output plan; runs follow this until the automation note is re-proposed and re-accepted.
_Avoid_: Live script, autopilot job

## App shell

**Home** (glossary):
The in-app place that opens onto the whole signed-in workspace—not the same thing as the sidebar tab named Home.

**Sidebar Home**:
The sidebar tab that orients someone in the workspace through recent notes and recent chats.
_Avoid_: Dashboard, Browse (as a tab rename)

**Sidebar Chats**:
The sidebar tab that lists the person’s chats.
_Avoid_: Lens, Ask Noema (the rail panel)

**Sidebar Library**:
The sidebar tab that lists the person’s notes.
_Avoid_: Files, All documents
