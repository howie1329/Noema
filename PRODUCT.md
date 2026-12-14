# Product

<!-- impeccable:product-schema 1 -->

## Platform

web now. Mobile and desktop follow once the web workspace matches the brief.

## Users

**Primary:** the builder (Howard) as the daily driver for thinking, writing, and handing context to the place the work gets built.

**Next:** a small invite-only list once the foundation is in daily use.

## Product Purpose

Noema is one workspace for notes and chat: a file tree the agent keeps organized, capture and reminders on top of that tree, and a handoff of the result as Markdown, a PDF, or a file in a repo.

**Order:** the tree, filing, vault, inbox, and Markdown notes come first. Capture and reminders come after the tree is solid. Handoff comes after capture. Agents with connections, memory, email, and Slack come after those.

**One-line pitch:** A workspace that holds the notes and the chats, keeps them filed, and hands the context off as a file.

## Positioning

Moss keeps the agent inside the note. Notion is the full workspace. Char acts from a line in the notepad. Charpedia remembers so you stop explaining twice. Noema is those jobs in one file tree. The agent files and creates. Notes and chats stay intact.

Authoritative direction: [`docs/PRODUCT_BRIEF.md`](docs/PRODUCT_BRIEF.md).

## Operating Context

- **Build posture:** a rewrite, including the stack, is allowed when it gets closer to the brief. The repo’s current stack is what is running, not a lock.
- **Honesty:** the running app is sign-in, a file tree of notes, chats, and folders, and requested edits that write through `editNote`. A chat opened from a note still follows that note’s folder. Background note embeddings require an OpenRouter key with model access. Hybrid search combines keyword matches with semantically related notes. Related notes, chat embeddings, vault, inbox, filing, and automations are not built.
- **Launch model:** invite-only use by the builder first.

## Capabilities and Constraints

**Foundation:** synced Pinned and Recent shortcuts above a Workspace tree of notes, chats, and folders (a project is a folder); one vault for images and PDFs; filing after embeddings, with inbox undo; inbox as a large popover; `@Noema` judged by the model from the prompt.

**Capture:** a spoken or typed list of what today needs becomes a note, filed when it matches an existing pattern, with reminders in the inbox.

**Handoff:** Markdown, PDF, or a file in a GitHub repo.

**Later:** user-created agents (instructions, scope, trigger, connections via Composio), memory, thumbs on actions, email and Slack, dictation, a Daytona-style computer as an exploration.

**Standing limits:** filing leaves notes and chats intact. A reminder leaves the note text as written because the prompt says so. The editor does not hardcode a verb table.

## Brand Commitments

- **Name:** Noema (pronounced no-EE-muh).
- **Voice:** Calm. The agent organizes and reminds. A requested edit to the writing is written and can be undone.
- **Visual constraint:** violet reserved for AI affordances. Markdown is the saved note. See [`DESIGN.md`](DESIGN.md).

## Evidence on Hand

| Asset | Path |
| --- | --- |
| Product direction | [`docs/PRODUCT_BRIEF.md`](docs/PRODUCT_BRIEF.md) |
| Domain glossary | [`CONTEXT.md`](CONTEXT.md) |
| Design system | [`DESIGN.md`](DESIGN.md) |

**Do not fabricate:** customer logos, testimonials, benchmark numbers, pricing, or deployment claims not in the brief.

## Product Principles

1. **The tree holds the work.** Pinned and Recent help people return to it. Capture, reminders, and handoff sit on it. Agents and outside tools come after it works.
2. **File and create.** Moves and new notes are how the agent organizes. Notes and separate chats stay intact.
3. **Prompt judgment for `@Noema`.** Standing behavior lives in the prompt. Placement of research is learned by trying models, not a hardcoded table.
4. **Visible corrections.** A filing undo restores the item and is remembered. Memory the person can read comes later.
5. **Markdown out.** The saved note is Markdown. A PDF or a repo file is an export of it.

## Accessibility & Inclusion

No product-specific accessibility standard recorded yet. Future work should meet baseline web accessibility for auth, editor, chat, and the inbox popover (keyboard, focus, motion preferences). Landing already respects `prefers-reduced-motion` for entrance animation.
