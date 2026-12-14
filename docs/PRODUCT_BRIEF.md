# Noema — Product Brief

Last updated: Dec 12, 2026

This file is the product direction. It replaces the Dec 9 brief. Auto-linking as the differentiator, the review-queue trust model, the locked 0.0.1–1.0 roadmap, and the rule to ship one AI feature and resist scope creep are retired. Older specs under `docs/superpowers/specs/` record earlier decisions. Where they disagree with this file, this file wins.

## What it is

Noema is one workspace for notes and chat. It is the place you write, ask, and keep work organized, and the place that context leaves from when you need a file somewhere else.

The product has one shape and a fixed order:

1. **Foundation.** A file tree of notes, chats, and folders. Filing that keeps the tree organized. One vault. An inbox. Notes stored as Markdown.
2. **Capture.** Say what today needs. Get a note and reminders.
3. **Handoff.** Turn that context into a Markdown file, a PDF, or a file in a repo.
4. **Later ring.** Agents with connections, memory, email and Slack, dictation, and mobile and desktop.

Web is what we build now. Mobile and desktop are part of the product after the web workspace is this. A rewrite of the app, including the stack, is allowed when it gets closer to this direction.

## Foundation

The tree has to be solid before capture or handoff.

### Sidebar

The sidebar has three collapsible sections. Pinned keeps shortcuts to notes, chats, and folders in the order added. Recent shows up to five unpinned notes and chats the person last opened. Workspace holds the full tree, including loose notes and chats.

Pins and recent activity follow the account across devices. Opening an item or saving a new draft updates history. Filing, edits, and background work leave history alone. Moving an item preserves its shortcuts. Archived and deleted work stays out of both shortcut lists. Global search shares Recent.

Inbox, Vault, and Agents appear as disabled previews until their features ship.

- Notes, chats, and folders live in the tree. A project is a folder.
- A link opens the vault page.
- A button opens the inbox.
- An entry opens automations and custom agents.

Notes and chats are separate items. Filing one leaves the other where it is. A chat opened from a note still copies the note’s project until filing exists. See `docs/adr/0002-note-project-id-syncs-chats.md`.

### Notes

A note has a title and a Markdown body. The body is what a person edits, what the model edits, and what an export is made from. A PDF, a download, and a file written to GitHub are exports of that Markdown. See `docs/adr/0001-note-body-markdown-tiptap.md`.

### Note embeddings

After 30 seconds without a change to the document title or Markdown body, Noema sends those fields through OpenRouter for embedding. This applies to all accounts, including existing notes during backfill. Empty notes have no embedding. A move or tag change leaves the embedding intact. Saving continues if the provider is unavailable.

Review disclosure and user controls for this automatic external processing before public launch. See [the architecture decision](adr/0003-note-embeddings.md).

### Hybrid search

Global search matches words in notes, chats, messages and folder names. After a 400 ms pause, queries of 3–160 characters also go through OpenRouter to find notes by meaning. Only the search phrase is sent for that lookup. Keyword results appear first and stay available during provider outages. Exact titles come first in the combined list.

Noema keeps successful semantic results in memory for up to five minutes within the signed-in workspace. It saves no query history or query vectors. See [the search decision](adr/0004-hybrid-search.md).

### Vault

One vault per account, linked from the sidebar. Images and PDFs come first. A file added in a chat stays in the vault, so another chat or another device can use it.

### Filing

Filing runs only after the note or chat has an embedding.

- A pass runs after a note has been saved and left alone for a short quiet period, or after a chat turn finishes. It does not run on every keystroke.
- Compare the new item with the notes, chats, and folders already there.
- A confident match moves the item. The agent may create a folder when several items are clearly the same effort and that folder does not exist yet.
- The move adds an inbox item with undo.
- A weak match stays where it is and stays quiet.
- Undo puts the item back. If the agent had just created a folder and that folder is now empty, the folder goes away. That item is not filed into that folder again unless the person moves it there.
- A tidy action can run a pass on demand. Automatic filing can be turned off. Organization instructions in settings bias the match.

The agent files items and creates folders. It leaves notes and chats intact: it does not delete them, and it does not merge separate chats into one.

Note embeddings are processed in the background. Chat embeddings and automatic filing are still planned.

### Inbox

The inbox is a large popover, not its own page. You cycle through it and clear it. It is the gist of what is on your plate and what just happened in the workspace.

An item can be an upcoming reminder, a filing move with undo, research that is ready to read, or something the agent found interesting. Email and Slack arrive as the same kind of item in the later ring. Finished research is also a note in the tree. The inbox item is how you hear that it is ready.

### @Noema

A line in a note that addresses Noema is a request to the model. Standing behavior lives in the prompt. The editor does not encode a verb table.

- A reminder becomes an upcoming inbox item, with the note attached as context. The note text stays as the person wrote it.
- Research may stay in the note it was asked from, become a new note, or land in a folder that already exists for that kind of work. The model chooses. The person can follow up and tell it to move the writing.
- An export request produces a Markdown file or a PDF.
- A request to change the writing is a note edit. The running app writes that edit through `editNote`, with undo and a before/after snapshot.

Where research lands before memory exists is something we learn by trying prompts. It is not a hardcoded placement table.

## Capture

After the tree works: you open the app and say what today needs. Dictation belongs here, later. Noema writes a to-do note. Filing puts a repeated daily list into a folder such as Daily Log when that folder fits. Reminders go to the inbox, timed from the context.

## Handoff

After capture works: you build context in Noema, then ask for a Markdown file or a PDF and take it to where you build, or have that Markdown written into a GitHub repo. Composio is the path for the repo write.

## Later ring

These wait until the foundation, capture, and handoff are real.

**Agents.** A person creates an agent with instructions, a scope, a trigger, and the connections it may use. Composio supplies most outside connections. An agent may schedule another agent when asked or when it fits, including without a confirmation step. A daily brief is the example: recent notes, the inbox, and new mail, turned into something to read. Sending email, posting to Slack, or writing to GitHub still happens because a person asked, or because an agent they created has that connection.

**Memory.** Later, and still an open choice of implementation: a service such as Supermemory, or a `user.md` the model keeps current. Thumbs up and thumbs down on actions are a separate later signal for what a person liked. Filing undo is already a correction in the foundation. It does not wait on this system.

**Outside the workspace.** Email and Slack start as notifications and as writing you can do in a note or in chat. A Daytona-style computer for agents is a direction to explore, not part of the foundation.

## Running app

As of Dec 12, 2026, the deployed shape is behind this direction.

- Clerk sign-in. Convex notes, chats, and projects. A Hono agent server for model calls.
- A requested edit from note-scoped chat or an `@noema` line is written with `editNote`. Undo restores the previous body while the note still matches what was written.
- Workspace is one file tree beneath Pinned and Recent. A project is a folder. Notes and chats are sibling rows. A chat opened from a note stays in that note’s folder until filing exists.
- The backend schedules note embeddings. Hybrid search includes semantic note matches. Related notes, the vault, inbox, filing, and automations remain planned.

## References

Each of these owns one job. Noema is those jobs in one tree.

- **[Moss](https://www.mossnotes.app/)** — the agent works in the note, and the file stays portable Markdown.
- **[Notion](https://www.notion.com/product/all-features)** — a full workspace, including agents that act in connected apps.
- **[Char](https://char.com/)** — a notepad where a line can call an agent, next to Slack, Gmail, and the calendar.
- **[Charpedia](https://charpedia.com/)** — memory so a person does not explain the same thing twice. History stays history. What is current stays easy to see.

## Stack

The repo runs TanStack Start and shadcn on Vercel, Convex for data, a Hono agent server for model calls, and Clerk for auth. That is the running stack. It is not a lock. Change it when the product needs a different one.

## Open

- Memory is Supermemory, a `user.md`, or something else.
- Which prompts make research land in the right place.
- Whether agents get a Daytona-style computer.
- The mobile shell and the desktop shell.
- When dictation arrives inside capture.
