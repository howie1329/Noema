import { useEffect, useRef } from "react"

import { isDraftChatId } from "@/lib/draft-chat"

/** Swap shell tab/focus from draft id → Convex id after the first stream completes. */
export function useCommitDraftChatAfterTurn(args: {
  defer?: boolean
  chatId: string
  status: string
  onCommitDraftChat?: (draftId: string) => void
}) {
  const { chatId, status, onCommitDraftChat, defer } = args
  const wasBusy = useRef(false)
  const committed = useRef(false)

  useEffect(() => {
    if (!isDraftChatId(chatId)) {
      wasBusy.current = false
      committed.current = false
      return
    }
    const busy = status === "submitted" || status === "streaming"
    if (busy) {
      wasBusy.current = true
      return
    }
    if (defer || status === "error" || !wasBusy.current || committed.current)
      return
    committed.current = true
    onCommitDraftChat?.(chatId)
  }, [chatId, onCommitDraftChat, status, defer])
}
