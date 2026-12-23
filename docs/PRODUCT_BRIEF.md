# Noema — Product Brief

Updated December 14, 2026

This brief defines product direction and takes precedence over older specs. The [roadmap](ROADMAP.md) tracks implementation and priorities.

## What it is

Noema is a workspace for thinking, researching, planning and writing with AI. Someone studying for an exam can bring together lectures and readings. A founder can compare markets. A developer can turn a discussion into a feature specification. All three can revisit the sources, refine the result and take it elsewhere as a file.

The first priority after a dependable web workspace is helping people use their own material to develop ideas. A person should be able to start a chat, bring in existing work, explore options and leave with an editable Markdown note. Basic Markdown download belongs in that workflow. Organization, reminders and broader exports build on it.

## Foundation

### Personal workspaces

One account owns one library. A workspace is a view of that library with its own navigation, pins, recent items and open work. The first workspace starts with existing content. Additional workspaces start empty. No folder setup is required.

Creating or opening an item adds it to the current workspace. Open a single note to see it with its original location, or open its folder to include the entire folder. Editing and filing affect the shared original. Removing a shortcut, removing an item from a workspace or deleting an extra workspace preserves the original. Global search and the Vault are account-wide. Chat retrieval follows the project boundaries below. See [the workspace decision](adr/0005-shared-library-workspaces.md).

### Sidebar

The sidebar has three collapsible sections. Pinned keeps shortcuts to notes, chats, and folders in the order added. Recent shows up to five unpinned notes and chats the person last opened. Workspace shows the active view’s folders, notes and chats. Select its heading to browse This workspace or All items. The chevron collapses the tree.

Pins and recent activity follow each workspace across devices. Opening an item or saving a new draft updates history. Filing, edits, and background work leave history alone. Moving an item preserves its shortcuts. Archived and deleted work stays out of both shortcut lists. Global search shares Recent.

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

## Context and intelligence

Typing `@` in notes or chat opens a searchable menu. Suggest nearby and recent items first. A mention of a note, chat, folder or Vault file links to that item by ID, even after a rename or move. A person can link documents without asking the model to act. Addressing `@Noema` invokes the assistant.

Chat can search prior work when it needs evidence. Project chats and chats on filed notes search only their project. Standalone chats and chats on unfiled notes search the account library. Automatic search skips archived projects and the current conversation. Explicit mentions can authorize other sources for one turn.

Search uses keywords and semantic matches. The search phrase may be sent to the embedding provider. Noema can read the matching exchange or note and link back to sources it read. Inline Ask still reads only its current note. Related items help people discover connections while reading.

## Thinking and discovery

Chat supports everyday discussion and writing. Plan asks focused questions, tests assumptions and records decisions as the plan evolves. Research combines workspace material with web search and Firecrawl extraction, compares sources and cites findings. Longer investigations can finish in the background.

Use interactive questions, selections, checklists, comparison tables, source cards and previews when they make a decision easier. Keep answers and conclusions usable as Markdown outside the interface.

## Document creation

A person can save a response, append it to an existing note or turn a discussion and its sources into a new document. Noema can review the draft, identify gaps and help revise related notes. Keep changes inspectable with history, comparison and restoration.

### @Noema

A line in a note that addresses Noema is a request to the model. Today the inline tool handles edits only. The intended behavior expands as tools become available. Standing behavior lives in the prompt. The editor does not encode a verb table.

- A reminder becomes an upcoming inbox item, with the note attached as context. The note text stays as the person wrote it.
- Research may stay in the note it was asked from, become a new note, or land in a folder that already exists for that kind of work. The model chooses. The person can follow up and tell it to move the writing.
- An export request produces a Markdown file or a PDF.
- A request to change the writing is a note edit. The running app writes that edit through `edit_note`, with undo and a before/after snapshot.

Where research lands before memory exists is something we learn by trying prompts. It is not a hardcoded placement table.

## Intelligent organization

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

An item can be an upcoming reminder, a filing move with undo, research that is ready to read, or something the agent found interesting. Email and Slack arrive as the same kind of item when connections arrive. Finished research is also a note in the tree. The inbox item is how you hear that it is ready.

## Capture

Tell Noema what today needs or ask it to extract action items from a conversation. Dictation belongs here, later. Noema writes a to-do note. Filing puts a repeated daily list into a folder such as Daily Log when that folder fits. Reminders go to the inbox, timed from the context.

## Handoff

Start with individual Markdown downloads. Later, export a PDF, a group of documents or a folder, or write Markdown to a chosen path in a GitHub repository. Composio is the path for the repo write.

## Memory, skills and agents

Save recurring workflows as skills with instructions, context, tools and an output format. Project memory helps people resume work, revisit decisions and catch contradictions. Calendar and repository connections can supply additional context.

**Agents.** A person creates an agent with instructions, a scope, a trigger, and the connections it may use. Composio supplies most outside connections. An agent may schedule another agent when asked or when it fits, including without a confirmation step. A daily brief is the example: recent notes, the inbox, and new mail, turned into something to read. Sending email, posting to Slack, or writing to GitHub still happens because a person asked, or because an agent they created has that connection.

**Memory.** Noema learns from new completed chats and verified typing in notes. Personal and folder Markdown remain editable. Use memory and Learn automatically default on. Pausing recall also pauses learning. Memory activity holds uncertain changes for review and offers undo. Convex creates each document on its first meaningful write by either party. The visible document is authoritative and its retrieval index can be rebuilt. See the [memory and retrieval implementation plan](superpowers/plans/2026-12-14-memory-and-retrieval.md). Thumbs up and thumbs down on actions are a separate later signal for what a person liked. Filing undo is already a correction in the foundation. It does not wait on this system.

**Outside the workspace.** Email and Slack start as notifications and as writing you can do in a note or in chat. A Daytona-style computer for agents is a direction to explore, not part of the foundation.

## Platform expansion

Start on the web and refine small-screen workflows before building native desktop and mobile apps.

## Current implementation

See the [roadmap](ROADMAP.md) for detailed progress.

- Clerk sign-in. Convex notes, chats, and projects. A Hono agent server for model calls.
- A requested edit from note-scoped chat or an `@noema` line is written with `edit_note`. Undo restores the previous body while the note still matches what was written.
- Each workspace has a file tree between Pinned and Recent. A project is a folder. Notes and chats are sibling rows. A chat opened from a note stays in that note’s folder until filing exists.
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

- How long memory history should be retained and how forgetting should affect linked sources.
- Which prompts make research land in the right place.
- Whether agents get a Daytona-style computer.
- The mobile shell and the desktop shell.
- When dictation arrives inside capture.
