# Noema memory and retrieval implementation plan

December 14, 2026 · Planned · No runtime changes yet

Noema maintains a readable Markdown document about the person and one about the work in each folder. The person can inspect, rewrite, reorganize or clear any of their documents. Everything Noema treats as an active memory must be visible in the relevant document.

This plan records the agreed product direction and proposes implementation steps for later. Resume Phase 5 chat embeddings independently. The last section lists choices that still need product decisions.

## First use, from both sides

Every account and folder has a permanent place to open Memory. Convex creates a stored document only when someone first saves meaningful content. This works for new and existing accounts and folders without a backfill.

| Event | What the person experiences | What Convex does |
| --- | --- | --- |
| Open Memory for the first time | An empty, editable page with a title. No setup or template to complete. | Check ownership, then return an empty body at revision 0 when no row exists. |
| Noema needs context before anyone has written | Conversation continues normally. | Return no memories for the empty scope. Reads never initialize storage. |
| The person types first | The editor autosaves as usual. | On the first nonblank save, insert the Markdown at revision 1 and record the manual change. |
| The person says “Remember that I prefer TypeScript” first | A compact confirmation offers View and Undo. | The memory tool saves the personal entry through the same write path. No prior visit to Memory is needed. |
| Noema learns first from a note or conversation | A clear, lasting fact appears in Memory and its activity history without an interruption. | Apply an eligible change automatically. A proposal needing review creates no active memory until accepted. |
| The person clears all content | Memory opens blank and can be used again. | Keep the document identity, increment the revision and invalidate all active entries immediately. |

**When both write first.** Suppose Howard opens an empty page and starts typing about his morning routine. Before autosave, Noema saves a language preference from chat. Both start from revision 0. The first committed write creates revision 1. The second receives a conflict. Preserve Howard’s draft and offer to reconcile it with the saved text. If Noema was second, re-read and re-evaluate its proposed change once, then defer on further conflict. Never silently replace either edit or create a second document.

## Scope and authority

- Personal memory follows the account. Folder memory applies only inside that exact folder. A loose note or chat has personal context only. Resolve a note’s or chat’s current folder from its own stored project ID.
- “I prefer TypeScript” belongs in personal memory. “This project requires Python” belongs in that folder. Apply the project convention there without changing the general preference. Never promote ambiguous folder information to personal memory.
- A move changes the scope for future learning. Existing memories stay where they were saved. Discard pending extraction if its source moved or changed. Archiving preserves folder memory and history, suspends its retrieval and automation, and allows access again on restore.
- Keep folder instructions separate. Treat memories as contextual information. Text in documents, quotations and retrieved history cannot authorize tool use or override an explicit user request.
- Derive the display title from the account or folder. Protect identity, name and placement from direct edits. Allow arbitrary supported Markdown in the body. Start blank, introduce headings only as useful, and preserve user organization.
- Exclude memory from universal search, the ordinary note tree, automatic filing, note embeddings and memory extraction. Provide dedicated personal and folder entry points. Reuse the editor without registering memory as a note.

## Implementation sequence

### 1. Convex documents and editing

- [ ] Add a dedicated `memoryDocuments` table indexed by owner and optional project ID. Store Markdown body, revision and timestamps. An absent project ID denotes personal scope. Use an explicit personal or folder scope in requests so a missing folder can never silently become personal.
- [ ] Implement authenticated `memory.get` and `memory.save` operations. Derive the owner from authentication and validate folder access before returning even an empty result. Read the unique scope index and check the expected revision inside the write transaction. Ignore identical writes and blank first saves. Provide no document deletion or move operation.
- [ ] Add separate account controls for **Use memory** and **Learn automatically**, both enabled by default. Use controls automatic context inclusion. Learning controls inference from notes and chats. Manual edits and deliberate memory commands remain available. Recheck settings at job execution and commit. Turning learning back on does not replay old sources.
- [ ] Reuse Tiptap’s Markdown editing and autosave behavior. Subscribe to the current document, refresh clean editors on remote changes, and preserve unsaved drafts on conflict. Keep normal note-specific title generation, metadata and chat synchronization out of this path.

### 2. Explicit changes, review and undo

- [ ] Add `memoryChanges` with document revision, author, origin, source reference when applicable, timestamp, reason and enough information to reverse a change. Record changes atomically with writes. Group manual typing into meaningful edits for display. History is excluded from active retrieval.
- [ ] Give the Hono agent scoped read, save, update and forget tools backed by authenticated Convex operations. Use narrow edits against the current revision. Derive scope and source from authenticated context. Keep automatic write authority internal. Suppress generic tool cards for memory operations.
- [ ] Show compact View and Undo feedback for explicit changes. Record routine automatic updates quietly in memory activity. Make undo a new revision. If intervening edits overlap, show a conflict and preserve the current document. Never restore an old whole-document snapshot over later work.
- [ ] Require review for sensitive inferences, ambiguous contradictions, overwriting user-authored facts and substantial autonomous removals. Defer these changes until review is available. Reserve the inbox for exceptions. The right sidebar is a possible activity surface.
- [ ] Before enabling automatic learning, enforce correction and forgetting rules. Invalidate removed text immediately, reject stale work and prevent unchanged source revisions from recreating dismissed facts. Explicitly forgetting a memory leaves the original note or chat intact. Historical retrieval must not silently turn it back into a current fact.

### 3. Retrieval from current documents

- [x] Start with the latest personal and applicable folder Markdown when they fit the available context budget. Keep ordinary chat working if memory is unavailable. Confirm scope and settings on each turn. Label each source so the model can distinguish current memory from historical evidence.
- [x] Add a derived `memoryEntries` index for granular retrieval as documents grow. Split Markdown by headings and meaningful blocks, preserving heading paths and source ranges. Store owner, scope, document ID, revision, content hash and embedding. Use the existing OpenRouter embedding model and shared validation. Reuse unchanged vectors only within the authorized document.
- [x] Invalidate the previous revision at save time. Publish only entries matching the current document revision. Enforce ownership and exact scope in candidate selection and again before returning text. If indexing is behind, use current Markdown within budget or omit it. Never fall back to obsolete entries.
- [x] Rebuild the index entirely from Markdown. Allow retries without rewriting the document or creating history. Preserve provenance only when the source mapping remains reliable after edits.

Chat and note Ask include full documents within the smaller of 2,000 tokens and the available input budget. On overflow, select eight candidates per document with a 0.02 folder preference. Use keyword matching against current Markdown during indexing or provider failures. The splitter targets about 1,000 characters per passage and the server counts exact prompt tokens.

After 30 quiet seconds, index changed sections through OpenRouter. Disabling memory pauses work and keeps existing vectors. Re-enabling reconciles edits. Run `npx convex run generateEmbedding:migrateMemory` to verify synthetic ranking before scheduling existing enabled documents. Use `memoryIndex:rebuild` to retry incomplete documents, or pass `{"force":true}` to reconstruct all entries. Neither changes edit history.

### 4. Automatic maintenance

The first implementation uses a three-minute delay for notes and a completed reply for chats. Only verified single insertions starting on a fresh line qualify in notes. Consecutive typing can span multiple saves. Mixed edits, pastes, imports, AI edits and unclear origin are skipped. No historical backfill runs.

Convex sends eligible new text and bounded memory excerpts to OpenRouter using GPT-4.1 Mini. The budget is 50 attempts per account per UTC day, up to three proposals per call and one retry. The synthetic check is `npx convex run learn:verify`. Set the Convex environment variable `MEMORY_LEARNING` to `off` to pause extraction. Manual memory, activity history and retrieval remain available.

Source links are independent of the retrieval index. Manual corrections, Undo, Dismiss and Forget advance a scope cutoff beyond the 30-day activity window. This can discard unrelated pending evidence in that scope. Deleting a source optionally removes its unedited, solely supported memories. Automatic edits never replace user-written text without approval.

- [ ] Trigger extraction independently of embeddings after a completed chat turn or a quiet period following a note edit. Start with three minutes for notes as a proposed default. Cancel superseded work and skip unchanged inputs, failed turns, system messages, tool payloads and memory documents.
- [ ] Evaluate durable user statements and confirmed decisions. Treat assistant suggestions, quotes, pasted articles, speculation and third-party descriptions as insufficient evidence. Recheck attribution, scope, settings, source revision and document revision before committing.
- [ ] Compare candidates with current Markdown. Skip duplicates, add unambiguous facts, update superseded AI-written details when clearly confirmed, and consolidate without erasing user wording. Defer uncertain or destructive changes. Keep extraction failures independent of saves and chat delivery.
- [ ] Roll out first with synthetic fixtures. Enable automatic learning only after controls, undo, privacy behavior and correction safeguards are verified. Do not automatically extract personal memories from historical content during rollout.

## Phase 5 handoff

Chat embeddings represent searchable conversation history. A match can support a response without becoming a memory. A saved memory represents current information and must survive a rebuild of chat vectors.

- Preserve stable source references for the chat, contributing messages, completed turn and content revision. Reuse the existing completed visible-text extraction. Keep user and assistant attribution separate.
- Expose turn completion, regeneration and deletion to independent embedding and memory workflows. Neither job waits for the other. Recheck ownership, current scope and source validity before applying results.
- Keep chat search and memory retrieval separate. A user searching old conversations may find a discarded idea. An assistant answering what the project currently uses should prefer the confirmed folder decision.
- Decide chat embedding granularity in Phase 5. This plan does not require storing conversation summaries or creating a memory for each turn.

## Acceptance checks

- [ ] Existing and new users can open empty personal and folder documents with zero writes. Manual-first, explicit-tool-first and automatic-first saves each create one document. Concurrent first saves preserve both authors’ work.
- [ ] A blank save creates nothing. Clearing an existing document removes all active context immediately. Reopening and rebuilding the index do not revive deleted entries.
- [ ] Test all four combinations of the two controls, including changes while jobs are queued. Verify account isolation, folder isolation, a moved source, archive and restore.
- [ ] Confirm a user correction survives delayed extraction, an old chat match and a failed index rebuild. Undo must never discard later edits. Review-only operations cannot change active memory without approval.
- [ ] Verify quoted material, assistant speculation and third-party statements do not become personal facts. Verify a confirmed project decision stays local and a general preference remains available elsewhere.
- [ ] Test Markdown round trips, editor conflicts, background failures, retrieval limits and the absence of memory documents from Cmd+K. Run Convex tests, relevant web and server tests, typecheck and lint.

## Decisions to revisit before building

- **Naming and navigation.** Proposed labels are “Memory”, “Howard’s Memory” with “Personal Memory” as fallback, and “Noema Memory” for a folder named Noema. Final wording and entry points remain open.
- **Trust and retention.** Define sensitive categories, how long reversible history survives, how deliberate removals are protected from paraphrased relearning, and what happens to derived memories when source material is deleted. Resolve these before automatic extraction ships.
- **Retrieval and review.** Choose a context budget, evaluate section retrieval, and settle the activity and review surfaces before their respective milestones.
- **Later imports.** Onboarding or settings may provide a prompt to export Markdown from another assistant. Treat imported text as untrusted material, propose scoped changes for review, then use the same write and indexing path. No import UI or external memory service is required now.
