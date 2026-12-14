# Noema

Noema is one workspace for notes and chat. The sidebar combines shortcuts with the Workspace tree the agent keeps organized. Capture, reminders, and handing work off as a file sit on that tree.

Direction: [`docs/PRODUCT_BRIEF.md`](docs/PRODUCT_BRIEF.md).

## Language

**Marketing page**:
The public page where someone who does not yet have an account meets Noema.
_Avoid_: Landing page, Home, splash

**Home**:
The in-app place that opens onto the whole signed-in workspace.
_Avoid_: Marketing page, dashboard

**Prospective tester**:
A person who already keeps notes and uses a chatbot, does not yet know Noema, and would be on the invite list.
_Avoid_: Customer, visitor, user

## Notes

**Note**:
A user-owned document in the workspace with a display title, a Markdown body, and a last-updated time.
_Avoid_: Page, document (unless distinguishing from chat), file

**Note body**:
The canonical Markdown source for a note’s main content, stored separately from the display title. A PDF, a download, and a file sent to a repo are exports of this Markdown.
_Avoid_: Content, plaintext, ProseMirror document, JSON

**Document title**:
The short label for a note shown in tabs, lists, and the editor heading; not inferred from the first heading in the note body.
_Avoid_: H1, filename, subject line

**Note embedding**:
A representation of a note’s meaning derived from its document title and note body, independent of its organizational placement.

**Related notes**:
Notes whose meaning is similar to the current note, regardless of whether they share words or belong to the same folder.

**Hybrid search**:
A workspace search that combines matches on written words with matches on meaning.

**Semantic match**:
A result whose meaning is relevant to a search query, even when the wording differs.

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
_Avoid_: Hash tags in the body

**Note edit**:
One result of an in-note ask or a chat: a requested change to the note body. The running app writes it when `editNote` succeeds. Undo restores the previous body while the note still matches the written body.
_Avoid_: The only meaning of `@Noema`, ghost block

**In-note ask**:
A paragraph whose text addresses Noema (`@noema` or `@ Noema`, any capitalization) plus a request. The model reads the request. A reminder becomes an inbox item and the note text stays as written. Research may stay in the note, become a new note, or land in an existing folder. An export produces a file. A request to change the writing is a note edit. Standing behavior lives in the prompt. Enter leaves that line out of the saved note.
_Avoid_: A hardcoded verb table, `@type/name` typed objects, command-bar `@` jump

## Tree

**Folder**:
A directory in the sidebar tree. The agent may create one when filing.
_Avoid_: Database, notebook

**Project**:
A folder in the sidebar tree for one effort. Notes and chats inside it stay separate items.
_Avoid_: Team, database, a container type distinct from a folder

**Loose note**:
A note that sits outside any folder.
_Avoid_: Unfiled, inbox item

**Loose chat**:
A chat that sits outside any folder.
_Avoid_: Home chat (home is an entry point, not a stored type)

**Filing**:
A pass that runs after a note has been quiet or a chat turn has finished, and only once that item has an embedding. A confident match moves the item and adds an inbox item with undo. A weak match stays put and stays quiet.
_Avoid_: Delete, merge chats, sort on every keystroke

**Vault**:
The one library of uploaded files for the account, opened from a sidebar link. Images and PDFs come first. A file added in a chat lives here so another chat or device can use it.
_Avoid_: A folder in the note tree, per-project vaults, chat-only attachment

## Inbox and agents

**Inbox**:
A large popover for what is on your plate and what just happened: upcoming reminders, filing moves with undo, research that is ready, and things the agent found interesting. You cycle and clear. It is not its own page.
_Avoid_: Notification toast, a destination route, the review queue

**Reminder**:
An upcoming inbox item created from an in-note ask or from capture. The source note stays attached as context. The note text stays as written.
_Avoid_: A note edit, a calendar event (unless a later connection creates one)

**Agent**:
A named instruction with a scope, a trigger, and the connections it may use. A person can create one. An agent may schedule another when asked or when it fits. This is later than the foundation.
_Avoid_: Automation note, accept-card contract, a cron with no instruction

## Chats

**Project home**:
The main-pane surface for one project folder: name, instructions, and the notes and chats in that folder.
_Avoid_: Dashboard, project settings page

**Project chat**:
A chat filed in a project folder with no note scope.
_Avoid_: Lens, thread

**Note-scoped chat**:
A chat tied to a note. It is its own row beside that note, and it still carries the note’s project until filing exists.
_Avoid_: Side panel (the rail is chrome, not the chat type)

## App shell

**Sidebar**:
Pinned and Recent shortcuts above the Workspace tree. The account menu holds appearance and sign out. Inbox, Vault, and Agents are previews.
_Avoid_: Dashboard, Home / Chats / Library tabs


**Pinned**:
Account-wide shortcuts to notes, chats, and folders in the order added. Pinning leaves the original item in place.

**Recent**:
Up to five unpinned notes and chats opened by the person across devices. Search uses the same list. Background activity leaves it unchanged.
