# Action items, reminders, the Inbox and AI suggestions

**Product proposal · December 23, 2026 · For review**

People should be able to make a commitment while writing, find it later without remembering where they wrote it, and finish it from wherever they are. Someone who only wants to take notes should be able to ignore this entire feature set.

The central decision is that **an action item has its own identity**. A note can contain it, a conversation can explain it, a project can organize it, and the Inbox can display it. Completing it anywhere completes the same item everywhere.

This proposal describes intended behavior. The worked examples are acceptance scenarios for future implementation. The final section separates open decisions from the agreed direction.

## A week in Noema

On Monday a student writes in *Drexel applications*:

> The scholarship application is due Sunday at 11 pm. I still need to ask Professor Smith for a recommendation. I'm unsure whether living on campus is worth the cost.

1. **Capture.** The student closes the note. The writing stays intact. When suggestions are enabled, Noema can analyze the saved changes after writing pauses.
2. **Review.** On Tuesday the student reopens the note. The right panel offers two potential actions and a conversation about housing costs. The student accepts both actions. Noema inserts editable action blocks near the relevant text and shows the resolved calendar date for Sunday. The recommendation request has no stated deadline.
3. **Schedule.** The student sets a Saturday morning reminder for the scholarship. The application remains due Sunday at 11 pm.
4. **Find.** On Wednesday the student asks in a new chat, “What's left for my university applications?” Noema lists open actions in the University folder with links to their sources. The student can see the same items without AI in the folder panel or Inbox.
5. **Finish.** On Thursday the student checks off the recommendation request in the Inbox. The note reflects completion. On Saturday the reminder opens the scholarship block in context. The student submits the application and checks it off. Future reminders for that action stop.

The student could also have typed both actions directly, skipped all suggestions, and used the Inbox without opening a chat.

## What each feature means

| Concept | User intent | Behavior |
| --- | --- | --- |
| Checklist | “I want to check things off in this document.” | Ordinary Markdown checkboxes, local to the note. |
| Action item | “I intend to do this.” | An independently editable commitment with an optional deadline, project, source and reminders. |
| Reminder | “Bring this back to my attention at a particular time.” | A scheduled prompt that can stand alone or point to an action, note, passage or conversation. |
| Suggestion | “Noema noticed something that might help.” | A proposal awaiting a decision. It creates no obligation. |
| Inbox | “What needs my attention?” | An account-wide view of outstanding work and activity. Clearing activity leaves underlying work intact. |

A grocery list, possible destinations and a list of features under consideration can all use ordinary checkboxes. Even “Submit application” can be an example in a template. The user chooses whether an entry represents a commitment. AI can help interpret intent, and the user can correct it.

### How this changes the current product direction

The [product brief](../PRODUCT_BRIEF.md#capture) describes capture producing a to-do note. Under this proposal, “Call the dentist tomorrow” can create a standalone action without generating a note. “Make me a daily planning note” still produces a document. “Remind me tomorrow to revisit this idea” creates a reminder and preserves the original text.

Keep the [Inbox popover](../PRODUCT_BRIEF.md#inbox), shared account library and workspace-specific navigation. A project is a folder. Changing workspaces must never make a commitment disappear from the account-wide Inbox.

Existing autosave, embeddings, related notes and memory learning provide useful foundations. Memory learning considers eligible verified typing. It does not provide an inventory of commitments or a general note suggestion service. The [roadmap](../ROADMAP.md) tracks implementation separately.

## Action items

### Identity, origin and scope

Every action has an owner, stable identity, editable title and open or completed state. Deadlines, reminders, source and project are optional. An action can be undated, unassigned and created without a document.

| Question | Example |
| --- | --- |
| What should I do? | Investigate slow note search. |
| Where did this come from? | A particular message in *Weekend ideas*. |
| Where does it belong now? | The Noema project. |
| When is it due? | Friday, with no time specified. |
| When should I hear about it? | Thursday at 9 am. |

Keep the source link when reassigning the project. A personal conversation can originate a work action. Show the action in its source context and its assigned project, once in the Inbox. A source link should survive renames and moves. Offer **Open source** only when there is a destination.

Use the current folder as a suggested project when creating an action in context. Allow reassignment or removal of the project. An unassigned item stays reachable through the Inbox. No default capture document is required.

### Creating and editing in a note

- Offer **Checklist** and **Action item** separately in the editor. Support slash commands, the block menu, keyboard entry and conversion in either direction.
- Use a familiar square checkbox for a checklist and a distinct completion control for an action. Show optional date and reminder controls inline. Give each control a keyboard path, visible focus and an accessible name. Shape and text should communicate the distinction in both themes.
- Let people type freely. Enter continues the list. Rewriting the title preserves the action's identity, reminders and completion state. Removing the actual block has the deletion behavior described below.
- Preserve checked states during cleanup. Converting an ordinary checkbox into an action should retain its text and state. Converting back should explain that the item will leave the Inbox and lose scheduled reminders, with undo available.
- Keep exported Markdown readable outside Noema. Include checkbox state, title and any due date in plain text. Internal identifiers should stay out of the exported text.

### Natural-language dates

Typing “Drexel scholarship due at 11 pm on Sunday” in an action block should produce an editable title and a visible date and time. Show the actual calendar date before the user relies on it. Let them correct the interpretation or keep the phrase as text.

Use predictable parsing for common expressions such as “tomorrow at 9”, “next Friday” and “in two weeks”. Preserve meaningful wording during manual entry. An explicit cleanup request can rewrite the title as “Submit Drexel scholarship application”. Avoid a model request on each keystroke.

- Interpret relative dates from the time the text was written. A suggestion opened Monday must not silently move last Sunday's deadline to the next Sunday.
- Keep date-only deadlines date-only. Ask about ambiguous times or dates when scheduling requires precision. Avoid guessing a deadline from “soon”.
- Distinguish “due Friday” from “remind me Thursday”. A due date alone should never silently schedule an alert.
- Show the relevant time zone when interpreting a timed deadline could cause confusion. Preserve explicitly supplied zones.

### Other ways to create an action

| Entry point | Example | Result |
| --- | --- | --- |
| Inbox quick capture | “Call the dentist” | Standalone action. |
| Folder panel | “Review onboarding copy” | Action assigned to that folder, no source required. |
| Conversation | “Add investigating that bug to Noema.” | Project action linked to the originating message. |
| Note request | “Extract my commitments and add them here.” | Inline actions linked to the note. |
| Suggestions | Accept a proposed follow-up | Create the proposed item once and remove the suggestion. |

## Where people see their work

### Inbox

Use the existing sidebar entry to open a large popover. The Inbox should answer two questions quickly. What needs attention now? Where can I find everything still open?

A proposed first layout uses **Overview**, **Actions** and **Reminders**. Exact labels and navigation remain open.

- **Overview** prioritizes overdue, today and upcoming items. Show an easy route to undated work without filling the first screen with the entire backlog.
- **Actions** includes every open item, including standalone and undated actions. Support filtering by project, including unassigned, and access to completed items for review or reopening.
- **Reminders** shows scheduled and due prompts. People can reschedule, snooze or dismiss them. For an attached reminder, offer a separate **Complete action** control.
- **New** offers quick creation of either an action or a reminder. A user should be able to capture something and return to writing without choosing a destination.

Each action row presents a completion control, editable title, deadline when present, and project and source when available. Clicking the title opens editing. Clicking the date reschedules it. Clicking the source opens the exact block or chat message where possible. If the precise location is gone but its document survives, open the document and explain that the original passage changed.

An action due today with a reminder today should read as one commitment with timing information. Dismissing the reminder leaves that commitment open. Future filing activity, research results and agent updates can share the Inbox without acquiring action status.

### Right panel

| Current context | What appears |
| --- | --- |
| Note | Actions in the note, with a jump to each block and completed entries collapsed. |
| Conversation | Actions originating in the conversation, linked to their messages. |
| Folder | Actions assigned to the project, including those without documents. |
| Suggestions for a note | Pending opportunities, visibly separate from accepted work. |

Use the existing right panel alongside Ask and Details. A small indicator can announce new suggestions. Respect a closed panel across visits. Opening the note should never force a review. On narrow screens, keep the same controls reachable without requiring the editor and panel to fit side by side.

### Assistant access

Answer “List every open action in University” by querying the user's structured action records for that scope. Semantic search can find useful background, but a handful of related documents cannot establish completeness. Read surrounding notes or messages when the user asks for context or help doing the work.

Return source links and make the scope clear. If results are limited, show the total and let the user continue. Distinguish “no open actions” from “couldn't load actions”. Do not claim to have found every informal promise in free text.

Allow creation, editing, reassignment, completion and reopening through conversation. “I sent Jessica the proposal” can resolve a unique matching action in context. If two proposals match, ask which one. Show what changed and offer undo. An explicit request to delete an action follows the same rules as deleting it manually.

## Reminders

A reminder can bring back a thought with no work attached. “Remind me in three months to reconsider pricing” can point to the current discussion and leave its contents unchanged. “Finish the proposal Friday and remind me Thursday morning” creates one action and one linked reminder once the timing is clear.

| Event | Expected result |
| --- | --- |
| Reminder becomes due | Surface it in the Inbox with enough context to act. |
| Snooze | Change the next prompt time. Keep the deadline unchanged. |
| Dismiss or clear | Clear that prompt. Keep the action and source intact. |
| Complete an action | Cancel pending reminders for that action. |
| Change a deadline | Show any affected reminder times and let the user adjust them. |
| Delete an action | Cancel its linked reminders. Preserve unrelated reminders. |

Persist schedules independently of the open editor. A reminder due while Noema is closed must be waiting on return. Until out-of-app delivery exists, clearly describe reminders as Inbox delivery. Avoid promising a device alert or email.

## AI suggestions

### When to act

| Situation | Expected behavior |
| --- | --- |
| “Make a checklist of groceries.” | Create ordinary checkboxes. |
| “Clean up this meeting and add my outstanding commitments.” | Create actions for clear personal commitments. Preserve decisions and other people's responsibilities separately. |
| “Jessica will send the brand assets.” | Keep as context. Avoid assigning Jessica's work to the user. |
| “Follow up Tuesday if Jessica hasn't replied.” | Keep the condition in the action. Do not claim to know whether she replied. |
| AI notices a likely deadline during background analysis | Offer an action or reminder. Wait for acceptance. |
| Request is ambiguous | Ask a focused question or offer an editable suggestion. |

Explicit instructions authorize the requested change. Ordinary cleanup should preserve action identities, dates, reminders and completion states. A model omitting a block from a rewrite must never count as intentional deletion. Preview uncertain destructive changes.

### What the panel can offer

Start with commitments and reminders. Each suggestion should identify the relevant passage, explain the proposed result and provide a direct control to accept, adjust or dismiss it. Group related actions for review, with individual acceptance and **Add all** for clear batches.

The same surface can later offer to link an existing note, open a focused conversation with the note attached, preview a reorganization, or develop a section into a separate note. Research suggestions should appear only once the research tools exist. Avoid generic prompts and unrelated suggestions. A personal journal entry can legitimately produce none.

### Background behavior

1. After meaningful saved changes and a quiet interval, analyze eligible content when suggestions are enabled. Reuse the existing pattern of delayed work. Keep suggestion processing separate from memory learning and off the save path.
2. Consider surrounding context, existing actions and what changed. Avoid analyzing unchanged documents on every save or reopen. Explain external processing and provide a setting to disable it.
3. Associate suggestions with source text and revision. Recheck the source on display and acceptance. Drop suggestions whose premise disappeared, changed or was already handled manually.
4. Preserve dismissals until the relevant content changes materially. Retrying a request or accepting twice must never create duplicate actions.
5. If analysis fails, the note remains saved and usable. Unavailable suggestions should never block manual actions or reminders.

No background rewrite, scheduling, new conversation or automatic commitment creation is included in the initial proposal. Closing the panel hides it. Disabling analysis stops future processing.

## Deletion, retention and undo

**Deleting an action removes the commitment. Deleting its source gives the user a choice.**

| Operation | Result |
| --- | --- |
| Backspace through or remove an entire action block | Delete the action everywhere and cancel its reminders. Editor undo restores the block, metadata and future reminders. |
| Delete an action from Inbox or a panel | Same result, with immediate undo. |
| Edit the text or move a block | Preserve identity and linked reminders. |
| Delete a note or conversation | Show the affected actions and offer to keep or delete them in the same confirmation. |
| Keep actions after source deletion | Remove the dead source link. Preserve completion state, valid project assignment and linked reminders. |
| Archive a source | Preserve actions and reminders. Indicate archived context where relevant. |
| Delete a project if supported | Explain the affected scope. Retained actions become unassigned if their project disappears. |
| Remove a shortcut or workspace view | Preserve original content and commitments in the account library. |

### Proposed note deletion dialog

> **Delete “College Applications”?**
>
> This note contains 3 action items. If you keep them, they'll stay in the Inbox and their current project. Their links to this note will be removed.
>
> **▸ View 3 associated action items**
>
> ☐ Also delete these 3 action items and their reminders
>
> Cancel · **Delete note**

Expanding the disclosure lists the actual titles, completion states, deadlines and reminder counts, including completed items. Keep the list scrollable for long notes. Leave the deletion checkbox unchecked initially. Checking it changes the button to **Delete note and 3 actions**. Offer keep all or delete all initially. Avoid a second confirmation dialog.

If there are no linked actions, use a simple note confirmation. If the affected set changes while the dialog is open, refresh the list before destructive confirmation. Never delete unseen commitments based on stale counts. Restore focus predictably on cancel or completion.

## Implementation constraints

- Maintain one authoritative action record per commitment. Link an inline block by stable identity. Account, project, source, completion and due-date queries must work without an AI provider. Avoid a second editable copy in the Inbox.
- Keep note text and action state consistent through editor reloads, Markdown serialization, AI edits, undo and changes from another device. A stale note save must never resurrect a deleted item or overwrite a newer completion.
- Distinguish intentional block removal from text edits, moves and incomplete AI output. Define how copy and paste generates independent identities before shipping the editor integration.
- Enforce account ownership on every read and change, including source navigation and assistant tools. Keep scheduled delivery and creation safe to retry.
- Preserve keyboard access, visible focus, themes, reduced motion and unsaved writing. Verify empty, loading, failure and recovery states. An unavailable service must never be presented as an empty list.

## Delivery and verification

| Stage | User-visible milestone | Test before moving on |
| --- | --- | --- |
| 1. Checklists and actions | Create ordinary checklists and independent actions in notes or Inbox. Show them in context. | A grocery list stays local. Completing a scholarship action in Inbox updates the note. Delete and undo restore exactly one item. |
| 2. Reminders | Add standalone and linked reminders with natural-language timing. | A Thursday reminder survives closing the app. Snoozing it leaves Friday's deadline unchanged. Completing early prevents future prompts. |
| 3. Assistant access | Create and manage actions by request and query across projects. | A query returns all matching actions across many notes, chats and standalone entries. Ambiguous updates ask for clarification. |
| 4. Suggestions | Review possible commitments and reminders after writing. | A meeting distinguishes the user's work from a client's. Reopening, dismissing, editing and accepting cannot duplicate or resurrect suggestions. |

Across stages, verify both branches of source deletion, reassignment without losing origin, and workspace switching. Test a user who never enables AI suggestions and never creates an action. Ordinary note-taking must remain uninterrupted.

## Boundaries and open decisions

The first release excludes boards, dependencies, custom statuses, assignment to teammates, recurring workflows and project management dashboards. Future project connections could surface GitHub, Linear or Google Drive context. Avoid automatically copying external issues into Noema. No connector, research tool, MCP server or background agent is required for this proposal.

Details still to settle before their respective stages:

- **Document storage.** How should inline references round-trip through Markdown and editor undo? Should pasting a block create a new item by default? Start with one originating placement per action to keep deletion predictable.
- **Project scope.** Should a folder include nested folders by default? Should moving a source change the project for actions that have never been manually reassigned?
- **Reminder lifecycle.** Decide how standalone passage reminders behave when their source is deleted, whether reopening restores future alerts, and how travel and daylight-saving changes affect times. Choose out-of-app delivery separately.
- **Panel and Inbox layout.** Validate navigation, long lists, completed history and small screens with realistic content. Keep suggestions local to their note initially.
- **Suggestion settings.** Decide the default, quiet interval, minimum meaningful change and processing limits. Test missed commitments, incorrect ownership, stale dates and repeated dismissals before considering more automation.

On adoption, reconcile the [product brief](../PRODUCT_BRIEF.md), [domain vocabulary](../../CONTEXT.md) and [roadmap](../ROADMAP.md). Update design guidance with the implemented interactions.
