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
