"""Exercise the production cache path with synthetic shards and no inference."""
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright
from prepare import prepare


def weights(page):
    return page.evaluate("""async () => {
      const names = await caches.keys()
      const entries = []
      for (const name of names) {
        const cache = await caches.open(name)
        for (const key of await cache.keys()) {
          entries.push([name, new URL(key.url).pathname, await (await cache.match(key)).text()])
        }
      }
      return entries
    }""")


def check(page, folder):
    page.on("dialog", lambda dialog: dialog.accept())
    requests = []
    page.on("request", lambda req: requests.append(req.url))
    page.goto("http://127.0.0.1:4173/")
    status = page.get_by_role("status")
    shard = folder / "params_shard_0.bin"
    shard.write_bytes(b"weights")
    for name in ["model.wasm", "mlc-chat-config.json", "tokenizer.json"]:
        (folder / name).write_bytes(b"never-persist")
    records = [{"dataPath": shard.name, "nbytes": 7}]
    (folder / "tensor-cache.json").write_text(json.dumps({"records": records}))
    prepare(folder, "1.5")
    index = json.loads((folder / "probe.json").read_text())
    expected = [["noema-local-probe-weights-v1-1.5", "/weights/" + index["assets"][-1]["sha256"], "weights"]]

    def inspect():
        page.locator("summary").click()
        page.locator("input").set_input_files(folder)
        page.locator("#inspect").click()

    inspect()
    expect(status).to_contain_text("Reused 0 bytes")
    assert weights(page) == expected
    page.reload()
    inspect()
    expect(status).to_contain_text("Reused 7 bytes")
    assert weights(page) == expected
    page.locator("#delete").click()
    expect(status).to_have_text("Cached weights deleted.")
    assert not weights(page)
    shard.write_bytes(b"corrupt")
    inspect()
    expect(status).to_contain_text("Probe failed")
    assert not weights(page)
    # Interrupt the worker as soon as the first verified shard is visible.
    shard.write_bytes(b"weights")
    page.evaluate("""() => {
      const status = document.querySelector("output")
      const observer = new MutationObserver(() => {
        if (status.textContent.startsWith("Verified ")) {
          observer.disconnect()
          document.querySelector("#cancel").click()
        }
      })
      observer.observe(status, {childList: true, characterData:true, subtree:true})
    }""")
    inspect()
    expect(status).to_contain_text("Cancelled")
    page.reload()
    assert weights(page) == expected
    page.locator("#delete").click()
    expect(status).to_have_text("Cached weights deleted.")
    assert not weights(page)
    assert page.evaluate("""async () => {
      const root = await navigator.storage.getDirectory()
      return !localStorage.length && !sessionStorage.length &&
        !(await indexedDB.databases()).length && (await root.keys().next()).done
    }""")
    assert all(url.startswith("http://127.0.0.1:4173/") for url in requests)
    print("PASS cold, warm, delete, integrity, cancellation, isolated storage")


with TemporaryDirectory() as tmp, sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    check(browser.new_page(), Path(tmp))
    browser.close()
