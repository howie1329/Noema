import type { Metrics, Turn } from "./models.ts"

export type Conversation = {
  turns: Turn[]
  draft: string
  pending: string | null
  metrics?: Metrics
  warning?: string
}
export const empty: Conversation = { turns: [], draft: "", pending: null }
type Action =
  | { type: "draft" | "delta"; text: string }
  | { type: "start" | "reset" | "overflow" | "stop" }
  | { type: "complete"; metrics: Metrics }

export function reduce(state: Conversation, event: Action): Conversation {
  switch (event.type) {
    case "reset":
      return empty
    case "draft":
      return { ...state, draft: event.text, warning: undefined }
    case "start":
      if (state.pending !== null || !state.draft.trim()) return state
      return {
        ...state,
        turns: [...state.turns, { role: "user", content: state.draft.trim() }],
        pending: "",
        draft: "",
        warning: undefined,
      }
    case "delta":
      return state.pending === null
        ? state
        : { ...state, pending: state.pending + event.text }
    case "complete":
      return state.pending === null
        ? state
        : {
            ...state,
            pending: null,
            metrics: event.metrics,
            turns: [
              ...state.turns,
              { role: "assistant", content: state.pending },
            ],
          }
    case "overflow":
    case "stop":
      return state.pending === null
        ? state
        : {
            ...state,
            pending: null,
            turns: state.turns.slice(0, -1),
            draft: state.turns.at(-1)?.content ?? "",
            warning:
              event.type === "overflow"
                ? "Context full. Shorten the message or start a new chat."
                : "Stopped. Your prompt is back in the composer.",
          }
  }
}
