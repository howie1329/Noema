# Noema roadmap

Reviewed phases 1–7 and 9 on December 22, 2026 against `177c997`. Phase 8 is under separate review.

The [product brief](PRODUCT_BRIEF.md) defines the experience. This checklist tracks implementation. A checked box means the feature exists in the repository. Deployment and live provider access require separate verification. Open boxes describe remaining work, including the missing parts of features already in use.

## Current priorities

1. Verify hybrid search on real notes and conversations, including older content and provider outages.
2. Extend chat retrieval beyond explicit mentions so Noema can find relevant workspace sources and show which ones it used.
3. Ship a read-only Model Context Protocol (MCP) server so people can use their latest Noema plans directly in Codex and Cursor.
4. Turn a full conversation into an editable plan, choose its destination folder and reuse files from the Vault.
5. Add web search, Plan mode and interactive questions, then build out sourced research.

Phases group related work and can overlap. The first end-to-end goal is to reference existing work in a new chat, make decisions together and leave with an editable, portable plan.

## 1. Foundation

### Workspace

- [x] Clerk sign-in and account-scoped Convex data
- [x] Resizable sidebar, responsive layout and light and dark themes
- [x] Unified tree of folders, notes and chats
- [x] Create, rename, archive and restore folders
- [x] Folder home with instructions and paginated note and chat browsing
- [x] Manual filing, drag and drop and reordering
- [x] Synced Pinned and Recent shortcuts
- [x] Make every loose note and chat reachable with Show more and Workspace home
- [x] Create, rename, switch and remove personal workspaces over a shared account library
- [x] Keep workspace-specific pins, recent items, membership, ordering and working sessions
- [x] Browse This workspace or All items with title search, sorting and type filters
- [x] Window long lists in the sidebar and Workspace home

### Notes and conversations

- [x] Markdown notes in Tiptap with autosave and automatic titles
- [x] Slash commands and block controls
- [x] Note type, status, tags and folder assignment
- [x] Standalone and note-scoped conversations with saved history
- [x] Model selection, streaming, stop and copy controls
- [x] Markdown answers and highlighted code
- [x] Attach files to chat messages
- [x] Read note content by ID
- [x] Read and edit passages throughout long notes and summarize the entire note

### Search

- [x] Search note text, chat titles, messages and folder names
- [x] [Background note embeddings](adr/0003-note-embeddings.md) after a quiet period
- [x] [Hybrid search](adr/0004-hybrid-search.md) with exact-title priority, semantic note matches and keyword fallback
- [x] Cache semantic results, invalidate stale entries and rate-limit requests
- [ ] Verify provider access and index coverage for older notes and chats in a real workspace
- [ ] Check ranking, keyword fallback during an outage and recovery when the provider returns
- [x] Embed new chats and new turns in existing chats after completion
- [x] Include semantic chat matches in search and jump to the matching message
- [ ] Explain external processing of notes and search phrases and provide controls before public launch

### Vault

- [ ] Create one account-wide library for images and PDFs
- [ ] Upload, preview, manage and remove files
- [ ] Retain chat attachments for reuse across chats and devices

## 2. Context and intelligence

- [x] Include the current note and folder name and instructions in scoped conversations
- [x] Add a searchable `@` menu in notes, prioritizing nearby and recent items
- [x] Mention notes, chats and folders in chat with read access for one message and clickable sources
- [x] Reference notes, chats and folders by stable ID across renames and moves
- [ ] Reference Vault files once available
- [x] Make document mentions navigable without invoking AI
- [ ] Let Noema find relevant notes and conversations across a folder or account without explicit mentions
- [x] Read multiple mentioned sources and browse direct notes and chats in a mentioned folder for the current turn
- [x] Link back to sources read through mentions from the assistant’s answer
- [ ] Let people inspect, add and remove automatically retrieved context and open its sources
- [x] Suggest related notes from the current note's embedding
- [ ] Suggest related conversations and connections between items

### MCP server — read-only access

- [ ] Let people authorize each app for selected folders or notes and revoke access at any time
- [ ] Support scoped hybrid search, folder browsing, folder instructions and full Markdown note retrieval
- [ ] Require separate permission to search and read conversation history
- [ ] Verify that searches, snippets and direct reads respect scope changes, moves and revocation
- [ ] Test in Codex and Cursor by finding a project plan, editing it in Noema and reading the latest version without exporting it

## 3. Thinking and discovery

- [x] Standard chat
- [ ] Offer Chat, Plan and Research in the composer with appropriate instructions and tools
- [ ] Add web search and Firecrawl page extraction and site crawling
- [ ] Compare multiple sources, cite claims and save findings as a note
- [ ] Run deep research in the background and report completion through Inbox
- [ ] Guide brainstorming with questions about goals, constraints and missing requirements
- [ ] Challenge assumptions, compare alternatives and validate ideas
- [ ] Track decisions and refine a structured plan over multiple turns
- [ ] Render interactive questions with single and multiple selections
- [x] Render Markdown tables in chat answers
- [ ] Add interactive checklists, comparison tables, source cards and document previews
- [ ] Let people revise interactive plans and save their choices as portable Markdown

## 4. Document creation and editing

- [x] Apply requested edits from note chat or an inline `@Noema` request
- [x] View AI edit snapshots and undo while the current body still matches the edit
- [x] Save a single response as a new Markdown note in the current workspace
- [x] Append a response to the current note or another existing note
- [ ] Choose a destination folder when creating a note from chat
- [ ] Turn a conversation or multiple sources into a structured document
- [ ] Edit several notes in one request
- [ ] Record ordinary edits in note history
- [ ] Compare versions and restore an earlier version independently of AI edit undo
- [ ] Review documents for gaps and inconsistencies
- [ ] Route inline requests to the appropriate action, including requests that leave the writing intact
- [x] Download an individual Markdown note
- [x] Download a single assistant response as Markdown

### MCP server — authorized edits

- [ ] Let people grant a connected app permission to create, append to and update notes in a chosen scope
- [ ] Reject stale edits so an app updating a roadmap cannot overwrite newer work
- [ ] Attribute edits to the connected app in version history and support restoration

## 5. Intelligent organization

- [ ] Open Inbox as a popover with persistent items people can cycle through and dismiss
- [ ] Show completed research with a link to the resulting note
- [ ] File notes and chats independently after quiet saves or completed turns, once embeddings are ready
- [ ] Match existing folders, create folders for clear groups and leave uncertain matches alone
- [ ] Explain automatic moves in Inbox and offer undo before enabling automatic filing
- [ ] Restore the previous location, remove newly empty agent-created folders and remember rejected moves
- [ ] Add a manual tidy action, automatic filing toggle and organization instructions

## 6. Capture and productivity

- [ ] Turn natural-language input into a daily plan or to-do note
- [ ] Extract action items from notes and conversations
- [ ] Interpret dates and times and schedule reminders from capture or `@Noema`
- [ ] Link reminders to their source without changing the note
- [ ] Show, complete and dismiss upcoming reminders in Inbox
- [ ] Support dictation

## 7. Handoff and interoperability

Markdown downloads for notes and individual responses are tracked in phase 4.

- [ ] Export formatted PDFs
- [ ] Export selected documents, folders and project context together
- [ ] Generate requested files from chat or `@Noema`
- [ ] Connect GitHub through Composio and select a repository and path
- [ ] Create and update repository documents on request
- [ ] Support additional export destinations
- [ ] Manage connected apps, permissions and recent activity together in settings
- [ ] Extend MCP access to Vault files under a separate permission
- [ ] Support authorized folder creation, item moves and note property updates through MCP

## 8. Memory, skills and agents

- [x] Keep personal and folder memory in editable Markdown with a rebuildable retrieval index. See the [memory plan](superpowers/plans/2026-12-14-memory-and-retrieval.md)
- [x] Learn from completed chats and verified note additions with selective review, activity, undo and source-aware deletion
- [ ] Summarize where a project left off and suggest relevant past work
- [ ] Detect contradictions across documents and suggest consistent updates
- [ ] Save repeated workflows as skills with instructions, context, tools and output formats
- [ ] Create agents with explicit scope, permissions, triggers and connections
- [ ] Run scheduled and background tasks such as daily briefings
- [ ] Collect feedback on agent actions
- [ ] Connect Gmail, Slack, calendars and other external sources
- [ ] Compare GitHub repository progress with workspace plans
- [ ] Let Noema act as an MCP client to use approved tools from external servers
- [ ] Offer separately authorized access to memory and saved skills through Noema’s MCP server
- [ ] Explore isolated computer environments for agents

## 9. Platform expansion

- [x] Web application
- [ ] Verify and refine editing, chat and navigation on small touch screens
- [ ] Native desktop application
- [ ] Native mobile application

## Maintaining this file

Update the relevant box in the same change as the feature. Split partial work into a checked capability and an open follow-up. Refresh the review date and priorities when reviewing the whole roadmap. Keep product decisions in the [brief](PRODUCT_BRIEF.md), terminology in the [glossary](../CONTEXT.md) and implementation details in [architecture decisions](adr/).
