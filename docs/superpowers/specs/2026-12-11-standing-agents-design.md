# Standing agents — design

Date: 2026-12-11  
Status: draft (awaiting user review)  
Horizon: **after v1**  
Source: product conversation 2026-12-11  
Supersedes the unattended-work direction in [`2026-12-01-note-authored-automations-design.md`](2026-12-01-note-authored-automations-design.md)  
Related: [`docs/PRODUCT_BRIEF.md`](../../PRODUCT_BRIEF.md), [`2026-12-01-ai-proposal-review-model-design.md`](2026-12-01-ai-proposal-review-model-design.md)

## Goal

A person writes a job in an ordinary note. After they accept a charter, that note is a standing agent: it watches part of the workspace, glances on a schedule and when something changes, and decides whether the change is worth a run. A run may create notes in its project and append its log. It asks in the inbox before it changes a note the person owns.

## Motivating story

1. Howard writes a note titled Housekeeper. The body says: on weekday mornings, look through mail and through notes tagged reading, and write a brief. When an article is worth keeping, file it in this project.
2. He chooses **Propose a standing agent**. Noema proposes a charter card: watch set, home project, the daily brief, tools, weekday hours, and a timezone.
3. He accepts. Noema creates Housekeeper log and puts the charter on duty.
4. Thursday at 7:00am, a glance sees that today’s brief is missing and that a reading note arrived overnight. The glance starts a run.
5. The run creates **Brief — Dec 11** and a new note for the article. It appends two lines to the log. A typo Howard fixed in another note was a separate glance, and that glance ignored it.
6. The brief would be stronger if a paragraph Howard wrote were updated. The run files an inbox card. That paragraph stays as he left it.
7. He edits the brief at lunch. A later glance that wants to add a line files another inbox card, because the body no longer matches the agent’s last write.

## Locked decisions

| Decision | Choice |
| --- | --- |
| What it is | A standing agent: a named job that decides when to act |
| Where the job lives | A normal note. The title is the name. The body is the job. |
| How it goes on duty | An explicit **Propose a standing agent** action, then Accept. Saving an ordinary note does not propose a charter. |
| Live charter | The accepted card. Later edits to the agent note propose a new card and leave the live charter in place until that card is accepted. Pause stops glances without adopting the edit. |
| Initiative | A cheap glance chooses ignore or run. Ignore is the default. |
| Wakes | One glance when the charter’s hours are open, once per local day. One glance per settled revision in the watch set, any time of day. |
| Authority | Create notes in the home project. Append the log. Keep writing a note it created while the body still matches its last write. Inbox card before changing a note the person owns. |
| Standing output | The card may name one, such as a brief per local day. The agent may also create other new notes in the home project. |
| Finished work | The new notes and the log. The inbox receives asks, failed runs, and a cap skip. |
| Chat | A chat the person starts on the agent note may edit a note they name in that message. A glance run may not. |
| Horizon | After v1. At most 5 charters on duty per person. |
| Factory / team agents | Out. One person’s workspace. |

## Core rule

**The accepted charter is what is on duty.** The glance may decide that a change is worth a run. It may not change the watch set, the home project, the tools, the hours, or which notes the person owns.

## Charter

The person chooses **Propose a standing agent** on a note. A cheap model reads that note and fills a card. Accept is unavailable until the card has a timezone, an hours window, a home project or an explicit loose home, and either a watch scope or a standing output.

| Field | Meaning |
| --- | --- |
| Watch set | A project, a set of tags, the whole workspace, or a combination. Link captures are included when the card says so: a finished capture is a settled revision of that note. The agent note itself is never in the watch set. |
| Home project | Where new notes are created. Defaults to the agent note’s project. Empty means loose notes. |
| Standing output | Optional. A title pattern that includes the local date, one note per local day. |
| Tools | Read notes in the watch set. Create and append as the write rules allow. Gmail and web tools join the allowlist only after those integrations exist, and only if the card includes them. |
| Hours and timezone | IANA timezone plus a local window, such as weekdays 07:00–10:00. The window is when the daily glance may fire. |
| Log | A note created at Accept, titled “{name} log”. |

Pause is a control on the agent note. A paused charter does not glance. Chat on that note still works. Retire stops the charter and leaves the log and the notes it created.

At most 5 charters may be on duty for one person. A sixth Accept is refused until one is paused or retired.

## Writes

| Note | Standing run |
| --- | --- |
| The log | Append a line when the run writes or files an ask. The agent may append after the person has edited the log. |
| Today’s standing output, missing | Create it in the home project. |
| Today’s standing output, body still matches the last agent write | Append. |
| A note this agent created, body still matches | Append when the run is continuing that subject. |
| A new subject the job calls for | Create a note in the home project. |
| A note the person wrote, or a note the person has edited since the agent’s last write | Inbox card. The note body stays as it is. |
| Personal or project memory, links, send, post | No tool on a standing run. |

The charter stores, for each note the agent has written, the body hash of the last agent write. A match means the agent still owns the write. A mismatch means the person has the note, and the next standing write is a card.

Ignore increments a quiet count on the agent note and writes nothing.

## Wakes

Convex ticks every 5 minutes.

| Wake | Claim key | Due |
| --- | --- | --- |
| Daily window | charter + local date | The tick falls inside the charter’s local window, and this key is unclaimed |
| Settled revision | note id + the note’s updated-at time | The note is in the watch set, 60 seconds have passed since its last save, and this key is unclaimed |

A missed window is skipped. The next local day’s window is the next daily glance. A change wake still fires when a watched revision settles, including outside the window.

Editing the agent note does not create a wake. Accepting a new card, pausing, or retiring changes what the next glance is allowed to do.

One run at a time per charter. If a run is in progress, the tick leaves the new wake unclaimed.

## Glance and run

**Glance.** One structured call on the cheap background model. Inputs: the accepted charter prose, the wake, titles of notes this agent created in the last 14 days, and whether today’s standing output exists. A change wake includes that note’s title and a short excerpt. A window wake includes up to 20 notes in the watch set that changed since the previous window glance, each as a title plus a one-line excerpt, and the count if more changed. Output: `ignore` or `run`. The default, and the result of an empty or unparseable choice, is `ignore`.

**Run.** A tool loop on the agent server, on the background model unless the card names another model from the catalog. The loop stops after 8 steps. Tools:

- `read_note` for a note in the watch set
- `create_note` in the home project
- `append_owned_note` for the log and for notes whose stored hash still matches
- `file_inbox_ask` for a proposed change to a note the person owns

`create_note` refuses a second standing output for the same local day. The prompt lists recent titles so the model appends an owned note when that note already covers the subject.

A chat the person sends on the agent note is the existing chat run. `editNote` remains available there for a note the message asks to change. That permission is per message. It is not copied onto later glances.

## Surfaces

| Surface | What appears | Person’s action |
| --- | --- | --- |
| Agent note | On duty or paused, quiet count, last run | Pause, retire, or propose a new card after editing the job |
| Home project | Notes the run created, including the standing output | Edit them as normal notes |
| Log | One line per run that wrote or asked | Edit or delete a line |
| Inbox | An ask, a failed glance or run, or the day’s cap skip | Accept an ask, or dismiss a notice |

The sidebar stays Home, Chats, and Library. The agent is the note. The inbox is the same review queue as link proposals and memory cleanups. A finished create does not add an inbox row.

Accept on an ask applies that proposal and updates the stored body hash. Dismiss leaves the note unchanged.

## Stack

Convex stores the charter, the write hashes, the glance claims, and the inbox rows. Convex schedules the tick and claims a wake. Hono performs every model call.

The tick calls Hono with an internal credential and the charter id. Browser routes keep requiring a Clerk bearer. Hono loads and writes Convex data for the charter’s owner only.

The Convex agent component stays unused. Model calls remain on the agent server.

## Data

Owned by the person, included in export, removed on account deletion.

**Charter:** owner, agent note id, status (`proposed`, `active`, `paused`, `retired`), accepted prose hash, watch set, home project, standing output, tool allowlist, hours, timezone, log note id, quiet count, last glance time, last run time.

**Agent write:** charter id, note id, kind (`log`, `standing`, `created`), local date for a standing output, body hash of the last agent write.

**Glance:** charter id, claim key, status (`claimed`, `ignored`, `ran`, `failed`, `skipped`), timestamps.

**Inbox ask:** charter id, target note id, proposed body change, status (`proposed`, `accepted`, `dismissed`).

**Inbox notice:** charter id, kind (`failure`, `cap`), local date, status (`open`, `dismissed`). One cap notice per charter per local day.

## Errors

| Failure | Result |
| --- | --- |
| Glance call fails, or the choice is unparseable | Claim becomes `ignored` when the choice is empty. Claim becomes `failed` when the call errors. A failed glance files one inbox notice and does not start a run. |
| Run errors or exceeds 10 minutes | Claim becomes `failed`. Notes already created remain. The log records the failure. One inbox notice. The claim key is consumed. |
| Daily cap already spent | The wake is skipped. One cap notice for that charter for that local date. |
| Sixth charter Accept | Refused. Existing charters stay as they are. |
| Tool targets a note outside the rules | The tool returns an error to the run. The note is unchanged. |

Mail, pages, and note bodies are data for the glance and the run. They can shape the prose of a new note. They cannot change the charter, the allowlist, or the write rules. Those rules are enforced by the tools.

## Cost

The daily cap is checked before a glance and again before a run. A glance is one cheap call. A run uses the background model unless the card names another catalog model. Quiet hours gate the daily glance. Change glances can fire outside that window, and each one still spends from the same cap.

## Build order

One design, three slices. Later slices wait on the earlier ones.

1. **Charter.** Propose, Accept, Pause, Retire. Create the log at Accept. No wakes.
2. **Glances and creates.** Tick, claim keys, glance, run, create and append under the write rules, quiet count, cap skip.
3. **Asks.** Inbox cards for notes the person owns, Accept applies the change, failure notices.

Gmail and web tools are allowlist entries the card can include after those integrations exist. The note-only watch set is enough for slices 1–3.

## Testing, when a slice is built

- Saving an ordinary note does not propose a charter and does not glance.
- Editing the agent note does not glance. It can propose a new card. The previous charter stays on duty until Accept.
- A window glance fires once on a local day inside the window, and a missed window does not fire later that day.
- The same settled revision produces one glance.
- Ignore writes no note and no log line, and increments the quiet count.
- A run creates in the home project and refuses a second standing output that local day.
- After the person edits an agent-created note, the next standing write is an inbox card and the body is unchanged.
- Accept on that card updates the body and the stored hash.
- A chat message that names a note can edit it. A later glance still cannot.
- A paused charter does not glance. Chat on the note still runs.
- Two ticks cannot claim the same key. A busy charter leaves a new key unclaimed.
- A second user cannot read or wake the charter.
- The sixth active Accept is refused.

## Out of scope

- Shipping any slice inside v1.
- Send, post, and other outbound actions.
- Standing runs that write memory or accept links.
- Agents that message each other, shared factory agents, teams.
- Voice.
- A separate agent directory, console, or sidebar tab.
- Computer use, code execution, image generation.
- Replaying missed days.

## Done when (for this doc)

1. The product brief’s after-v1 routines line points here.
2. The Dec 1 automations doc is marked superseded for unattended work.
3. The glossary names the standing agent, the charter, the glance, and the log.
