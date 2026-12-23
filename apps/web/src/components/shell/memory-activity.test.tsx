import assert from "node:assert/strict"
import { test } from "node:test"
import { renderToStaticMarkup } from "react-dom/server"
import { ConvexProvider, ConvexReactClient } from "convex/react"
import { LearningControl, MemoryActivity } from "./memory-activity"

test("paused recall preserves the learning preference and shows pending activity", async () => {
  Object.assign(globalThis, { React: await import("react") })
  const client = new ConvexReactClient("https://example.convex.cloud")
  try {
    Object.assign(client, {
      watchQuery: () => ({
        localQueryResult: () => [{ pending: true }],
        onUpdate: () => () => {},
        journal: () => undefined,
      }),
    })
    const html = renderToStaticMarkup(
      <ConvexProvider client={client}>
        <LearningControl enabled={false} learning />
        <MemoryActivity projectId={null} busy={false} />
      </ConvexProvider>
    )
    assert.match(html, /Learning is paused/)
    assert.match(html, /aria-checked="true"/)
    assert.match(html, /disabled/)
    assert.match(html, /Memory activity/)
    assert.match(html, /1 to review/)
  } finally {
    await client.close()
  }
})
