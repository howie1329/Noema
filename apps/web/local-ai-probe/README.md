# Local AI feasibility probe

Milestone 1 only. This standalone production build has no workspace route, conversation input, auth, or external asset requests. Run on loopback in a fresh Chrome or Edge profile. Do not host this build. See the [pilot gates](../../../docs/prd/local-ai-mode.md).

## Start from the repo root

```sh
pnpm install --frozen-lockfile
cd apps/web
pnpm exec vite build --config local-ai-probe/vite.config.ts
pnpm exec vite preview --config local-ai-probe/vite.config.ts --strictPort
```

Open http://127.0.0.1:4173/. Use the production preview to apply the no-store and Content Security Policy headers. Use the numeric loopback address because WebLLM special-cases library URLs containing localhost.

## Verify without a GPU

With the preview running, in a second shell from apps/web, use Python 3.11+ with Playwright and Chromium.

```sh
python -B local-ai-probe/check.py
```

Set CHROMIUM to a system browser executable if needed. The test uses a temporary profile and synthetic files. It exercises the real WebLLM hasModelInCache path, inspects Cache Storage keys and bodies, checks IndexedDB, OPFS and web storage, and verifies reuse, rejection of damaged files, cancellation and deletion. It does not prove real inference or chat privacy.

## Run the real gate

Use a trusted model snapshot on the test machine, outside this repo. Record its exact upstream commit, license and file sizes. Use [1.5B](https://huggingface.co/mlc-ai/Qwen2.5-1.5B-Instruct-q4f16_1-MLC) first and [0.5B](https://huggingface.co/mlc-ai/Qwen2.5-0.5B-Instruct-q4f16_1-MLC) separately. The folder must contain tensor-cache.json, all referenced params_shard binaries, tokenizer.json and mlc-chat-config.json. WebLLM 0.2.89 requests tensor-cache.json. Confirm the export matches that format before running.

From apps/web, supply the snapshot directory and corresponding size. The following downloads the matching compiled library and creates a local checksum index. The worker checks the executable against a separately pinned digest. Locally generated checksums detect changes after indexing and cannot establish the provenance of a snapshot.

```sh
folder=/absolute/path/to/snapshot
size=1.5
curl --fail --location --output "$folder/model.wasm" \
  "https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_87/base/Qwen2-${size}B-Instruct-q4f16_1_cs1k-webgpu.wasm"
python3 local-ai-probe/prepare.py "$folder" "$size"
```

1. Select that directory. Click Delete cached weights for a cold start, then Run inference. Expect a title about planting tomatoes. Record startup time, first token and approximate decode speed. This measures local file reads and initialization, not internet download time.
2. In DevTools check that only hash-addressed weight bytes exist under noema-local-probe-weights-v1. Confirm no unexpected network requests, persisted metadata or generation journals. Repeat after closing the tab during loading.
3. Reload, select the same folder and run again. Reused bytes should equal total weight bytes. Auxiliary files are read anew from the source folder each time. Delete and confirm the next load reuses zero bytes.
4. Repeat for the other model. Do not advance to Private Chat until real inference, interruption and deletion pass. Stop if the worker adapter requires a runtime fork.

The source folder is a local test fixture. The probe never copies auxiliary files into browser storage or removes source files. The worker supplies a narrow Cache API view before importing WebLLM. This depends on version-specific behavior. Recheck the adapter when updating the runtime. A hosted implementation still needs consent, immutable asset hosting, verified manifests, Clerk gating and the full privacy suite.
