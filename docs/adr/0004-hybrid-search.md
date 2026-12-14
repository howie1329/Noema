# 0004 — Progressive hybrid workspace search

Keyword results can arrive locally from Convex before an external embedding request finishes. Keep the existing 150 ms keyword delay and start semantic search independently after 400 ms. An unavailable provider leaves keyword results usable. User navigation pins the selected item through reranking.

Text and vector scores have different scales. Fuse their one-based ranks with equal weights and a reciprocal rank constant of 60, preserving exact title priority. Apply a cosine cutoff before fusion to avoid elevating weak matches.

Run `node --env-file=apps/server/.env.local scripts/evaluate-search.mjs` with an OpenRouter key to recalibrate after a model change. The development run with text-embedding-3-small selected 0.35 across 30 synthetic notes. Of 17 returned top-five matches, 15 were relevant. All 15 answerable queries found their labeled note and all five unrelated queries returned no matches. These are calibration results on a small synthetic set.

Cache up to 50 successful semantic result lists in memory for five minutes per signed-in workspace. An owner-specific revision changes with content, placement, folder names and completed embeddings so edits on another device invalidate the cache. Keyword results always come from the existing search query. Never store query text or vectors in the database. The per-user token bucket holds only refill time and token count.
