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
