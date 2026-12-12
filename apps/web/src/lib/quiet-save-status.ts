export type NoteSaveStatus = "saving" | "saved" | "error"

export type QuietSaveView = "hidden" | "saving" | "saved" | "error"

export type QuietSaveState = {
  view: QuietSaveView
  /** True after a slow save has been shown, so finishing it can whisper "Saved". */
  announced: boolean
}

export const initialQuietSaveState: QuietSaveState = {
  view: "hidden",
  announced: false,
}

export type QuietSaveEvent =
  | { type: "status"; status: NoteSaveStatus | null }
  | { type: "reveal"; status: NoteSaveStatus | null }
  | { type: "dismiss-saved" }

export function reduceQuietSave(
  state: QuietSaveState,
  event: QuietSaveEvent,
): QuietSaveState {
  if (event.type === "reveal") {
    if (event.status !== "saving") return state
    return { view: "saving", announced: true }
  }

  if (event.type === "dismiss-saved") {
    if (state.view !== "saved") return state
    return initialQuietSaveState
  }

  const { status } = event
  if (status === "error") {
    return { view: "error", announced: false }
  }
  if (status === "saving") {
    if (state.view === "saving") return state
    return initialQuietSaveState
  }
  if (status === "saved") {
    if (state.announced || state.view === "saving") {
      return { view: "saved", announced: false }
    }
    return initialQuietSaveState
  }
  return initialQuietSaveState
}
