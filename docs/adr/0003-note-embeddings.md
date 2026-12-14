# 0003 — Keep one content-derived embedding per note in Convex

## Decision

Related notes and filing need a representation of the whole note. Use the trimmed document title and Markdown body separated by a blank line. Exclude folder placement and metadata so moving a note cannot bias future filing.

Convex owns scheduling and calls OpenRouter through `@openrouter/ai-sdk-provider`. A browser session or an extra Hono service credential would make background processing depend on unrelated authentication. The note write transaction replaces the pending or ready record on text changes. Its new ID invalidates late results. Deleting or clearing the note removes the record. Future vector searches must filter by the authenticated user ID.

Use OpenAI text-embedding-3-small at 1,536 dimensions. Split long inputs at Unicode-safe boundaries up to 8,000 tokens, weight each vector by section length and normalize the sum. This covers the entire note but can dilute short topics. Passage retrieval would need its own index.

## Operations

Set `OPENROUTER_API_KEY` in the Convex deployment with access to the model. Automatic processing covers all accounts and sends title and body to the provider. Review privacy controls before launch.

For the initial development migration run `pnpm exec convex dev --once --run generateEmbedding:migrate`. The action validates access with synthetic input before starting a paginated scan. Its return value counts jobs scheduled on the first page. Rerun `generateEmbedding:migrate` after a provider interruption or version change. Ready current records and active work are skipped. To repair only failed or abandoned work, run `embeddings:backfill` with `{"recoverOnly":true}` in the dashboard. Inspect status and sanitized action logs for failures.

Change the model identifier when switching models. Increment the pipeline version when input preparation or aggregation changes. Rebuild embeddings before enabling retrieval with a different model. A dimension change requires a coordinated vector-index migration.
