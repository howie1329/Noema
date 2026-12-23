import assert from "node:assert/strict"
import test from "node:test"
import { createNoteReader, splitNote } from "../src/note-context.js"
import { summarizeNote } from "../src/note-summary.js"
import {
  budgetFor,
  fitHistory,
  countTokens,
  retryContext,
} from "../src/token-budget.js"
import { getDefaultModelId } from "../src/models.js"
import { prepareNoteRequest } from "../src/chat-tools.js"

const model = getDefaultModelId()
const note = {
  _id: "source",
  userId: "owner",
  updatedAt: 1,
  title: "Release",
  body:
    "Ordinary details.\n\n".repeat(5500) +
    "# Final\n\n**Renewal** deadline: July 9.\n",
}
const reader = createNoteReader(note)

test("preserves Unicode, Markdown, CRLF and oversized blocks", () => {
  const source =
    "# Title\r\n\r\n| Item | 值 |\n\n```js\n" + "😀文本".repeat(200) + "\n```\n"
  const parts = splitNote(source, 40)
  assert.equal(parts.map((p) => p.markdown).join(""), source)
  for (const p of parts) {
    assert.equal(p.markdown, source.slice(p.start, p.end))
    assert.ok(p.tokens <= 40)
    assert.ok(p.markdown.isWellFormed())
  }
})
test("reads the tail by phrase, index, and inline anchor", () => {
  const last = reader.passages.at(-1)!
  assert.ok(last.start > 95000)
  assert.equal(
    reader.read({ query: "renewal deadline" }).passages?.[0]?.markdown,
    last.markdown,
  )
  assert.equal(
    reader.read({ startPassage: last.index }).passages?.[0]?.markdown,
    last.markdown,
  )
  assert.deepEqual(reader.read({ query: "missingword" }).passages, [])
  assert.ok(reader.read({ startPassage: 9000 }).error)
  assert.ok(reader.read({}).nextPassage)
  assert.match(
    reader.context("Rewrite above", 3000, "Renewal deadline: July 9.").content,
    /July 9/,
  )
  assert.throws(() => reader.context("Rewrite above", 3000, "Ordinary details"))
  assert.equal(reader.context("question", 50000).complete, true)
})
test("retains the last turn and enforces the input limit", () => {
  const messages = [
    { role: "user" as const, content: "old ".repeat(100) },
    { role: "assistant" as const, content: "answer" },
    { role: "user" as const, content: "current" },
  ]
  assert.deepEqual(fitHistory(messages, 40).messages, messages.slice(-1))
  assert.throws(() => fitHistory(messages, 1))
  const limits = budgetFor(model)
  assert.ok(limits.input + limits.output <= 64000)
})
test("whole-note summaries cover every section in order over multiple reductions", async () => {
  const data = createNoteReader({
    ...note,
    body: Array.from(
      { length: 15 },
      (_, i) => "# Topic " + i + "\n" + "facts ".repeat(45) + "MARK" + i + "\n",
    ).join(""),
  })
  let calls = 0
  const result = await summarizeNote(
    data,
    model,
    "Summarize",
    undefined,
    70,
    async (text) => {
      calls++
      return text.match(/MARK\d+/g)!.join(" ") + " detail".repeat(15)
    },
  )
  assert.ok(calls > 16)
  assert.equal(result.processedPassages, 15)
  assert.deepEqual(
    result.summary.match(/MARK\d+/g),
    data.passages.map((p) => "MARK" + p.index),
  )
})
test("failed or cancelled sections cannot produce complete summaries", async () => {
  await assert.rejects(
    summarizeNote(reader, model, "Summary", undefined, 3000, async () => {
      throw Error("provider")
    }),
    /provider/,
  )
  await assert.rejects(
    summarizeNote(
      reader,
      model,
      "Summary",
      AbortSignal.abort(),
      3000,
      async () => "never",
    ),
    /abort/i,
  )
})
test("partial context forces a whole summary and inline tools cannot read other notes", async () => {
  const request = "Summarize the whole note"
  const options = await prepareNoteRequest({
    client: {} as never,
    note: { ...note, body: note.body.repeat(3) },
    model,
    proposalId: "proposal",
    request,
    instructions: "",
    messages: [{ role: "user", content: request }],
  })
  const first = await options.prepareStep({
    stepNumber: 0,
    responseMessages: [],
    steps: [],
  } as never)
  assert.deepEqual(first?.toolChoice, {
    type: "tool",
    toolName: "summarize_note",
  })
  assert.ok(
    countTokens(JSON.stringify(first?.messages)) < budgetFor(model).input,
  )
  const read = options.tools.read_note!.execute!
  assert.deepEqual(await read({ noteId: "other" }, {} as never), {
    error: "Note not found or not accessible.",
  })
})

test("retries only a rejected context, once", async () => {
  let retries = 0
  const retry = async () => ++retries
  assert.equal(
    await retryContext(async () => {
      throw Error("context_length_exceeded")
    }, retry),
    1,
  )
  await assert.rejects(
    retryContext(async () => {
      throw Error("unauthorized")
    }, retry),
    /unauthorized/,
  )
  assert.equal(retries, 1)
})

for (const origin of ["chat", "inline"]) {
  test(
    origin +
      " edit_note retries missing quotes once and stops on success or stale revision",
    async () => {
      for (const error of ["missing", "stale"]) {
        let calls = 0
        const options = await prepareNoteRequest({
          client: {
            mutation: async (_: unknown, input: Record<string, unknown>) => {
              assert.equal(input.noteId, note._id)
              assert.equal(input.expectedBodyRevision, 3)
              assert.equal(input.origin, origin)
              return ++calls === 1
                ? { ok: false, error }
                : { ok: true, editId: "saved", edits: [], reason: "fix" }
            },
          } as never,
          note: { ...note, body: "Draft", bodyRevision: 3 },
          ...(origin === "chat" ? { chatId: "c" } : { proposalId: "p" }),
          model,
          request: "Fix",
          instructions: "",
          messages: [{ role: "user", content: "Fix" }],
        })
        const edit = () =>
          options.tools.edit_note!.execute!(
            {
              edits: [{ oldMarkdown: "Draft", newMarkdown: "Final" }],
              reason: "fix",
            },
            {} as never,
          )
        assert.match(JSON.stringify(await edit()), /error/)
        const output = await edit()
        if (error === "missing") {
          assert.match(JSON.stringify(output), /saved/)
          const next = await options.prepareStep({
            stepNumber: 1,
            responseMessages: [],
            steps: [{ toolResults: [{ toolName: "edit_note", output }] }],
          } as never)
          assert.equal(next?.toolChoice, "none")
        } else assert.match(JSON.stringify(output), /unavailable/)
        await edit()
        assert.equal(calls, error === "missing" ? 2 : 1)
      }
    },
  )
}
