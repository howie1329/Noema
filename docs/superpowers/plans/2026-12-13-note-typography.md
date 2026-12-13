# Note typography Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Set the note as a 66-character Source Serif line, with a real italic, a lighter title, and Inter for chat.

**Architecture:** Font files and the two prose utilities live in `packages/ui/src/styles/globals.css`. The note measure lives in `apps/web/src/components/shell/note-editor.css`, because `ch` has to resolve against the 17px serif on the article. The column class in `apps/web/src/lib/content-layout.ts` keeps centering and padding only. Chat answers stop using `prose-noema`. Chrome that sits under 12px moves to `text-xs`.

**Tech Stack:** Tailwind v4 `@utility` in `packages/ui`, `@fontsource-variable/source-serif-4` (already installed; no new dependency), Node's built-in test runner for string locks.

## Global Constraints

- Serif stays Source Serif 4 Variable. Sans stays Inter Variable. No new font family.
- Note body stays `1.0625rem` (17px) with line-height `1.7`.
- Note text measure is `66ch`, computed on an element whose font-size is `1.0625rem` and whose family is Source Serif 4. The block gutter (`4.75rem`) and the right padding (`1.5rem`) sit outside that measure.
- Document title stays `1.875rem` / line-height `1.2` / letter-spacing `-0.02em`, at font-weight `500`.
- In-note headings stay weight `600`. Their letter-spacing is `0`. `h3` is `1.125rem`. `h1` stays `1.375rem`. `h2` stays `1.1875rem`.
- Chat answers on the main surface are Inter at `0.9375rem` (15px) with line-height `1.6`. The rail stays Inter `text-xs`.
- Chrome floor is 12px (`text-xs`). The design system already says this.
- Paragraph spacing (`0.55em`) stays as it is in this pass.
- Do not add a dependency. Do not edit the lockfile. Do not invent npm scripts.
- Do not commit secrets.

## File map

| Path | Responsibility |
| --- | --- |
| `packages/ui/src/styles/globals.css` | Font imports, `prose-noema`, `prose-noema-heading` |
| `apps/web/src/components/shell/note-editor.css` | Note measure, in-note heading scale, lining figures on headings and code |
| `apps/web/src/lib/content-layout.ts` | `NOTE_EDITOR_COLUMN_CLASS` drops `max-w-[52rem]` |
| `apps/web/src/lib/typography.test.ts` | Locks the strings above |
| `apps/web/src/components/chat/message-parts.tsx` | Assistant body face |
| `apps/web/src/components/shell/note-view.tsx` | Read-only note uses the same prose size |
| `apps/web/src/components/shell/main-area.tsx` | Tab and project-control size |
| `apps/web/src/components/shell/app-sidebar.tsx` | Wordmark tracking, notification badge |
| `DESIGN.md` | Record the measure, the title weight, the chat face, and the 12px floor |

## Out of scope

- Paragraph and heading margins. They are off the 1.7 line. Revisit after the measure is in.
- Marketing headline size (`text-3xl` / `sm:text-4xl`) and the marketing wordmark's `tracking-tight`.
- The block gutter width (`4.75rem`).
- `antialiased` on `body`.

---

### Task 1: Load italic and the optical-size cut

The default import is roman, weight axis only. Emphasis in a note is a slanted roman. The title and the body share one cut.

**Files:**
- Modify: `packages/ui/src/styles/globals.css` (the `@import` lines at the top)
- Test: `apps/web/src/lib/typography.test.ts`

**Interfaces:**
- Consumes: package `@fontsource-variable/source-serif-4` (installed). Files `opsz.css` and `opsz-italic.css` register family `Source Serif 4 Variable`, weight `200 900`. Roman is `font-style: normal`. Italic is `font-style: italic`.
- Produces: one family that can draw italic and can take `font-optical-sizing`. Later tasks set that property on the utilities.

- [ ] **Step 1: Write the failing test**

Create `apps/web/src/lib/typography.test.ts`:

```ts
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..")

function read(path: string) {
  return readFileSync(join(root, path), "utf8")
}

test("Source Serif loads the optical-size roman and italic", () => {
  const css = read("packages/ui/src/styles/globals.css")
  assert.match(css, /@import "@fontsource-variable\/source-serif-4\/opsz\.css"/)
  assert.match(
    css,
    /@import "@fontsource-variable\/source-serif-4\/opsz-italic\.css"/,
  )
  assert.equal(
    css.includes('@import "@fontsource-variable/source-serif-4";'),
    false,
  )
})
```

The bare import is the weight-only roman. It has to go, or the browser has two roman faces for the same family.

- [ ] **Step 2: Run the test and confirm it fails**

Run from the repo root:

```bash
node --experimental-strip-types --test apps/web/src/lib/typography.test.ts
```

Expected: FAIL. The bare `@import "@fontsource-variable/source-serif-4"` is still present, and the `opsz` imports are absent.

- [ ] **Step 3: Replace the import**

In `packages/ui/src/styles/globals.css`, replace:

```css
@import "@fontsource-variable/source-serif-4";
```

with:

```css
@import "@fontsource-variable/source-serif-4/opsz.css";
@import "@fontsource-variable/source-serif-4/opsz-italic.css";
```

Leave the Inter import as it is.

- [ ] **Step 4: Re-run the test**

```bash
node --experimental-strip-types --test apps/web/src/lib/typography.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/ui/src/styles/globals.css apps/web/src/lib/typography.test.ts
git commit -m "fix: load Source Serif italic and optical sizes"
```

---

### Task 2: Cap the note at 66 characters

`NOTE_EDITOR_COLUMN_CLASS` is `max-w-[52rem] px-6`. The article also has `padding-left: 4.75rem` from `.note-block-lane`, which overrides the left half of `px-6`. The text width is about 732px, near 85 characters at 17px.

`66ch` on the article is only correct when that article’s font-size is `1.0625rem`. The shell inherits `text-xs` (12px). A `66ch` cap on a 12px element is a short line. Set the font on `.note-editor-article.note-block-lane`, then cap the border box so the gutter and the right padding sit outside the text.

Tailwind preflight uses `border-box`, so the padding is inside `max-width`.

**Files:**
- Modify: `apps/web/src/components/shell/note-editor.css` (`.note-editor-article.note-block-lane`)
- Modify: `apps/web/src/lib/content-layout.ts`
- Modify: `apps/web/src/components/shell/note-editor.tsx` and `apps/web/src/components/shell/draft-note-editor.tsx` only if they stop spreading `NOTE_EDITOR_COLUMN_CLASS`. They should keep spreading it.
- Test: `apps/web/src/lib/typography.test.ts`

**Interfaces:**
- Consumes: `NOTE_EDITOR_COLUMN_CLASS` from `apps/web/src/lib/content-layout.ts`. Call sites: `note-editor.tsx`, `draft-note-editor.tsx`.
- Produces: `NOTE_EDITOR_COLUMN_CLASS = "mx-auto w-full px-6"`. Measure rule: `max-width: calc(66ch + 4.75rem + 1.5rem)` on `.note-editor-article.note-block-lane`.

- [ ] **Step 1: Add the failing assertions**

Append to `typography.test.ts`:

```ts
test("the note measure is 66ch on the serif article", () => {
  const layout = read("apps/web/src/lib/content-layout.ts")
  assert.match(
    layout,
    /NOTE_EDITOR_COLUMN_CLASS =\s*\n?\s*"mx-auto w-full px-6"/,
  )
  assert.equal(layout.includes("52rem"), false)
  const css = read("apps/web/src/components/shell/note-editor.css")
  assert.match(css, /\.note-editor-article\.note-block-lane \{[^}]*font-size:\s*1\.0625rem/s)
  assert.match(
    css,
    /max-width:\s*calc\(66ch \+ 4\.75rem \+ 1\.5rem\)/,
  )
})
```

- [ ] **Step 2: Run the test and confirm it fails**

```bash
node --experimental-strip-types --test apps/web/src/lib/typography.test.ts
```

Expected: FAIL on `52rem` still present, and on the `66ch` rule missing.

- [ ] **Step 3: Move the measure into the editor stylesheet**

`apps/web/src/lib/content-layout.ts`:

```ts
/** Primary reading column — wide mode toggle can widen this later. */
export const CONTENT_COLUMN_CLASS = "mx-auto w-full max-w-[720px] px-6"

/**
 * Note canvas alignment. The 66ch measure lives on
 * `.note-editor-article.note-block-lane` so `ch` uses the 17px serif.
 */
export const NOTE_EDITOR_COLUMN_CLASS = "mx-auto w-full px-6"
```

`CONTENT_COLUMN_CLASS` stays `max-w-[720px]`. Chat keeps it.

In `note-editor.css`, replace the block-lane rule:

```css
.note-editor-article.note-block-lane {
  padding-left: 4.75rem;
  font-family: var(--font-prose);
  font-size: 1.0625rem;
  max-width: calc(66ch + 4.75rem + 1.5rem);
}
```

The title input uses `text-[1.875rem]`, so it does not scale with the article’s 17px. The editor child also has `prose-noema`, which repeats the same size. Leave that class in place.

- [ ] **Step 4: Re-run the test**

```bash
node --experimental-strip-types --test apps/web/src/lib/typography.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/content-layout.ts apps/web/src/lib/typography.test.ts apps/web/src/components/shell/note-editor.css
git commit -m "fix: set the note measure to 66 characters"
```

---

### Task 3: Tracking, title weight, headings, figures

Body text is opened `0.01em`. Headings, including an `h3` the same size as the body, are tightened `0.02em`. The title and the headings are all weight 600.

**Files:**
- Modify: `packages/ui/src/styles/globals.css` (`prose-noema`, `prose-noema-heading`)
- Modify: `apps/web/src/components/shell/note-editor.css` (heading rules, code)
- Test: `apps/web/src/lib/typography.test.ts`

**Interfaces:**
- Consumes: the utilities from Task 1’s font. `noteTitleInputClassName` in `note-page-chrome.tsx` uses `prose-noema-heading` and does not set its own weight, so the utility change is the title change. The marketing headline and the chat empty-state title use the same utility, so they move to weight 500 as well. Their sizes stay put. In-note `h1`–`h3` set weight in `note-editor.css`, so they stay 600 when the utility drops to 500.
- Produces:
  - `prose-noema`: `letter-spacing: 0`, `font-optical-sizing: auto`, `font-variant-numeric: oldstyle-nums`. Size and leading unchanged.
  - `prose-noema-heading`: `font-weight: 500`, `letter-spacing: -0.02em`, `font-optical-sizing: auto`, `font-variant-numeric: lining-nums`.
  - In-note headings: weight `600`, `letter-spacing: 0`, lining figures, optical sizing. `h3` font-size `1.125rem`.
  - `pre` and `code`: `font-variant-numeric: lining-nums`.

- [ ] **Step 1: Add the failing assertions**

```ts
test("prose tracking, title weight, and heading steps", () => {
  const css = read("packages/ui/src/styles/globals.css")
  const prose = css.match(/@utility prose-noema \{[^}]*\}/s)?.[0] ?? ""
  const heading = css.match(/@utility prose-noema-heading \{[^}]*\}/s)?.[0] ?? ""
  assert.match(prose, /letter-spacing:\s*0;/)
  assert.match(prose, /font-variant-numeric:\s*oldstyle-nums/)
  assert.match(prose, /font-optical-sizing:\s*auto/)
  assert.equal(prose.includes("0.01em"), false)
  assert.match(heading, /font-weight:\s*500/)
  assert.match(heading, /letter-spacing:\s*-0\.02em/)
  assert.match(heading, /font-variant-numeric:\s*lining-nums/)

  const editor = read("apps/web/src/components/shell/note-editor.css")
  const h3 = editor.match(/\.note-tiptap-editor h3 \{[^}]*\}/s)?.[0] ?? ""
  assert.match(h3, /font-size:\s*1\.125rem/)
  const heads = editor.match(
    /\.note-tiptap-editor h1,\s*\.note-tiptap-editor h2,\s*\.note-tiptap-editor h3 \{[^}]*\}/s,
  )?.[0] ?? ""
  assert.match(heads, /letter-spacing:\s*0/)
  assert.match(heads, /font-weight:\s*600/)
  assert.equal(heads.includes("-0.02em"), false)
})
```

- [ ] **Step 2: Run the test and confirm it fails**

```bash
node --experimental-strip-types --test apps/web/src/lib/typography.test.ts
```

Expected: FAIL. Body still has `0.01em`. Heading utility is still weight `600`. `h3` is still `1.0625rem`.

- [ ] **Step 3: Update the utilities**

```css
@utility prose-noema {
  font-family: var(--font-prose);
  font-size: 1.0625rem;
  line-height: 1.7;
  letter-spacing: 0;
  font-optical-sizing: auto;
  font-variant-numeric: oldstyle-nums;
  color: var(--prose-foreground);
  text-wrap: pretty;
}

@utility prose-noema-heading {
  font-family: var(--font-heading);
  font-weight: 500;
  letter-spacing: -0.02em;
  font-optical-sizing: auto;
  font-variant-numeric: lining-nums;
  color: var(--prose-foreground);
  text-wrap: balance;
}
```

- [ ] **Step 4: Update in-note headings and code**

Shared heading rule:

```css
.note-tiptap-editor h1,
.note-tiptap-editor h2,
.note-tiptap-editor h3 {
  font-family: var(--font-heading);
  font-weight: 600;
  letter-spacing: 0;
  font-optical-sizing: auto;
  font-variant-numeric: lining-nums;
  color: var(--prose-foreground);
}
```

Leave the `h1` and `h2` size rules as they are. Replace the `h3` size rule:

```css
.note-tiptap-editor h3 {
  font-size: 1.125rem;
  line-height: 1.4;
  margin-top: 0.9em;
  margin-bottom: 0.2em;
}
```

On the existing `pre` rule, add `font-variant-numeric: lining-nums`. On the existing `code` rule, add the same. Oldstyle figures inherit from `prose-noema` on the editor, and code should keep lining figures.

- [ ] **Step 5: Re-run the test**

```bash
node --experimental-strip-types --test apps/web/src/lib/typography.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/ui/src/styles/globals.css apps/web/src/components/shell/note-editor.css apps/web/src/lib/typography.test.ts
git commit -m "fix: retune note tracking, title weight, and heading steps"
```

---

### Task 4: Set chat in Inter

`AssistantTextPart` applies `prose-noema` and `text-sm` together. The utilities disagree about size and leading, and a chat answer is set in the note’s serif.

**Files:**
- Modify: `apps/web/src/components/chat/message-parts.tsx` (`AssistantTextPart`, the `proseClass` around the text-sm / prose-noema line)
- Modify: `apps/web/src/components/shell/note-view.tsx` (the body div and the timestamp)
- Test: `apps/web/src/lib/typography.test.ts`

**Interfaces:**
- Consumes: `prose-noema` remains the note face. Chat must not use it.
- Produces: main-surface assistant text class `font-sans text-[0.9375rem] leading-[1.6]`. Rail class stays `text-xs leading-relaxed`. `note-view` body is `prose-noema` with `max-w-[66ch]`, without `text-sm` or `leading-relaxed`.

- [ ] **Step 1: Add the failing assertions**

```ts
test("chat answers are Inter and the read-only note keeps prose size", () => {
  const parts = read("apps/web/src/components/chat/message-parts.tsx")
  assert.match(parts, /font-sans text-\[0\.9375rem\] leading-\[1\.6\]/)
  const assistant = parts.match(/function AssistantTextPart[\s\S]*?return \(/)?.[0] ?? ""
  assert.equal(assistant.includes("prose-noema"), false)

  const view = read("apps/web/src/components/shell/note-view.tsx")
  assert.match(view, /prose-noema mt-6 max-w-\[66ch\] whitespace-pre-wrap text-foreground/)
  assert.equal(view.includes("text-sm leading-relaxed"), false)
  assert.equal(view.includes("text-[11px]"), false)
})
```

- [ ] **Step 2: Run the test and confirm it fails**

```bash
node --experimental-strip-types --test apps/web/src/lib/typography.test.ts
```

Expected: FAIL. `AssistantTextPart` still contains `prose-noema`.

- [ ] **Step 3: Change the assistant class**

In `message-parts.tsx`, replace the `proseClass` assignment:

```ts
  const proseClass =
    surface === "rail"
      ? "text-xs leading-relaxed"
      : "font-sans text-[0.9375rem] leading-[1.6]"
```

In `note-view.tsx`, the body div class becomes:

```tsx
<div className="prose-noema mt-6 max-w-[66ch] whitespace-pre-wrap text-foreground">
```

`66ch` is on that div, which carries `prose-noema`’s 17px, so the unit is the prose size. The timestamp class becomes `mt-8 text-xs text-muted-foreground`.

- [ ] **Step 4: Re-run the test**

```bash
node --experimental-strip-types --test apps/web/src/lib/typography.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/chat/message-parts.tsx apps/web/src/components/shell/note-view.tsx apps/web/src/lib/typography.test.ts
git commit -m "fix: set chat answers in Inter"
```

---

### Task 5: Bring chrome up to 12px

`DESIGN.md` already sets a 12px floor. These classes sit under it. The sidebar wordmark is `tracking-tight` at 12px.

**Files:**
- Modify: `apps/web/src/components/shell/main-area.tsx` (`text-[11px]` on the tab and on `ChatProjectControl`)
- Modify: `apps/web/src/components/shell/app-sidebar.tsx` (workspace name, notification `Badge`)
- Modify: every other `text-[11px]`, `text-[10px]`, and `text-[9px]` under `apps/web/src`:
  - `apps/web/src/components/shell/assistant-message-body.tsx`
  - `apps/web/src/components/chat/assistant-message-actions.tsx`
  - `apps/web/src/components/chat/chat-message.tsx`
  - `apps/web/src/components/chat/note-edit-applied-card.tsx`
  - `apps/web/src/components/shell/note-edit-proposal-card.tsx`
  - `apps/web/src/components/shell/note-version-history.tsx`
  - `apps/web/src/components/landing/account-card.tsx`
- Test: `apps/web/src/lib/typography.test.ts`

**Interfaces:**
- Produces: those class strings use `text-xs`. The notification badge is `size-4 text-xs leading-none` so a 12px digit fits. The workspace-name span drops `tracking-tight`.

- [ ] **Step 1: Add the failing assertion**

```ts
test("chrome type stays at the 12px floor", () => {
  const files = [
    "apps/web/src/components/shell/main-area.tsx",
    "apps/web/src/components/shell/app-sidebar.tsx",
    "apps/web/src/components/shell/assistant-message-body.tsx",
    "apps/web/src/components/chat/assistant-message-actions.tsx",
    "apps/web/src/components/chat/chat-message.tsx",
    "apps/web/src/components/chat/note-edit-applied-card.tsx",
    "apps/web/src/components/shell/note-edit-proposal-card.tsx",
    "apps/web/src/components/shell/note-version-history.tsx",
    "apps/web/src/components/landing/account-card.tsx",
  ]
  for (const file of files) {
    const source = read(file)
    assert.equal(source.includes("text-[11px]"), false, file)
    assert.equal(source.includes("text-[10px]"), false, file)
    assert.equal(source.includes("text-[9px]"), false, file)
  }
  const sidebar = read("apps/web/src/components/shell/app-sidebar.tsx")
  assert.match(sidebar, /truncate px-1 text-xs font-medium">/)
  assert.equal(sidebar.includes("tracking-tight"), false)
  assert.match(sidebar, /size-4 text-xs leading-none/)
})
```

On the current sidebar branch the workspace-name span is the same class string. If that branch has landed and the line moved, match the class, not a line number.

- [ ] **Step 2: Run the test and confirm it fails**

```bash
node --experimental-strip-types --test apps/web/src/lib/typography.test.ts
```

Expected: FAIL, naming a file that still has `text-[11px]` or `text-[9px]`.

- [ ] **Step 3: Replace the sizes**

Replace each `text-[11px]`, `text-[10px]`, and `text-[9px]` in the files listed above with `text-xs`. Keep the surrounding classes (`leading-relaxed`, `font-medium`, `uppercase`, and so on).

Workspace name, drop tracking:

```tsx
<span className="min-w-0 flex-1 truncate px-1 text-xs font-medium">
```

Notification badge:

```tsx
className="pointer-events-none absolute -top-0.5 -right-0.5 size-4 justify-center rounded-full p-0 text-xs leading-none"
```

- [ ] **Step 4: Re-run the test**

```bash
node --experimental-strip-types --test apps/web/src/lib/typography.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components apps/web/src/lib/typography.test.ts
git commit -m "fix: lift chrome type to the 12px floor"
```

---

### Task 6: Record it in the design system

**Files:**
- Modify: `DESIGN.md` (Shared density table, Typography bullets, App shell reading-column line)

- [ ] **Step 1: Update the density table and the type section**

In the shared density table:

- Document title: `prose-noema-heading` at `1.875rem`, weight 500, tracking `-0.02em`.
- Body (notes): `prose-noema` — 17px / 1.7, tracking 0, oldstyle figures, measure `66ch`.
- Meta / captions: keep the existing “12px floor” sentence.

Add two bullets under Typography:

- Note measure is `66ch` on the 17px serif. The block gutter sits outside that measure.
- Chat answers are Inter at 15px / 1.6 on the main surface, and `text-xs` on the rail.

Replace the app-shell line “Reading column ~720px” with: the note text is `66ch`; chat keeps the 720px column.

- [ ] **Step 2: Typecheck and lint the touched packages**

```bash
pnpm exec tsc --noEmit -p apps/web/tsconfig.json
pnpm exec eslint apps/web/src/components/chat/message-parts.tsx apps/web/src/components/shell/note-view.tsx apps/web/src/components/shell/main-area.tsx apps/web/src/components/shell/app-sidebar.tsx apps/web/src/lib/content-layout.ts apps/web/src/lib/typography.test.ts
```

Expected: both exit 0. `workspace-shell.tsx` has existing `no-unnecessary-condition` findings on master. Leave them.

- [ ] **Step 3: Look at a note**

Run `pnpm dev` and open a note that contains an italic word, an h1, an h2, an h3, a short code span, and a paragraph long enough to wrap. Confirm:

- The italic is a true italic, with a different letterform from the roman.
- A full line wraps near 66 characters.
- The title is lighter than the in-note headings.
- The h3 is visibly larger than the body.
- A chat answer on the main surface is Inter, and the note beside it is still serif.

This environment has no Clerk or Convex credentials, so the signed-in shell may not open. If it does not, say so, and treat the string tests plus a marketing-page check of the headline (weight 500, still serif) as the verification that ran.

- [ ] **Step 4: Commit**

```bash
git add DESIGN.md
git commit -m "docs: record the note measure and type scale"
```
