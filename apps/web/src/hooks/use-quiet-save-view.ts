import { useEffect, useRef, useState } from "react"

import {
  initialQuietSaveState,
  reduceQuietSave,
  type NoteSaveStatus,
  type QuietSaveView,
} from "@/lib/quiet-save-status"

const REVEAL_SAVING_MS = 1_000
const SAVED_WHISPER_MS = 1_000

export function useQuietSaveView(
  status: NoteSaveStatus | null,
): QuietSaveView {
  const [state, setState] = useState(initialQuietSaveState)
  const statusRef = useRef(status)
  statusRef.current = status

  useEffect(() => {
    setState((current) =>
      reduceQuietSave(current, { type: "status", status }),
    )
    if (status === "saving") {
      const timer = window.setTimeout(() => {
        setState((current) =>
          reduceQuietSave(current, {
            type: "reveal",
            status: statusRef.current,
          }),
        )
      }, REVEAL_SAVING_MS)
      return () => window.clearTimeout(timer)
    }
    if (status === "saved") {
      const timer = window.setTimeout(() => {
        setState((current) =>
          reduceQuietSave(current, { type: "dismiss-saved" }),
        )
      }, SAVED_WHISPER_MS)
      return () => window.clearTimeout(timer)
    }
  }, [status])

  return state.view
}
