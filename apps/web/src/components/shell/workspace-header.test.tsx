import assert from "node:assert/strict"
import { test } from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import { Window } from "happy-dom"

test("workspace shortcut, recent actions, dismissal and result selection", async () => {
  const dom = new Window()
  Object.assign(globalThis, { React: await import("react") })
  for (const name of [
    "window",
    "document",
    "HTMLElement",
    "Element",
    "Node",
    "NodeFilter",
    "MutationObserver",
    "ResizeObserver",
    "HTMLInputElement",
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
  const { ConvexProvider, ConvexReactClient } = await import("convex/react")
  const { WorkspaceHeader } = await import("./workspace-header")
  const client = new ConvexReactClient("https://example.convex.cloud")
  Object.assign(client, {
    query: async (_: unknown, { text }: { text: string }) =>
      text ? [{ id: "note", kind: "note", title: "Winter" }] : [],
  })
  const host = document.body.appendChild(document.createElement("div"))
  const draft = document.body.appendChild(document.createElement("textarea"))
  draft.value = "unsaved"
  const root = createRoot(host)
  let selected = ""
  const noop = () => {}
  const press = (key: string, options: KeyboardEventInit = {}) =>
    document.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
        ...options,
      }),
    )
  try {
    root.render(
      <ConvexProvider client={client}>
        <WorkspaceHeader
          account="test"
          sidebarOpen={false}
          onToggleSidebar={noop}
          activeId={null}
          onNewChat={noop}
          onNewFolder={noop}
          onNewNote={noop}
          onSelect={(hit) => {
            selected = hit.id
          }}
        />
      </ConvexProvider>,
    )
    await delay(60)
    draft.focus()
    press("k", { metaKey: true })
    await delay(100)
    assert.match(document.body.textContent, /New folder/)
    assert.equal(document.activeElement?.getAttribute("role"), "combobox")
    press("ArrowDown")
    await delay(20)
    assert.match(
      document.querySelector('[aria-selected="true"]')?.textContent || "",
      /New chat/,
    )
    press("Escape")
    await delay(150)
    assert.equal(document.activeElement === draft, true)
    assert.equal(draft.value, "unsaved")
    press("k", { ctrlKey: true })
    await delay(100)
    assert.equal(document.activeElement.getAttribute("role"), "combobox")
    press("Escape")
    await delay(150)
    host.querySelector<HTMLButtonElement>('[aria-haspopup="dialog"]')?.click()
    await delay(100)
    const input = document.querySelector("input")
    assert.ok(input)
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set?.call(input, "win")
    input.dispatchEvent(new Event("input", { bubbles: true }))
    await delay(240)
    assert.match(document.body.textContent, /Winter/)
    press("Enter")
    await delay(20)
    assert.equal(selected, "note")
  } finally {
    root.unmount()
    await client.close()
    await dom.happyDOM.close()
  }
})
