import { stripMentionUrls } from "./mentions"

export const MODEL = "openai/text-embedding-3-small"
export const VERSION = 2
export const DIMENSIONS = 1536
export const SECTION_TOKENS = 8000
export const QUIET_MS = 30_000

export function embeddingInput(note: { title: string; body: string }) {
  return [stripMentionUrls(note.title).trim(), stripMentionUrls(note.body).trim()]
    .filter(Boolean)
    .join("\n\n")
}
