# In-note `@ Noema` ask — design

> Status: historical slice. The running app still writes a requested edit through `editNote`. As of Dec 12, 2026, `@Noema` in the product direction is any request to the model, not only an edit. See `docs/PRODUCT_BRIEF.md`. This file records the accept-before-write design.

Date: 2026-12-04  
Status: accepted for this slice  
Source: product conversation 2026-12-04, after chat-proposed note edits

## Goal

A paragraph that is only `@ Noema` plus a request becomes an in-note ask. Enter lifts that line out of the saved note, leaves a chip where it was, and runs the same span proposal chat already uses. The suggestion sits under the chip.

## Decisions

| Decision        | Choice                                                                                                                                                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Trigger         | The block’s trimmed text starts with the exact phrase `@ Noema`, then a non-empty request. `@ Noema` alone does not submit. `@type/name` is untouched.                                                                                     |
| Saved note      | Enter deletes the line. The chip is an editor atom and serializes to nothing, so autosave, export, and the model never see it.                                                                                                             |
| Chip            | Shows the request. Under it, the same Accept / Reject / Explain card.                                                                                                                                                                      |
| Target          | The model reads the saved note and quotes one span, as chat does. The chip marks where the ask was made. The replacement can be anywhere in the note.                                                                                      |
| Accept          | Swaps that span. The chip goes away because the saved body has no chip and the editor reloads from that body.                                                                                                                              |
| Reject          | Leaves the note and removes the chip.                                                                                                                                                                                                      |
| Failed or stale | Can be dismissed, which removes the chip.                                                                                                                                                                                                  |
| Explain         | Opens the note’s chat and sends the same explain prompt the card already builds, creating a note-scoped chat if needed.                                                                                                                    |
| Reload          | Open note-origin rows (`pending`, `proposed`, `failed`, `stale`) are drawn again after the block whose text contains the saved anchor snippet. An empty snippet means the ask was first. If the snippet is gone, the chip goes at the end. |
| Chat proposals  | Stay the other entry to the same card. They are not drawn as chips.                                                                                                                                                                        |

## Data

`noteEditProposals` gains optional chat fields so a note ask can exist without a message. Chat create still writes `chatId`, `messageUiId`, and `toolCallId`, and sets `origin` to `chat`.

- `origin`: `chat` or `note`.
- `requestText` and `anchorSnippet` for note asks. The snippet is the text of the block before the chip.
- Status adds `pending`, `failed`, and `dismissed` beside `proposed`, `accepted`, `rejected`, and `stale`.

`beginNoteAsk` inserts a `pending` note-origin row. `fill` writes `oldText`, `newText`, and `reason` only after the span check succeeds, then sets `proposed`. A bad span returns the same error as chat and stores nothing in those fields. `fail` sets `failed` when the model still cannot quote a unique span. Accept and reject still act only when status is `proposed`.

## Agent

`POST /note-ask` loads the note and runs one model call with `proposeNoteEdit` aimed at the pending row. A second step is allowed so a bad quote can be retried once. Instructions match chat: copy `oldText` exactly, and do not claim the note changed.
