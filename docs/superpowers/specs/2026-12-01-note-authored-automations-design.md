# Note-authored automations — design

Date: 2026-12-01  
Status: superseded for unattended work by [`2026-12-11-standing-agents-design.md`](2026-12-11-standing-agents-design.md)  
Horizon: **after v1** (expands brief “Routines and scheduled prompts; digests”)  
Source: usage story locked in product conversation 2026-12-01  
Related: [`2026-12-01-ai-proposal-review-model-design.md`](2026-12-01-ai-proposal-review-model-design.md)

The Dec 11 standing-agent design replaces this doc as the direction for work that runs with nobody in the chat. Accept still locks a charter. A standing agent may also decide that a wake is worth ignoring. This file remains the record of the earlier contract-only model.

## Goal

Let people describe recurring workflows in ordinary notes. The agent turns that prose into **proposed schedule/workflow cards**; nothing runs until Accept. Each accepted card is a **contract** the run follows. Execution uses agent tools (email, web, create note, etc.) so workflows stay custom without a closed automation DSL.

## Motivating story

1. Create a note (workspace/home or inside a project) — e.g. housekeepers / automations.
2. List intents in plain language, for example:
   - Check email at 9am every weekday; list the 10 most important; collect into the brief.
   - Collect resources/articles I might find interesting for a daily brief at 9:00.
3. On save (or an equivalent propose pass), Noema proposes schedule/workflow cards.
4. User **Accept** / **Reject** each card (times, sources/permissions, output plan).
5. At the accepted times, the agent runs with tools and writes output per the contract — default preference **a new note per day** (e.g. daily brief), unless the accepted plan says otherwise.

## Locked decisions

| Decision | Choice |
| --- | --- |
| Where intent lives | A normal note (home/workspace or project) — not a separate automation-only product island |
| How schedules become live | **Propose on edit/save → Accept / Reject** (not silent) |
| Custom workflows | Agent + tools, not a fixed menu of automation types |
| Output shape / destination | Decided mainly at **Accept time** (part of the contract); runs follow that plan until the note is edited and re-accepted |
| Default output preference | New note per day for digest-style workflows; overridable on the Accept card |
| Run-time judgment | Tools execute the locked plan (fetch, rank, write); do not reinvent schedule, permissions, or destination each morning |
| Trust model | Same propose-then-commit family as provisional properties and ghost blocks |
| v1 | **Out of scope** — needs reliable user crons, integrations, and cost controls |

## Core rule

**The Accept card is the contract.** Schedule, tool/source permissions, and output plan are fixed there. Editing the automations note alone does not change live runs until new proposals are accepted (or prior automations are explicitly paused/removed — detail at implementation time).

## Layers

| Layer | Who decides | Notes |
| --- | --- | --- |
| When it runs | Locked on Accept | e.g. weekdays 09:00 |
| What it may do | Locked on Accept + tool allowlist | e.g. read Gmail, web search/read, create note |
| How this run fills the plan | Agent + tools at run time | Ranking email, choosing article links, prose of the brief — within the contract |

## Stack fit (when built)

- **Convex scheduler** (or a later real job queue) fires user routines.
- **Agent server** runs the job: auth, budget, tool loop, write results.
- **Tools** likely reuse v1+ integrations: Composio Gmail (read), web search / `read_page`, `create_note` / note writes subject to product trust rules for automated writes (prefer creating the planned brief note rather than silently rewriting arbitrary notes).
- Automated **body** writes into the *output* note for that run are the point of the digest; they are not a bypass of in-note ghost review for *interactive* edits. (If a run would modify an existing user note beyond appending/creating the agreed artifact, require an explicit Accept-card permission — default deny.)

## Relationship to current software

| Piece | Today | This model |
| --- | --- | --- |
| User-defined crons | Not built; v1 tools ban scheduled tasks | After v1 |
| Composio Gmail / web tools | Roadmap 0.7 / 0.6 | Prerequisites for the email + articles example |
| Projects / home notes | Projects not built | Intent note may be loose or in a project |
| Proposal / review model | Specced 2026-12-01 | Schedule cards use the same accept gate |

## Out of scope (this doc)

- Exact Accept-card UI and copy
- Schema for stored automations / cron rows
- Multi-agent or voice routines
- Send/post actions (email send, etc.) — still confirm-before-write / after-v1 write policy
- Pulling this into a numbered pre-1.0 milestone

## Done when (for adopting this product direction)

1. PRODUCT_BRIEF after-v1 points here instead of only a one-line “routines” bullet.
2. Future implementation plans cite Accept-as-contract and tool-based custom workflows.
3. No implementation is required for this doc itself.
