import type { UIMessage } from "ai"

import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerViewport,
} from "@workspace/ui/components/message-scroller"
import { cn } from "@workspace/ui/lib/utils"

import {
  ChatMessage,
  type ChatSurface,
} from "@/components/chat/chat-message"
import { CONTENT_COLUMN_CLASS } from "@/lib/content-layout"

export type ChatThreadProps = {
  messages: UIMessage[]
  busy: boolean
  loading?: boolean
  surface?: ChatSurface
  emptyHint?: string
  contentClassName?: string
  className?: string
  streamingAssistantId?: string | null
  onStop?: () => void
  onExplain?: (text: string) => void
}

export function ChatThread({
  messages,
  busy,
  loading,
  surface = "thread",
  emptyHint,
  contentClassName,
  className,
  streamingAssistantId,
  onStop,
  onExplain,
}: ChatThreadProps) {
  if (loading && messages.length === 0) {
    return (
      <div
        className={cn(
          "flex flex-1 items-center justify-center px-5",
          surface === "rail" && "px-2.5 py-3",
          className,
        )}
      >
        <p className="text-xs text-muted-foreground">Loading…</p>
      </div>
    )
  }

  if (messages.length === 0) {
    if (!emptyHint) return null
    return (
      <p
        className={cn(
          "px-5 text-xs text-muted-foreground",
          surface === "rail" && "px-2.5 py-3",
          className,
        )}
      >
        {emptyHint}
      </p>
    )
  }

  const paddingClass =
    surface === "rail"
      ? "gap-3 px-2.5 py-3"
      : cn("gap-5 pb-5 pt-7", CONTENT_COLUMN_CLASS)

  return (
    <div className={cn("min-h-0 flex-1", className)}>
      <MessageScroller>
        <MessageScrollerViewport>
          <MessageScrollerContent
            aria-busy={busy}
            className={cn(paddingClass, contentClassName)}
          >
            {messages.map((message) => (
              <MessageScrollerItem
                key={message.id}
                messageId={message.id}
                scrollAnchor={message.role === "user"}
              >
                <ChatMessage
                  message={message}
                  surface={surface}
                  showStop={
                    message.role === "assistant" &&
                    message.id === streamingAssistantId
                  }
                  onStop={onStop}
                  chatBusy={busy}
                  onExplain={onExplain}
                />
              </MessageScrollerItem>
            ))}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton />
      </MessageScroller>
    </div>
  )
}