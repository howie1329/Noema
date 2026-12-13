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