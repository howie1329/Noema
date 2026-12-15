import assert from "node:assert/strict"
import { test } from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import type { Id } from "@convex/_generated/dataModel"
import { Window } from "happy-dom"

test("workspace shortcut, recent actions, dismissal and result selection", async () => {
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
  const { WorkspaceSearchDialog, SearchTrigger } =
    await import("./workspace-header")
  const client = new ConvexReactClient("https://example.convex.cloud")
  let semanticCalls = 0
  Object.assign(client, {
    watchQuery: () => ({
      localQueryResult: () => 0,
      onUpdate: () => () => {},
      journal: () => undefined,
    }),
    action: async (_: unknown, { text }: { text: string }) => {
      if (text === "missing") return []
      semanticCalls++
      return [{ id: "third", kind: "note", title: "Snow" }]
    },
    query: async (_: unknown, { text }: { text: string }) =>
      text && text !== "missing"
        ? [
            { id: "note", kind: "note", title: "Winter" },
            { id: "second", kind: "chat", title: "Wind" },
          ]
        : [],
  })
  const host = document.body.appendChild(document.createElement("div"))
  const draft = document.body.appendChild(document.createElement("textarea"))
  draft.value = "unsaved"
  const root = createRoot(host)
  let selected = ""
  let failCreation = true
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
    const item = {
      id: "saved" as Id<"notes">,
      kind: "note" as const,
      title: "Saved work",
    }
    const { useState } = await import("react")
    function Harness({
      iconOnly,
      account = "test",
    }: {
      iconOnly: boolean
      account?: string | null
    }) {
      const [open, setOpen] = useState(false)
      return (
        <ConvexProvider client={client}>
          <SearchTrigger
            disabled={false}
            iconOnly={iconOnly}
            onClick={() => setOpen(true)}
          />
          <WorkspaceSearchDialog
            open={open}
            onOpenChange={setOpen}
            account={account}
            recent={[item]}
            onNewChat={noop}
            onCreateNamedNote={async (title) => {
              if (failCreation) {
                failCreation = false
                throw new Error("test failure")
              }
              selected = "create:" + title
            }}
            onAskQuery={(text) => {
              selected = "ask:" + text
            }}
            onToggleSidebar={noop}
            onToggleTheme={noop}
            noteActions={{
              open: (mode) => {
                selected = mode
              },
              pinned: false,
            }}
            onNewFolder={noop}
            onNewNote={noop}
            onSelect={(hit) => {
              selected = hit.id
            }}
          />
        </ConvexProvider>
      )
    }
    root.render(<Harness iconOnly={false} />)
    await delay(60)
    const trigger = host.querySelector<HTMLButtonElement>(
      '[aria-label="Search Noema"]',
    )
    assert.ok(trigger)
    assert.match(trigger.textContent, /Search/)
    trigger.click()
    await delay(100)
    assert.equal(document.activeElement?.getAttribute("role"), "combobox")
    press("Escape")
    await delay(150)
    root.render(<Harness iconOnly />)
    await delay(60)
    assert.equal(
      host.querySelector('[aria-label="Search Noema"]')?.textContent,
      "",
    )
    await delay(60)
    draft.focus()
    press("k", { metaKey: true })
    await delay(100)
    assert.match(document.body.textContent, /Saved work/)
    assert.match(document.body.textContent, /New folder/)
    assert.equal(document.activeElement.getAttribute("role"), "combobox")
    press("ArrowDown")
    await delay(20)
    assert.match(
      document.querySelector('[aria-selected="true"]')?.textContent || "",
      /New note/,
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
    press("ArrowDown")
    await delay(240)
    assert.match(document.body.textContent, /Snow/)
    assert.match(
      document.querySelector('[aria-selected="true"]')?.textContent ?? "",
      /Wind/,
    )
    press("Enter")
    await delay(20)
    assert.equal(selected, "second")

    async function repeatSearch() {
      await delay(150)
      press("k", { metaKey: true })
      await delay(100)
      const field = document.querySelector("input")
      assert.ok(field)
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set?.call(field, "win")
      field.dispatchEvent(new Event("input", { bubbles: true }))
      await delay(480)
      assert.match(document.body.textContent, /Snow/)
      press("Escape")
    }
    await repeatSearch()
    assert.equal(semanticCalls, 1)
    root.render(<Harness iconOnly account={null} />)
    await delay(100)
    root.render(<Harness iconOnly account="another" />)
    await repeatSearch()
    assert.equal(semanticCalls, 2)

    async function typeQuery(text: string) {
      await delay(150)
      press("k", { metaKey: true })
      await delay(100)
      const field = document.querySelector("input")
      assert.ok(field)
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set?.call(field, text)
      field.dispatchEvent(new Event("input", { bubbles: true }))
      await delay(480)
    }
    await typeQuery(">history")
    assert.match(document.body.textContent, /Version history/)
    assert.doesNotMatch(document.body.textContent, /Winter/)
    assert.equal(semanticCalls, 2)
    press("Enter")
    await delay(20)
    assert.equal(selected, "history")
    await typeQuery("new")
    assert.match(document.body.textContent, /New note/)
    assert.match(document.body.textContent, /Winter/)
    const chats = Array.from(document.querySelectorAll("button")).find(
      (button) => button.textContent === "Chats",
    )
    assert.ok(chats)
    chats.click()
    await delay(30)
    assert.doesNotMatch(document.body.textContent, /Winter|New note/)
    assert.match(document.body.textContent, /Wind/)
    press("Escape")
    await typeQuery("missing")
    assert.match(document.body.textContent, /Create note/)
    press("ArrowDown")
    await delay(20)
    press("Enter")
    await delay(30)
    assert.equal(selected, "ask:missing")
    await typeQuery("missing")
    press("Enter")
    await delay(40)
    assert.equal(document.activeElement.getAttribute("role"), "combobox")
    assert.equal(document.querySelector("input")?.value, "missing")
    press("Enter")
    await delay(40)
    assert.equal(selected, "create:missing")
    const { SidebarSection } = await import("./sidebar-section")
    const { ShortcutRows } = await import("./sidebar-shortcuts")
    let toggled = ""
    function renderSection(account: string) {
      root.render(
        <SidebarSection key={account} account={account} label="Recent">
          <ShortcutRows
            items={[item]}
            activeId={null}
            actions={{
              pins: [],
              toggle: (id) => {
                toggled = id
              },
            }}
            onSelect={(row) => {
              selected = row.id
            }}
          />
        </SidebarSection>,
      )
    }
    renderSection("test")
    await delay(80)
    host.querySelector<HTMLButtonElement>('[title="Saved work"]')?.click()
    assert.equal(selected, "saved")
    host
      .querySelector<HTMLButtonElement>('[aria-label="Actions for Saved work"]')
      ?.click()
    await delay(80)
    document.querySelector<HTMLElement>("[role=menuitem]")?.click()
    await delay(60)
    assert.equal(toggled, "saved")
    const section = () =>
      host.querySelector<HTMLButtonElement>("[data-slot=collapsible-trigger]")
    section()?.click()
    await delay(80)
    assert.equal(section()?.getAttribute("aria-expanded"), "false")
    renderSection("another")
    await delay(60)
    assert.equal(section()?.getAttribute("aria-expanded"), "true")
    renderSection("test")
    await delay(60)
    assert.equal(section()?.getAttribute("aria-expanded"), "false")
  } finally {
    root.unmount()
    await client.close()
    await dom.happyDOM.close()
  }
})
