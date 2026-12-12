# Chat-proposed note edits — design

> Status: historical slice. The running app still writes a requested edit through `editNote`. As of Dec 12, 2026, chat is one way to ask; `@Noema` in the product direction is any request to the model. See `docs/PRODUCT_BRIEF.md`. This file records the accept-before-write design.

Date: 2026-12-04  
Status: accepted for this slice  
Source: product conversation 2026-12-04, after projects 0.3

## Goal

Let a note-scoped chat propose a change to that note’s Markdown body. The person reviews it on the assistant message. The note changes only when they accept.

## Decisions

| Decision | Choice |
| --- | --- |
| Ask surface | Note-scoped chat only. The tool is not registered when the chat has no note. |
| Target note | Taken from the chat’s `noteId`. The model cannot name another note. |
| Proposal shape | Exact `oldText` span, `newText`, and a short `reason`. |
| Match rule | `oldText` must occur once in the stored body. Empty `oldText` appends. Empty `newText` deletes the span. Both empty is rejected. |
| Failed match | The tool returns the error and stores nothing, so the model can quote a longer span. |
| Accept | Recheck the span, write that replacement, mark `accepted`. If the body no longer matches, mark `stale` and do not write. |
| Reject | Mark `rejected`. Do not write. |
| Explain | A normal follow-up in the same chat. The model must not call the tool. |
| Review UI | A card on the assistant message in the note rail and the expanded chat. |
| Inline ghost blocks | Deferred. They can render these same rows later. |
| Out of scope | New notes from chat, `@ Noema`, selection Ask AI, on-save proposals, aggressiveness. |

## Trust

Propose in chat. Commit on accept. A proposal is unused as note body until accepted.

## Open editor

Accept flushes the mounted editor first. If the person has typed since that flush, the editor keeps their text and the proposal goes stale when the span no longer matches. A clean editor adopts the accepted body from Convex.
