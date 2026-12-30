"""Run real production UI and workers with synthetic network fixtures and engine."""
from hashlib import sha256
import json
import os
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

HOME = 'http://127.0.0.1:4173/'
MODEL = 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC'
LIBRARY = '155ef7359c859f7d646f4c5adc548d779475da3e3196701c7a9d4b82827559a8'
FILES = {
    'tensor-cache.json': json.dumps({'records': [
        {'dataPath': 'params_shard_0.bin', 'nbytes': 7}]}).encode(),
    'params_shard_0.bin': b'weights',
    'mlc-chat-config.json': b'{}',
    'tokenizer.json': b'{}',
}
ENGINE = """
export const prebuiltAppConfig={model_list:[{model_id:'MODEL_ID'}]}
export const hasModelInCache=async()=>true
let interrupted=false
export const CreateMLCEngine=async()=>({
  interruptGenerate(){interrupted=true}, resetChat(){interrupted=false}, tokenize(s){return {length:s.length}},
  chat:{completions:{async *create({messages}){
    const content=messages.length===4?'follow-up':'assistant-marker'
    yield {choices:[{delta:{content}}]}
    if(messages.at(-1).content==="cancel"){
      while(!interrupted)await new Promise(r=>setTimeout(r,20))
      return
    }
    await new Promise(r=>setTimeout(r,100))
    yield {choices:[{delta:{content:' **safe** ![test](https://invalid.example/a)'}}],
           usage:{completion_tokens:7,prompt_tokens:21}}
  }}}
})
""".replace("MODEL_ID", MODEL)


def fixture(route):
    url = route.request.url
    if url.startswith(HOME):
        if '/lib-' in url:
            route.fulfill(content_type="text/javascript", body=ENGINE)
        elif '.worker-' in url:
            # Replace the executable pin in this intercepted test response only.
            response = route.fetch()
            route.fulfill(response=response, body=response.text().replace(
                LIBRARY, sha256(b'fixture').hexdigest()))
        else:
            route.continue_()
        return
    if url.startswith("https://huggingface.co/api/"):
        data = json.dumps({"sha": "a" * 40, "siblings": [
            {"rfilename": name, "size": len(body), "lfs": {"sha256": sha256(body).hexdigest()}}
            for name, body in FILES.items()]})
    elif url.startswith("https://raw.githubusercontent.com/"):
        data = b'fixture'
    else:
        assert '/resolve/' + 'a'*40 + '/' in url
        data = FILES[url.split('/')[-1]]
    route.fulfill(body=data, headers={"Access-Control-Allow-Origin": "*"})


def check(context):
    context.route("**/*", fixture)
    context.add_init_script("""Object.defineProperty(navigator,'gpu',{value:{
      requestAdapter:async()=>({features:new Set(['shader-f16']),
      requestDevice:async()=>({destroy(){}})})}})""")
    page = context.new_page()
    page.set_default_timeout(12000)
    page.on("dialog", lambda d: d.accept())
    requests, logs = [], []
    context.on("request", lambda req: requests.append(req.url))
    page.on("console", lambda msg: logs.append(msg.text))
    page.on("pageerror", lambda error: logs.append(str(error)))
    page.goto(HOME)
    composer = page.get_by_role("textbox", name="Message")

    def start():
        page.get_by_text("Check download size").click()
        page.get_by_text("Download & start").click()
        expect(composer).to_be_visible(timeout=8000)

    start()
    other = context.new_page()
    other.goto(HOME)
    other.get_by_text("Check download size").click()
    expect(other.get_by_role("status")).to_contain_text("Another tab")
    other.close()
    requests.clear()
    composer.fill("prompt-marker")
    composer.press("Enter")
    expect(page.locator(".markdown")).to_contain_text("assistant-marker")
    other = context.new_page()
    other.bring_to_front()
    page.bring_to_front()
    expect(page.locator(".markdown")).to_contain_text("assistant-marker")
    other.close()
    context.set_offline(True)
    composer.fill("again")
    composer.press("Enter")
    expect(page.locator(".markdown").last).to_contain_text("follow-up")
    assert not page.locator("img,a").count()
    composer.fill("x"*2000)
    composer.press("Enter")
    expect(page.get_by_role("alert")).to_contain_text("Context full")
    composer.fill("cancel")
    composer.press("Enter")
    page.get_by_role("button", name="Stop").click()
    expect(page.get_by_role("alert")).to_contain_text("Stopped")
    page.get_by_text("New chat").click()
    expect(composer).to_have_value("")
    assert not page.locator(".markdown,.bubble").count()
    composer.fill("prompt-marker")
    composer.press("Enter")
    expect(page.locator(".markdown")).to_be_visible()
    composer.fill("draft-marker")
    assert not requests, requests
    assert not any("marker" in entry for entry in logs)
    assert page.evaluate("""async()=>{
      const root=await navigator.storage.getDirectory()
      const names=await caches.keys()
      const cache=await caches.open(names[0])
      const keys=await cache.keys()
      return names.length===1 && keys.length===1 &&
        await (await cache.match(keys[0])).text()==="weights" &&
        !localStorage.length && !sessionStorage.length &&
        !(await indexedDB.databases()).length && (await root.keys().next()).done
    }""")
    context.set_offline(False)
    page.reload()
    assert not any("marker" in req for req in requests)
    requests.clear()
    expect(page.locator("h1")).to_have_text("Private chat")
    start()
    expect(composer).to_have_value("")
    assert not page.locator(".markdown,.bubble").count()
    composer.fill("draft-marker")
    assert not any("params_shard" in req for req in requests)
    page.get_by_text("Qwen 2.5 1.5B").click()
    expect(page.locator("h1")).to_have_text("Private chat")
    page.get_by_text("0.5B", exact=True).click()
    page.locator("#delete").click()
    expect(page.get_by_role("status")).to_have_text("Cached weights deleted.")
    assert len(page.evaluate("caches.keys()")) == 1
    page.get_by_text("1.5B", exact=True).click()
    start()
    composer.fill("draft-marker")
    page.evaluate("""() => {
        dispatchEvent(new PageTransitionEvent('pagehide', {persisted:true}))
        dispatchEvent(new PageTransitionEvent('pageshow', {persisted:true}))
    }""")
    expect(page.locator("h1")).to_have_text("Private chat")
    start()
    expect(composer).to_have_value("")
    page.locator("summary").click()
    page.get_by_text("Delete model", exact=True).click()
    expect(page.get_by_role("status")).to_have_text("Cached weights deleted.")
    assert not page.evaluate("caches.keys()")
    start()
    composer.fill("draft-marker")
    replacement=context.new_page()
    page.close()
    page=replacement
    composer=page.get_by_role("textbox", name="Message")
    page.goto(HOME)
    start()
    expect(composer).to_have_value("")
    composer.fill("prompt-marker")
    composer.press("Enter")
    expect(page.locator(".markdown")).to_be_visible()
    print("PASS simulated download, streaming, follow-up, offline, overflow, stop, reset, reload and storage")


with TemporaryDirectory() as profile, sync_playwright() as playwright:
    def launch():
        return playwright.chromium.launch_persistent_context(
            profile, executable_path=os.getenv("CHROMIUM"))

    browser = launch()
    check(browser)
    browser.close()
    browser = launch()
    page = browser.new_page()
    page.goto(HOME)
    expect(page.locator("h1")).to_have_text("Private chat")
    assert "marker" not in page.locator("body").inner_text()
    browser.close()
    print("PASS fresh page after chromium restart with same profile")
