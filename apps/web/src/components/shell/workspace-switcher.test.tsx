import assert from "node:assert/strict"
import { test } from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import type { Doc, Id } from "@convex/_generated/dataModel"
import { Window } from "happy-dom"
import { visibleRange } from "./use-windowed-rows"

test("large lists mount the viewport with bounded overscan", () => {
  for (const stride of [30, 46, 48]) {
    const { start, end } = visibleRange(10000, 5000 * stride, 800, stride)
    assert.equal(start, 4992)
    assert.ok(end - start <= Math.ceil(800 / stride) + 16)
    assert.equal(visibleRange(10000, 9998 * stride, 800, stride).end, 10000)
  }
})

test("workspace sessions preserve independent drafts and skip unvisited views", async () => {
  const dom = new Window()
  Object.assign(globalThis, { React: await import("react") })
  for (const key of [
    "window",
    "document",
    "HTMLElement",
    "Element",
    "Node",
    "MouseEvent",
    "localStorage",
    "getComputedStyle",
    "requestAnimationFrame",
    "cancelAnimationFrame",
  ] as const)
    Object.defineProperty(globalThis, key, {
      configurable: true,
      value: dom[key],
    })
  const { createRoot } = await import("react-dom/client")
  const { Sessions, useSession } = await import("./workspace-switcher")
  const spaces: Doc<"workspaces">[] = ["Personal", "Launch", "University"].map(
    (name, i) => ({
      _id: name as Id<"workspaces">,
      _creationTime: i,
      userId: "owner" as Id<"users">,
      name,
      order: i,
      isDefault: i === 0,
    })
  )
  const root = createRoot(
    document.body.appendChild(document.createElement("div"))
  )
  function Draft() {
    const session = useSession()
    if (!session) return null
    return (
      <div data-active={session.active}>
        <input aria-label={session.space.name} />
        <button
          onClick={() =>
            session.select(spaces[session.space.order === 0 ? 1 : 0])
          }
        >
          Switch
        </button>
      </div>
    )
  }
  function active() {
    return document.querySelector('[data-active="true"]')!
  }
  try {
    root.render(
      <Sessions spaces={spaces}>
        <Draft />
      </Sessions>
    )
    await delay(50)
    const field = active().querySelector("input")!
    field.value = "Unsent text"
    active().querySelector("button")!.click()
    await delay(50)
    assert.equal(active().querySelector("input")?.value, "")
    assert.equal(document.querySelectorAll("input").length, 2)
    assert.equal(localStorage.getItem("noema:active:owner"), "Launch")
    active().querySelector("button")!.click()
    await delay(50)
    assert.equal(active().querySelector("input")?.value, "Unsent text")
  } finally {
    root.unmount()
    await dom.happyDOM.close()
  }
})
