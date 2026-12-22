import assert from "node:assert/strict"
import { test } from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import { Window } from "happy-dom"

test("full-screen suggestions prefill without sending and preserve keyboard submission", async () => {
  const dom = new Window()
  Object.assign(globalThis, { React: await import("react") })
  for (const name of [
    "window",
    "document",
    "HTMLElement",
    "HTMLDivElement",
    "MouseEvent",
    "PointerEvent",
    "Element",
    "Node",
    "NodeFilter",
    "MutationObserver",
    "ResizeObserver",
    "HTMLInputElement",
    "HTMLTextAreaElement",
    "HTMLButtonElement",
    "KeyboardEvent",
    "Event",
    "getComputedStyle",
    "requestAnimationFrame",
    "cancelAnimationFrame",
    "localStorage",
    "CSS",
    "ShadowRoot",
  ] as const) {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      value: dom[name],
    })
  }
  const { createRoot } = await import("react-dom/client")
  const { ChatComposer } = await import("./chat-composer")
  const { DEFAULT_CHAT_MODEL_ID } = await import("./constants")
  const { useState, useRef } = await import("react")
  const sent: string[] = []
  function Harness({ surface }: { surface: "hero" | "thread" | "rail" }) {
    const [input, setInput] = useState("")
    return (
      <ChatComposer
        formRef={useRef<HTMLFormElement>(null)}
        input={input}
        busy={false}
        surface={surface}
        modelId={DEFAULT_CHAT_MODEL_ID}
        onModelIdChange={() => {}}
        onInputChange={setInput}
        onSend={async (text) => {
          sent.push(text)
        }}
      />
    )
  }
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  try {
    for (const [label, prompt] of [
      ["Draft a note", "Help me draft a note about "],
      ["Plan a project", "Help me plan a project for "],
      ["Explore an idea", "Help me think through "],
    ] as const) {
      root.render(<Harness key={label} surface="hero" />)
      await delay(100)
      assert.ok(host.querySelector('[aria-label="Attach files"]'))
      assert.ok(host.querySelector('[aria-label^="Model:"]'))
      const button = Array.from(host.querySelectorAll("button")).find(
        (b) => b.textContent === label,
      )
      assert.ok(button)
      button.click()
      await delay(45)
      const field = host.querySelector<HTMLElement>(".chat-entry")
      assert.ok(field)
      assert.equal(field.textContent, prompt)
      assert.equal(document.activeElement === field, true)
      assert.equal(host.textContent.includes(label), false)
      assert.ok(host.querySelector('[aria-label="Attach files"]'))
      assert.ok(host.querySelector('[aria-label^="Model:"]'))
      const press = (shiftKey: boolean) =>
        field.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            shiftKey,
            bubbles: true,
            cancelable: true,
          }),
        )
      const count = sent.length
      press(true)
      assert.equal(sent.length, count)
      press(false)
      assert.equal(sent.length, count + 1)
      assert.equal(sent.at(-1)?.trim(), prompt.trim())
    }
    const { PreferencesContext, defaults } =
      await import("../shell/preferences")
    root.render(
      <PreferencesContext.Provider value={{ ...defaults, sendOnEnter: false }}>
        <Harness surface="hero" />
      </PreferencesContext.Provider>,
    )
    await delay(100)
    Array.from(host.querySelectorAll("button"))
      .find((b) => b.textContent === "Draft a note")
      ?.click()
    await delay(45)
    const field = host.querySelector<HTMLElement>(".chat-entry")
    assert.ok(field)
    const before = sent.length
    for (const metaKey of [false, true]) {
      field.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          metaKey,
          bubbles: true,
          cancelable: true,
        }),
      )
      assert.equal(sent.length, before + Number(metaKey))
    }
    for (const surface of ["thread", "rail"] as const) {
      root.render(<Harness key={surface} surface={surface} />)
      await delay(30)
      assert.equal(
        Boolean(host.querySelector('[aria-label="Attach files"]')),
        true,
      )
      host.querySelector<HTMLElement>(".chat-entry")?.focus()
      await delay(45)
      assert.ok(host.querySelector('[aria-label="Attach files"]'))
      assert.equal(
        host.querySelector<HTMLElement>(".chat-entry")?.dataset.placeholder,
        surface === "thread" ? "Ask a follow-up…" : "Ask Noema…",
      )
      assert.equal(host.textContent.includes("Draft a note"), false)
    }
    const { MentionWorkspace } = await import("./chat-mentions")
    root.render(
      <MentionWorkspace.Provider
        value={{
          draft: () => ({ text: "", files: [] }),
          open: () => {},
          search: async () => [{ kind: "note", title: "Roadmap", id: "plan" }],
        }}
      >
        <Harness key="mention" surface="thread" />
      </MentionWorkspace.Provider>,
    )
    await delay(80)
    const composer = host.querySelector<HTMLElement>(".chat-entry")!
    const editor = (
      composer as HTMLElement & { editor: import("@tiptap/core").Editor }
    ).editor
    editor.commands.insertContent("me@example.com ")
    await delay(20)
    assert.equal(host.querySelector("[role=option]"), null)
    editor.commands.insertContent("@road")
    await delay(160)
    assert.ok(host.querySelector("[role=option]"))
    const key = (key: string) =>
      composer.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
      )
    const count = sent.length
    key("Enter")
    await delay(45)
    assert.equal(sent.length, count)
    assert.equal(
      host.querySelector(".chat-reference span")?.textContent,
      "@Roadmap",
    )
    key("Enter")
    assert.equal(
      sent.at(-1)?.trim(),
      "me@example.com [Roadmap](noema://note/plan)",
    )
  } finally {
    root.unmount()
    await dom.happyDOM.close()
  }
})

test("chat Markdown renders structure and keeps untrusted markup inert", async () => {
  Object.assign(globalThis, { React: await import("react") })
  const { renderToStaticMarkup } = await import("react-dom/server")
  const { ChatMarkdown } = await import("./chat-markdown")
  const text = [
    "## Plan",
    "",
    "- **Ship**",
    "  - Test",
    "",
    "> Quote",
    "",
    "|A|B|",
    "|---|---|",
    "|1|2|",
    "",
    "Use `code`",
    "",
    "[unsafe](javascript:alert(1))",
    "",
    "<script>alert(1)</script>",
  ].join("\n")
  const html = renderToStaticMarkup(<ChatMarkdown text={text} />)
  for (const tag of ["h3", "ul", "strong", "blockquote", "table", "code"])
    assert.ok(html.includes("<" + tag + ">"), html)
  assert.doesNotMatch(html, /<script|javascript:/)
})

test("full-screen answers show Markdown, Copy and Stop while rail answers retain plain text", async () => {
  Object.assign(globalThis, { React: await import("react") })
  const { renderToStaticMarkup } = await import("react-dom/server")
  const { ChatMessage } = await import("./chat-message")
  const message = {
    id: "reply",
    role: "assistant" as const,
    parts: [{ type: "text" as const, text: "**Release**" }],
  }
  const thread = renderToStaticMarkup(
    <ChatMessage message={message} showStop />,
  )
  assert.match(thread, /<strong>Release<\/strong>/)
  assert.match(thread, /aria-label="Copy"/)
  assert.match(thread, /aria-label="Stop"/)
  assert.doesNotMatch(thread, /message-avatar/)
  const answer = renderToStaticMarkup(
    <ChatMessage message={message} latest onRetry={() => {}} />,
  )
  assert.match(answer, /aria-label="Add to note"/)
  assert.match(answer, /aria-label="Retry question"/)
  assert.doesNotMatch(answer, /message-header/)
  const question = renderToStaticMarkup(
    <ChatMessage message={{ ...message, role: "user" }} onEdit={() => {}} />,
  )
  assert.match(question, /aria-label="Edit question"/)
  assert.doesNotMatch(question, /aria-label="Add to note"/)
  const rail = renderToStaticMarkup(
    <ChatMessage message={message} surface="rail" />,
  )
  assert.match(rail, /\*\*Release\*\*/)
  assert.doesNotMatch(rail, /chat-markdown|aria-label="Stop"/)
})
