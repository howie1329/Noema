# Product

<!-- impeccable:product-schema 1 -->

## Platform

Web first. Personal workspaces share one account library. Opening an item adds it to the active view. Folders are optional. Native desktop and mobile follow once the web experience is dependable.

## Users

People who turn scattered information into useful work, including students, professionals, entrepreneurs, creators and developers. Howard is the first daily user, followed by a small invite-only group.

## Product Purpose

Noema helps people think, research, plan and write with AI in one workspace. Start with a question, bring in relevant notes and sources, explore decisions together and keep the result as a portable document.

## Positioning

The same notes, conversations, folders and files can support a study guide, a business proposal or a software specification. Keep those workflows accessible from the workspace people already use.

## Operating Context

The [product brief](docs/PRODUCT_BRIEF.md) defines intended behavior. The [roadmap](docs/ROADMAP.md) tracks what works today, what remains and what comes next. Describe a capability as available only once implemented and verified for that environment.

## Capabilities and Constraints

- **Foundation.** Keep Markdown notes, chats and folders together. Vault holds reusable files.
- **Context.** Let people link work with `@`, invoke `@Noema`, see retrieved sources and adjust them.
- **Discovery.** Chat, Plan and Research support discussion, guided questions and sourced investigation. Interactive choices should produce useful writing.
- **Creation.** Turn conversations into editable notes with visible changes and early Markdown download.
- **Organization and capture.** File confidently with undo. Reminders leave the original writing intact.
- **Handoff.** Export PDFs, sets of documents and files to a chosen repository.
- **Later work.** Add inspectable memory, reusable skills, connected agents and native apps.

## Brand Commitments

- **Name:** Noema (pronounced no-EE-muh).
- **Voice:** Calm. The agent organizes and reminds. A requested edit to the writing is written and can be undone.
- **Visual constraint:** violet reserved for AI affordances. Markdown is the saved note. See [`DESIGN.md`](DESIGN.md).

## Evidence on Hand

| Asset | Path |
| --- | --- |
| Implementation progress | [`docs/ROADMAP.md`](docs/ROADMAP.md) |
| Product direction | [`docs/PRODUCT_BRIEF.md`](docs/PRODUCT_BRIEF.md) |
| Domain glossary | [`CONTEXT.md`](CONTEXT.md) |
| Design system | [`DESIGN.md`](DESIGN.md) |

**Do not fabricate:** customer logos, testimonials, benchmark numbers, pricing, or deployment claims not in the brief.

## Product Principles

1. **The tree holds the work.** Pinned and Recent help people return to it. Mentions keep sources connected as work moves.
2. **Preserve the original work.** Moves and new notes are how the agent organizes. Notes and separate chats stay intact.
3. **Prompt judgment for `@Noema`.** Standing behavior lives in the prompt. Placement of research is learned by trying models, not a hardcoded table.
4. **Visible corrections.** A filing undo restores the item and is remembered. Memory the person can read comes later.
5. **Markdown out.** The saved note is Markdown. A PDF or a repo file is an export of it.

## Accessibility & Inclusion

No product-specific accessibility standard recorded yet. Future work should meet baseline web accessibility for auth, editor, chat, and the inbox popover (keyboard, focus, motion preferences). Landing already respects `prefers-reduced-motion` for entrance animation.
