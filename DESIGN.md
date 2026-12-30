# Noema design system

<!-- impeccable:design-schema 1 -->

Use this guide for new UI and design reviews. The workspace prioritizes reading, writing and quick navigation. Use typography, spacing and neutral surface changes to establish hierarchy. Reserve violet for AI. Keep controls close to the content they affect.

## Foundations

[Shared styles](packages/ui/src/styles/globals.css) define the base tokens. Use semantic tokens in components. The values below document the current themes. Apply surface overrides only inside their owning component.

| Surface or role | Light | Dark |
| --- | --- | --- |
| Background | `#FAFAF9` | `#151514` |
| Foreground | `#191918` | `#F2F2EE` |
| Muted foreground | `#686865` | `#ADADA7` |
| Card and popover | `#FFFFFF` | `#1E1E1D` |
| Border | `#E7E7E4` | `#333331` |
| Shared sidebar token | `#F5F5F3` | `#191918` |
| Workspace navigation | `#F6F6F6` | `#1C1C1C` |
| Navigation hover / selected | `#EAEAEA` / `#DEDEDE` | `#292929` / `#404040` |
| Editor and inspector canvas | `#FFFFFF` | `#151515` |
| Note body / heading | `#333333` / `#222222` | `#CECECE` / `#E0E0E0` |

Use neutral primary actions, destructive tokens for destructive actions and the AI accent for AI controls and activity. Derive editor borders and recessed surfaces from local ink and canvas colors. Keep selected, hovered and keyboard-focused states distinguishable.

### Typography and spacing

Use Inter Variable for the workspace, including notes and chat. Use the system monospace stack for code. Keep Source Serif 4 display styles scoped to marketing. Sizes assume a 16px root.

| Role | Size and treatment |
| --- | --- |
| Metadata, hints, status and group labels | 12px, muted, sentence case |
| Navigation, tabs, menu items and settings labels | 13px, medium for labels |
| Inspector chat | 13px / 21px |
| Full chat | 14px / 23px |
| Search input | 15px desktop, 16px narrow |
| Default note body | 16px / 26px, regular |
| Note headings H1 / H2 / H3 | 22px / 18px / 16px, semibold |
| Note title | 28px, semibold, 1.25 line height |

Use a 4px spacing scale with 6px and 10px half steps. Start with 8px between icons and labels, 16px panel insets and 24px between content groups. Use 6px corners for compact selections, 8px for controls and 12px for dialogs. Use subtle shadows for overlays.

### Shared controls

- Reuse [shared UI primitives](packages/ui/src/components). Keep page-specific styling local to the feature.
- Use 14–16px line icons and a 28px desktop target for compact actions. Give icon-only buttons accessible names and tooltips. Provide larger targets on touch screens.
- Use ghost buttons for secondary actions, a filled button for the primary action and a clear confirmation for permanent deletion.
- Use labeled switches for independent preferences, radio groups for mutually exclusive visible choices and selects when space is limited. Keep disabled controls legible.

## Workspace

The workspace at `/home` is a continuous surface. Separate the left navigation, central work area and optional right inspector with fine seams. Keep the editor mounted when opening overlays. Preserve active work, scroll position and unsent input across temporary view changes.

### Sidebar and header

- [Navigation](apps/web/src/components/shell/workspace-sidebar.css) defaults to 288px and resizes from 220–400px. Use 28px desktop rows with 13px labels, 16px icons and a neutral selection fill. Keep label weight stable on selection.
- Place collapse and navigation history at the top. Group New chat, Search and New note above Pinned, Workspace and Recent. Anchor the account control at the bottom. Recent defaults to five items before Show more. Users can choose 10, 15 or Hide.
- Place the editable workspace title at the top of the scrolling body. The title edits inline. Enter or blur commits a nonempty name and Escape cancels. The default uses the first name or Personal. The plus adds Untitled workspace and selects the title immediately.
- Center neutral dots and a trailing plus above the fixed footer. Fill the active dot and expose names on hover and to assistive technology. Left and right arrows move focus. Enter or Space selects. A horizontal trackpad or touch swipe over the strip moves one workspace, stopping at the ends. Slide the body for 180ms and skip motion when reduced motion is enabled.
- Keep the Workspace chevron independent from its heading, which opens Workspace home. Offer This workspace and All items, title search, type filters and sorting. Show more requests another 50 memberships. Window long lists while keeping keyboard and drag targets mounted.
- Align the 48px header with the side panels. Use 30px document tabs with 13px medium labels. A single document has a plain title. Multiple tabs use neutral fill on the active tab. Keep the right-panel toggle outside the horizontally scrolling tab list.
- Below 768px use a navigation drawer with 44px rows and 15px labels. Keep navigation and search reachable when collapsed.

## Note editor

[Editor styles](apps/web/src/components/shell/note-editor.css) apply to drafts, saved notes and read-only views. Preserve Markdown and title overrides through draft promotion, autosave and reopening.

- Center the writing column between equal gutters for block controls. Standard width is 720px, Wide is 960px and Full width uses available space. Text sizes are 14px, 16px by default and 18px, with 1.625 line height.
- Use 48px top padding, 20px after the title, 12px between paragraphs and 25vh of trailing writing space. Below 768px of editor width use 32px top padding. Below 480px use 16px side padding and a 24px title.
- Let titles wrap visually while storing a single line. Enter moves into the document after IME composition. Respect manual titles and the automatic title preference.
- Keep selection formatting and slash commands at 13px. Preserve selection during formatting. Make block actions accessible by pointer, keyboard and touch.
- `@` opens a mention menu for notes, chats, and folders in the current folder, then the rest of the workspace. Choosing an item inserts a Markdown link whose URL carries the item id. The chip stays keyboard-reachable, and activating it opens the item. `@noema` remains the ask. Properties stay out of Markdown.
- On saved notes, Ask Noema attaches a removable passage to the note chat. Wait for explicit submission. Keep inline `@noema` editing separate. Clear passage context when leaving the note.
- Confirm applied inline edits with an Undo action. Preserve newer writing and report conflicts if the note changed.
- Anchor live word count and save status below the scrolling document. Give failed saves a retry action. Keep status and properties out of Markdown.

## Memory

Open Personal Memory from the account menu or Folder memory from the folder header and its options menu. Each opens a document tab with a fixed title and editable Markdown. Reuse note typography, autosave and focus behavior. Preserve drafts on conflicts and show the saved text for comparison.

Personal Memory applies across workspaces. Its Use memory switch defaults on and controls automatic context for both scopes in chat and inline Ask. Manual edits and explicit commands remain available. Folder memory applies only inside that active folder. Confirm chat changes with compact View and Undo actions. Undo history expires after 30 days.

Learn automatically sits beside the memory controls in Personal Memory and defaults on. Use memory pauses learning without clearing the learning preference. Explain external processing in place. Routine learning is silent. Memory activity expands above the editor, preserves drafts and shows a review count, source, changes, Accept, Dismiss and Undo. Disable writes while edits are unsaved. Let labels wrap on narrow screens.

The inspector deletion dialog keeps memories by default. Offer an unchecked removal option for unedited memories supported only by the selected source. Explain how many linked memories stay because they were edited or have other support.

## Chat

[Full chat](apps/web/src/components/chat/full-chat.css) uses a centered 760px column with 24px message gaps. Put assistant replies on the canvas. Right-align user messages in recessed bubbles with 12px corners and up to 70% width on desktop. The inspector uses 16px message gaps and 16px side padding.

Keep the multiline composer anchored below the conversation with attachment, model and send controls visible. Show inline progress and Stop during generation. Suggested prompts populate the composer for review. Respect the Send with Enter preference and preserve Shift+Enter for line breaks.

In both chat composers, typing `@` opens the source picker. Arrow keys move through results, Enter or Tab selects, and Escape closes the picker. A selected source occupies one removable inline chip. Show clickable references in sent questions and a Sources row for successful reads. Source access lasts for the current message only.

### Standalone Private Chat pilot

The [local pilot](apps/web/local-ai-probe/README.md) uses the chat column, neutral actions and violet selection accent. Show download consent before opening the composer. Keep the private session notice visible and tuck local diagnostics below the composer. This isolated surface has no mentions, source picker, cloud actions or saved preferences. Enter sends and Shift+Enter adds a line break.

## Right inspector

Use one [inspector](apps/web/src/components/shell/workspace-inspector.tsx) with an underlined active view. Default to 340px, allow 300–520px and remember the width. Overlay below 800px of workspace width and fill the workspace below 500px. These thresholds use the space remaining after navigation.

- **Ask Noema** opens the latest conversation or an unsent draft. Keep previous conversations in a menu and preserve the composer across inspector tabs.
- **Details** groups inline properties, document statistics and actions. Under the properties, list outgoing links and notes that link here, then related notes when this note already has a current embedding. A row opens the item. Omit an empty list, and show a missing target as text. Keep deletion visually separated. Show sharing only when supported.
- **History** groups AI edit snapshots by date. Show the selected snapshot read-only in the center pane. Back to current returns to the live document without replacing its contents.

Show only applicable views for the active item. For notes, honor the configured initial view or the last-used view. Selection and history actions open their target view directly.

## Command palette

Open [workspace search](apps/web/src/components/shell/workspace-search.css) with `⌘K` or `Ctrl+K`. Use a 560px maximum width, 520px maximum height, fixed 52px input header and 36px keyboard guide. Scroll the results independently. Use 32px rows with 6px selection corners and 44px rows on narrow or short screens.

Show Recent and creation actions initially. While typing, offer All, Notes, Chats and Folders. Preserve relevance order and keyboard selection as results arrive. Highlight matches and show concise excerpts. Prefix with `>` for local commands. After a completed empty All search, offer a named note or an unsent AI question. Distinguish loading, failure and empty results.

## Settings

Open [Settings](apps/web/src/components/shell/settings-page.tsx) with `⌘,` or `Ctrl+,`. Use a centered dialog up to 920 × 680px with 208px navigation and 32px content padding. Below 768px use a full-screen layout. Use 22px category titles, 14px section headings, 13px labels and 12px descriptions.

| Category | Controls |
| --- | --- |
| General | Light, Dark and System previews, default inspector view and recent-item count |
| Editor | Segmented width and size choices, live writing preview and a reset limited to those two preferences |
| AI & Chat | Automatic note titles and Send with Enter |
| Shortcuts | Filterable bindings reflecting platform and send preference |
| Account | Profile, Clerk account management and sign out |

Remember the last category per account. Search across categories. Save preferences in the current browser and surface storage failures with Retry. See [preference defaults](apps/web/src/components/shell/preferences.ts).

## Accessibility and motion

- Give controls visible keyboard focus and meaningful labels. Expose selection, checked states and status changes to assistive technology. Pair color with text, shape or icons.
- Keep focus inside modal dialogs. Escape dismisses the active overlay and returns focus to its opener unless the action navigates elsewhere. Support arrow navigation and Enter in command lists.
- Keep keyboard selection immediate. Use brief functional transitions, including the 120ms palette and settings entrances. Respect `prefers-reduced-motion` and keep progress understandable without animation.
- Check both themes, narrow layouts, long labels, keyboard operation, loading, empty and failure states. Test constrained editor widths with both panels open.

## Marketing and authentication

The public page at `/` uses Source Serif 4 for display headings and Inter for interface text and body copy. Preserve the wordmark, clear sign-in and account creation actions, responsive layout and theme support. Use Clerk for authentication. Keep marketing typography and layout separate from workspace defaults.

- Keep the sticky header transparent at the top. Link Product and See how it works to their sections. Signed-in visits redirect to `/home`.
- Scope page colors and spacing to [landing.css](apps/web/src/components/landing/landing.css). Use a 44–72px serif headline and a neutral canvas. Reserve violet for AI.
- Start the local demo on Edit with working Undo. Cycle through Write, Ask, Edit and Find every seven seconds while visible. Pause on interaction and disable autoplay for reduced motion.
- Stack the overview and the two feature examples on phones. Keep the editor and AI response readable by hiding the sample sidebar and stacking the inspector. Finish with a signup action and footer.
