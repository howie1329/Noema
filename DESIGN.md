# Noema — design system

<!-- impeccable:design-schema 1 -->

## World

**Quiet product.** Zinc canvas, black/white type, hairline borders, small shadows. Violet is reserved for AI affordances only. **Inter** for UI chrome; **Source Serif 4** for marketing display type. Notes use Inter.

Two surfaces share one density language; scale differs by job:

| Surface | Mode | Job |
| --- | --- | --- |
| Marketing `/` | Persuade | Invite someone to create an account |
| App `/home` | Operate | Daily workspace chrome |

## Shared density (Operate baseline)

Use these sizes across **app shell** and as the quiet reference for marketing chrome (nav, card controls). Marketing headline may sit one step larger; it must not return to oversized display type.

| Role | Pattern |
| --- | --- |
| Chrome base | `text-xs` outside the sidebar |
| Sidebar names | Inter 13px, 28px rows |
| Icons (chrome) | `size-3.5`, hit target `size-7`, muted unless active / AI |
| List / menu rows | sidebar 28px, `rounded-md`, 16px icons, 8px icon gap, 2px between rows |
| Section labels | 12px medium sentence case in the sidebar; elsewhere `text-xs` uppercase + tracking, muted |
| Meta / captions | `text-xs` (12px floor — no 10px chrome). Sidebar counts, empty, and loading stay here |
| Document title | Inter 28px/600, 24px on narrow screens, wrapping |
| Body (notes) | Inter 16px/26px, 720px measure, 12px paragraph gap |
| Subhead | `text-sm font-semibold` |
| Compact badges | `h-5`, `text-xs` |
| AI | Violet only (e.g. Ask Noema, AI checklist marks) |

**Do not:** sidebar rows at `h-9` with `rounded-xl`; a weight change on the active sidebar row; footer shortcut captions; violet on non-AI chrome.

## Color

| Role | Usage |
| --- | --- |
| Canvas | `zinc-100` light, `zinc-950` dark |
| Text | `foreground` / `muted-foreground` |
| Card | `card` on canvas, hairline border, small shadow |
| Primary CTA | `primary` — black in light, white in dark |
| AI marks | Violet wells / icons only |
| Privacy / neutral marks | Zinc wells — never violet |

## Typography

- **UI sans:** Inter Variable (`packages/ui` globals)
- **Display / prose serif:** Source Serif 4 Variable — `font-heading`, `prose-noema`, `prose-noema-heading` utilities
- **Marketing headline:** serif display, ~`text-3xl` / `sm:text-4xl`
- **Marketing body:** Inter `text-sm`, muted, narrow measure
- **App note title / body:** Inter 28px/600 and 16px/26px; shell stays Inter
- **Note measure:** `720px` on the 16px Inter body. The block gutter sits outside that measure.
- **Chat answers:** Inter 14px/23px in full-screen conversations and 13px/21px in the side panel. Keep replies directly on the editor canvas. Use a recessed user bubble up to 70% wide, 12px corners and 24px between messages. Keep attachment and model controls visible in the multiline composer.
- **Sidebar names:** Inter 13px. Counts, empty, and loading stay 12px. The active row is a wash, with no weight change. Search sits beside New chat.
- **Editor pane** uses white with #333333 body text or #151515 with #CECECE body text. Borders and code surfaces derive from the text color.

## Marketing page `/`

1. **Header:** wordmark left; feature names (Notes, Chat, Inbox) that do not navigate yet; Sign in and the theme toggle on the right. Sign in opens Clerk. Compact: `text-xs` links, `size-7` toggle, tight vertical padding.
2. **One screen:** left — brand row (mark + Noema + pronunciation), headline, one sentence (a tree of notes and chats the agent keeps filed, and a file when you need the context elsewhere), a small note example (`@noema` ask, the result, Undo when the result was an edit), then **Today** and **Next**. Right — account card. Today: write a note, ask from that note, a requested edit written in with undo. Next: filing with an inbox undo, the vault, then capture and a Markdown or PDF handoff. Violet wells only on AI lines.
3. **No footer.**
4. **Mobile:** content stacks; feature names wrap under the wordmark.

### Account card

- Clerk modal: Create account and Sign in. No email form inside the card.
- A signed-in person sees Open workspace, which goes to `/home`. A signed-in visit to `/` redirects to `/home`.
- Caption: “Free, with limits.”
- Density: `rounded-xl`, buttons ~`h-9`.

## App shell `/home`

- Zinc canvas; **sidebar**, **main**, and the **Ask Noema** rail as floating `rounded-xl` cards with ~8px gap.
- **Sidebar** uses a 288px default width, resizable from 220 to 400px. Place history beside collapse, then New chat, Search and New note. Keep Pinned, Workspace and Recent in that order with 24px gaps. Show five recent items before expansion and anchor the account avatar at the bottom.
- Use #1C1C1C in dark mode with #292929 hover and #404040 selection. Below 768px use a drawer with 44px rows and 15px labels.
- Main: live notes, chats, and project home.
- Note text is `720px`; full-screen chat uses a centered 760px column. Collapse via control + `⌘\`.

## Note editor

- Keep the article centered with a 48px desktop top inset, 20px title gap and 25vh after the last block. Use 16px side insets below 480px.
- Use 22px, 18px and 16px semibold headings. Selection controls and slash commands use 13px Inter.
- Keep word count and save status below the scrolling document. Use one right-panel toggle (⌘.) for Ask Noema, Details and History. Preserve chat input across mode changes. Remember the active mode and panel width (340px default, 300–520px). Overlay below 800px of workspace width and fill the workspace below 500px.
- Underline the active inspector view. Match the editor canvas and use 16px side padding, 13px labels and 12px metadata. Open Ask Noema on the latest conversation or an unsent draft. Keep Details properties inline and preview History snapshots read-only in the main column.
- Settings opens with ⌘, or Ctrl+, in a centered 920 × 680px dialog with 208px navigation and 32px content padding. Use full screen below 768px. Keep category titles at 22px, section headings at 14px, labels at 13px and descriptions at 12px. Search across categories and keep the editor reset scoped to width and text size.
- Open the command palette with ⌘K or Ctrl K. Keep the search field fixed above a scrollable list in a 560px dialog. Use 32px rows with 6px selection corners, 44px rows on narrow screens and 13px labels. Keep All in relevance order. Type > for local commands. Offer creation and an unsent AI draft only after an empty search completes.
- Align the 48px workspace header with both sidebars. Use 30px tabs with 13px medium labels, a neutral fill for the active tab and no underline. Keep the panel toggle outside the scrolling tab list.
- Ask Noema attaches selected text for review before sending. Inline @noema requests remain available in saved notes.

## Motion

Hover and focus only on marketing. App shell: functional motion only (collapse, collapsibles). Respect `prefers-reduced-motion`.

## Auth

Account creation and sign-in use Clerk modals from the marketing page. No separate `/auth` route.
