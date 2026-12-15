import assert from "node:assert/strict"
import { test } from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import { Window } from "happy-dom"
import { defaults, usePreferences } from "./preferences"

test("settings survive remount, stay scoped to the account and recover from invalid storage", async () => {
  const dom = new Window()
  Object.assign(globalThis, {
    React: await import("react"),
    window: dom,
    document: dom.document,
    localStorage: dom.localStorage,
  })
  const { createRoot } = await import("react-dom/client")
  const root = createRoot(document.createElement("div"))
  let state: ReturnType<typeof usePreferences> | undefined
  function Harness({ id }: { id: string }) {
    state = usePreferences(id)
    return null
  }
  const saved = {
    panel: "history",
    recent: 0,
    width: "wide",
    size: "large",
    autoTitle: false,
    sendOnEnter: false,
  } as const
  try {
    root.render(<Harness id="a" />)
    await delay(40)
    assert.ok(state)
    state.update(saved)
    await delay(20)
    root.render(<Harness key="b" id="b" />)
    await delay(30)
    assert.deepEqual(state.preferences, defaults)
    root.render(<Harness key="a" id="a" />)
    await delay(30)
    assert.deepEqual(state.preferences, saved)
    localStorage.setItem("noema.preferences.a", "{")
    root.render(<Harness key="again" id="a" />)
    await delay(30)
    assert.deepEqual(state.preferences, defaults)
  } finally {
    root.unmount()
    await dom.happyDOM.close()
  }
})
