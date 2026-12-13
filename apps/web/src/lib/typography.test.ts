import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "../../../..")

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
  const h3 =
    editor.match(/\.note-tiptap-editor h3 \{\s*font-size:[^}]*\}/s)?.[0] ?? ""
  assert.match(h3, /font-size:\s*1\.125rem/)
  const heads = editor.match(
    /\.note-tiptap-editor h1,\s*\.note-tiptap-editor h2,\s*\.note-tiptap-editor h3 \{[^}]*\}/s,
  )?.[0] ?? ""
  assert.match(heads, /letter-spacing:\s*0/)
  assert.match(heads, /font-weight:\s*600/)
  assert.equal(heads.includes("-0.02em"), false)
})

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
    "apps/web/src/components/shell/projects-tree.tsx",
    "apps/web/src/components/shell/sidebar-section.tsx",
    "apps/web/src/components/shell/sidebar-shortcuts.tsx",
    "apps/web/src/components/landing/get-started.tsx",
  ]
  for (const file of files) {
    const source = read(file)
    assert.equal(source.includes("text-[11px]"), false, file)
    assert.equal(source.includes("text-[10px]"), false, file)
    assert.equal(source.includes("text-[9px]"), false, file)
  }
  const sidebar = read("apps/web/src/components/shell/app-sidebar.tsx")
  assert.match(sidebar, /truncate px-2 text-\[15px\] leading-tight font-semibold">/)
  assert.equal(sidebar.includes("tracking-tight"), false)
  assert.match(sidebar, /size-4/)
  const tree = read("apps/web/src/components/shell/projects-tree.tsx")
  assert.match(tree, /h-8 w-full items-center gap-2/)
  assert.match(tree, /text-sm leading-tight/)
  assert.equal(tree.includes("data-active:font-medium"), false)
})
