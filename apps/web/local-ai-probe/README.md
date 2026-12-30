# Noema Private Chat · standalone pilot

Use desktop Chrome or Edge with WebGPU and shader-f16. This is a separate local production build with no Clerk, workspace, cloud inference or note access. Do not publish it. See the [pilot goals](../../../docs/prd/local-ai-mode.md).

## Start from the repository root

```sh
pnpm install --frozen-lockfile
pnpm --filter web local-ai:build
pnpm --filter web local-ai:preview
```

Open http://127.0.0.1:4173/. Use this numeric address because WebLLM special-cases localhost. Use the preview command to apply the document and worker security headers. Do not serve the output as ordinary static files.

1. Choose Qwen2.5 Instruct 1.5B or 0.5B. **Check download size** contacts Hugging Face for artifact metadata. Check the revision, remaining download and available disk space.
2. **Download & start** retrieves only the chosen model from Hugging Face and the compiled model library from GitHub. Verified weights stay in Cache Storage, including completed shards if you cancel. Config, tokenizer and WASM are loaded again each visit. The model registry resolves the current commit at consent time, so a future session may offer a different revision. File verification uses upstream metadata for the selected revision and independently pinned WASM digests.
3. Wait for the composer. Enter sends, Shift+Enter inserts a line break, and Stop returns the interrupted prompt to the composer. Replies are capped at 256 tokens. Shorten the prompt or start a new chat when the 2,048-token budget is full.
4. Expand the diagnostics under the composer to see load time, cache reuse, bytes downloaded, first-token latency and approximate decode speed. Use **Delete model** to unload and remove the selected weights. Deletion also cleans up the original probe's shared cache, which had no per-model ownership.
5. **New chat** clears the conversation and resets model context. Changing models, reloading, navigating away or closing the tab clears chat. Switching tabs keeps the conversation. Only one loaded session can hold the browser lock.

The dedicated download worker has no access to chat input and terminates before inference starts. The document and inference worker use connect-src 'none'. Messages and drafts live in React memory with temporary copies for inference. No transcript is saved by the app. Browser extensions, external keyboards, OS memory management and privileged debugging tools are outside this guarantee.

## Manual fallback

Use a trusted model snapshot on the test machine, outside this repo. Record its exact upstream commit, license and file sizes. Use [1.5B](https://huggingface.co/mlc-ai/Qwen2.5-1.5B-Instruct-q4f16_1-MLC) first and [0.5B](https://huggingface.co/mlc-ai/Qwen2.5-0.5B-Instruct-q4f16_1-MLC) separately. The folder must contain tensor-cache.json, all referenced params_shard binaries, tokenizer.json and mlc-chat-config.json. WebLLM 0.2.89 requests tensor-cache.json. Confirm the export matches that format before running.

From apps/web, supply the snapshot directory and corresponding size. The following downloads the matching compiled library and creates a local checksum index. The worker checks the executable against a separately pinned digest. Locally generated checksums detect changes after indexing and cannot establish the provenance of a snapshot.

```sh
folder=/absolute/path/to/snapshot
size=1.5
curl --fail --location --output "$folder/model.wasm" \
  "https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_87/base/Qwen2-${size}B-Instruct-q4f16_1_cs1k-webgpu.wasm"
python3 local-ai-probe/prepare.py "$folder" "$size"
```


Choose the matching size, expand **Local model files** and select the prepared directory. **Check cache only** exercises the weight adapter without a GPU. **Load folder** opens the same chat UI. Deletion does not remove your source folder.

## Verify

With the preview running, use a second shell from apps/web. Browser checks require Python 3.11+, Playwright and Chromium. Set CHROMIUM to a system executable if needed.

```sh
node --test local-ai-probe/session.test.ts
python -B local-ai-probe/check.py
python -B local-ai-probe/check_chat.py
```

The cache test uses real WebLLM cache lookup with synthetic files. The chat test intercepts requests in an isolated browser profile and substitutes fixture metadata, executable digests and a fake engine. The production application has no mock mode. The test exercises the actual UI, downloader, storage and inference worker protocol. It simulates back/forward lifecycle events and launches Chromium twice with the same profile.

Before relying on the pilot, test both real models. Check follow-up recall, warm restart, offline turns, tab restore, browser session restore and deletion. Inspect Network, Cache Storage, IndexedDB and OPFS throughout. Record real performance against the PRD. Simulated tests do not validate live upstream access, GPU compatibility or real generation quality.
