import test from "node:test"
import assert from "node:assert/strict"
import { questionWithPassage } from "./note-passage.ts"

test("quote each line of the selection separately from the question", () => {
  assert.equal(
    questionWithPassage("First\r\n\n# Last", "Why?"),
    "> First\n> \n> # Last\n\nWhy?",
  )
})
