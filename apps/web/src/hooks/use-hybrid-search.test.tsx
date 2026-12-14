import { test } from "node:test"
import assert from "node:assert/strict"
import { Window } from "happy-dom"
import { createSearchCache, type SearchHit } from "../lib/hybrid-search"

test("progressive search debounces, refreshes and ignores stale requests", async (t) => {
  const dom = new Window()
  const React = await import("react")
  Object.assign(globalThis, {
    React,
    window: dom,
    document: dom.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  })
  const { act } = React
  const { createRoot } = await import("react-dom/client")
  const { ConvexReactClient, ConvexProvider } = await import("convex/react")
  const { useHybridSearch } = await import("./use-hybrid-search")
  const client = new ConvexReactClient("https://example.convex.cloud")
  const hit = (title: string): SearchHit => ({
    id: title as SearchHit["id"],
    kind: "note",
    title,
  })
  const keywords: string[] = []
  const semantic: string[] = []
  let resolveLate!: (hits: SearchHit[]) => void
  const late = new Promise<SearchHit[]>((resolve) => {
    resolveLate = resolve
  })
  Object.assign(client, {
    query: async (_: unknown, { text }: { text: string }) => {
      keywords.push(text)
      if (text === "error") throw Error()
      return text === "empty" ? [] : [hit(text)]
    },
    action: async (_: unknown, { text }: { text: string }) => {
      semantic.push(text)
      if (text === "late") return late
      if (text === "empty") return []
      if (text === "offline") throw Error()
      return [hit("semantic")]
    },
  })
  const root = createRoot(document.createElement("div"))
  const cache = { current: createSearchCache() }
  let state!: ReturnType<typeof useHybridSearch>
  function Probe({ text, revision }: { text: string; revision: number }) {
    state = useHybridSearch(text, revision, cache)
    return null
  }
  t.mock.timers.enable({ apis: ["setTimeout"] })
  async function render(text: string, revision = 0) {
    await act(async () =>
      root.render(
        <ConvexProvider client={client}>
          {text && <Probe text={text} revision={revision} />}
        </ConvexProvider>,
      ),
    )
  }
  async function tick(ms: number) {
    await act(async () => {
      t.mock.timers.tick(ms)
    })
  }
  try {
    await render("rapid")
    await tick(100)
    await render("ab")
    await tick(500)
    assert.deepEqual(keywords, ["ab"])
    assert.equal(semantic.length, 0)
    await render("first")
    await tick(149)
    assert.equal(state.isLoading, true)
    await tick(1)
    assert.equal(state.results[0].title, "first")
    await tick(249)
    assert.equal(semantic.length, 0)
    await tick(1)
    assert.equal(state.results.length, 2)
    await render("")
    await render("first")
    await tick(400)
    assert.equal(semantic.length, 1)
    cache.current.clear()
    await render("first", 1)
    await tick(400)
    assert.equal(semantic.length, 2)
    await render("late")
    await tick(400)
    await render("empty")
    await tick(150)
    assert.equal(state.isLoading, true)
    resolveLate([hit("obsolete")])
    await tick(250)
    assert.equal(state.results.length, 0)
    assert.equal(state.isLoading, false)
    assert.deepEqual(await cache.current.get("late", async () => []), [])
    await render("offline")
    await tick(400)
    assert.equal(state.results[0].title, "offline")
    assert.equal(state.error, false)
    await render("error")
    await tick(400)
    assert.equal(state.results[0].title, "semantic")
  } finally {
    await act(async () => root.unmount())
    t.mock.timers.reset()
    await client.close()
    await dom.happyDOM.close()
  }
})
