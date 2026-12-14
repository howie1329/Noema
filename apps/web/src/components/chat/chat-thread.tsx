import type { UIMessage } from "ai"

import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerViewport,
} from "@workspace/ui/components/message-scroller"
import { cn } from "@workspace/ui/lib/utils"

import { ChatMessage, type ChatSurface } from "@/components/chat/chat-message"
import { Sparkles } from "lucide-react"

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
  onRetry?: () => void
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
  onRetry,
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
    surface === "rail" ? "gap-4 px-4 py-3" : "chat-column gap-7 pt-10 pb-7"

  return (
    <div className={cn("min-h-0 flex-1", className)}>
      <MessageScroller>
        <MessageScrollerViewport>
          <MessageScrollerContent
            aria-busy={busy}
            className={cn(paddingClass, contentClassName)}
          >
            {messages.map((message, index) => (
              <MessageScrollerItem
                key={message.id}
                className={cn(
                  surface === "thread" &&
                    message.role === "user" && [
                      index > 0 && "pt-2",
                      busy &&
                        index === messages.length - 1 &&
                        "chat-new-message",
                    ],
                )}
                messageId={message.id}
                scrollAnchor={message.role === "user"}
              >
                <ChatMessage
                  onRetry={index === messages.length - 1 ? onRetry : undefined}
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
            {busy && messages.at(-1)?.role === "user" && (
              <div
                role="status"
                className="flex items-center gap-2 text-[13px] font-medium"
              >
                <Sparkles
                  className="size-4 text-ai-accent motion-safe:animate-pulse"
                  aria-hidden
                />
                Noema
                <span className="sr-only"> is responding</span>
                <button
                  type="button"
                  onClick={onStop}
                  className="text-xs text-muted-foreground"
                >
                  Stop
                </button>
              </div>
            )}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton />
      </MessageScroller>
    </div>
  )
}
