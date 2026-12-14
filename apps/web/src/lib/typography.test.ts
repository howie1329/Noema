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

test("note text stays centered with room for block controls", () => {
  const css = read("apps/web/src/components/shell/note-editor.css")
  assert.ok(css.includes("max-width: calc(40rem + 2 * var(--gutter))"))
  assert.ok(css.includes("padding: 3.25rem var(--gutter) 25vh"))
  assert.ok(css.includes("@container (width < 480px)"))
  assert.ok(css.includes(".note-tiptap-editor > :first-child"))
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
  assert.ok(editor.includes("550 2.125rem/1.2 var(--font-serif-display)"))
  assert.ok(editor.includes("400 1.0625rem/1.6875rem var(--font-serif-display)"))
  assert.match(editor, /:is\(h1, h2, h3\) \{[^}]*font-family: var\(--font-sans\)/)
  assert.match(editor, /h3 \{\s*font-size: 1\.0625rem/)
})

test("chat answers are Inter and the read-only note keeps prose size", () => {
  const parts = read("apps/web/src/components/chat/message-parts.tsx")
  const markdown = read("apps/web/src/components/chat/chat-markdown.tsx")
  assert.ok(markdown.includes("font-sans text-base leading-[26px]"))
  assert.ok(parts.includes('surface !== "rail"'))
  const assistant = parts.match(/function AssistantTextPart[\s\S]*?return \(/)?.[0] ?? ""
  assert.equal(assistant.includes("prose-noema"), false)

  const view = read("apps/web/src/components/shell/note-view.tsx")
  assert.match(view, /note-body whitespace-pre-wrap/)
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
  assert.match(sidebar, /truncate text-\[15px\] leading-tight font-semibold">/)
  assert.equal(sidebar.includes("tracking-tight"), false)
  assert.match(sidebar, /size-4/)
  const tree = read("apps/web/src/components/shell/projects-tree.tsx")
  assert.match(tree, /h-8 w-full items-center gap-2/)
  assert.match(tree, /text-sm leading-tight/)
  assert.equal(tree.includes("data-active:font-medium"), false)
})
