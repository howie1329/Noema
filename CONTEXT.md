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

**Note edit**:
A requested change to the note body from chat or an in-note ask. It is written when `editNote` succeeds. Undo restores the previous body while the note still matches the written body.
_Avoid_: Ghost block, silent rewrite of a note the person did not ask to change

**In-note ask**:
A paragraph whose text matches `@noema` or `@ Noema`, in any capitalization, plus a request. Enter keeps a chip in the editor, leaves that line out of the saved note, and writes the requested edit.
_Avoid_: `@type/name` typed objects, command-bar `@` jump

**Provisional property**:
A model-suggested note property (for example type or tags) shown in a muted review state until the person accepts it; unused for context, search, memory, or edges until accepted.
_Avoid_: Draft field, soft tag (unless distinguishing UI copy)

**Proposal aggressiveness**:
A global setting that only controls how much Noema auto-proposes on save (volume); it does not allow silent commit.
_Avoid_: Autopilot, auto-apply level

**Standing agent**:
A note with an accepted charter that is on duty. It watches part of the workspace and decides whether a wake is worth a run.
_Avoid_: Zap, bot, swarm, factory agent, autopilot

**Agent note**:
The note whose title is the standing agent’s name and whose body is the job, written as ordinary prose.
_Avoid_: Agent config, cron page

**Charter**:
The accepted card for a standing agent: watch set, home project, optional standing output, tools, hours, and timezone. Edits to the agent note leave the live charter in place until a new card is accepted.
_Avoid_: Automation contract, live script

**Glance**:
One cheap model choice on a wake: ignore, or start a standing run. Ignore writes nothing.
_Avoid_: Poll, heartbeat

**Standing run**:
The tool loop a glance starts. It may create notes in the home project and append the log. It files an inbox card before changing a note the person owns.
_Avoid_: Autopilot job, background chat

**Agent log**:
The note created when a charter is accepted. The standing agent may append a line after a run that wrote or asked, including after the person has edited the log.
_Avoid_: Transcript, audit trail (unless UI copy)

## Projects

**Project**:
A user-owned container for one effort, with a display name, optional instructions, and an archived flag.
_Avoid_: Folder, workspace (when meaning project), team

**Loose note**:
A note with no project assignment.
_Avoid_: Unfiled, inbox note (unless UI copy)

**Loose chat**:
A chat with no project assignment.
_Avoid_: Home chat (home chat is an entry point, not a stored type)

**Project home**:
The main-pane surface for one project: a compact metadata strip (name, instructions), recent notes and chats in that project, and actions to create or attach work.
_Avoid_: Dashboard, project settings page

**Project tab**:
A shell tab whose top pane is project home for a specific project.
_Avoid_: Project page, folder tab

**Project chat**:
A chat assigned to a project with no note scope (`projectId` set, no `noteId`).
_Avoid_: Lens, thread

**Note-scoped project chat**:
A chat assigned to both a note and that note’s project (`noteId` and `projectId` set).
_Avoid_: Side panel (the rail is chrome, not the chat type)

**Archived project**:
A project marked archived; it appears in the sidebar’s archived section, not the main project list, and should not receive new assignments by default.
_Avoid_: Deleted, trashed project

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
