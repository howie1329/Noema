import type { UIMessage } from "ai"
import { Sparkles } from "lucide-react"

import { Bubble } from "@workspace/ui/components/bubble"
import {
  Message,
  MessageContent,
  MessageHeader,
} from "@workspace/ui/components/message"
import { cn } from "@workspace/ui/lib/utils"

import { AssistantMessageActions } from "@/components/chat/assistant-message-actions"
import { MessagePartsRenderer } from "@/components/chat/message-parts"

export type ChatSurface = "hero" | "thread" | "rail"

export function ChatMessage({
  message,
  surface = "thread",
  showStop,
  onStop,
  chatBusy = false,
  onExplain,
}: {
  message: UIMessage
  surface?: ChatSurface
  showStop?: boolean
  onStop?: () => void
  chatBusy?: boolean
  onExplain?: (text: string) => void
}) {
  if (message.role === "user") {
    return (
      <Message align="end">
        <MessageContent className={cn(surface === "rail" && "max-w-[95%]")}>
          <Bubble
            align="end"
            variant="muted"
            className={
              surface === "thread" ? "chat-question max-w-[85%]" : undefined
            }
          >
            <MessagePartsRenderer
              parts={message.parts}
              role="user"
              surface={surface}
            />
          </Bubble>
        </MessageContent>
      </Message>
    )
  }

  return (
    <Message>
      <MessageContent
        className={cn("gap-2", surface === "rail" && "max-w-[95%]")}
      >
        <MessageHeader
          className={
            surface === "rail"
              ? "text-xs font-medium"
              : "gap-2 px-0 text-[13px] font-medium text-foreground"
          }
        >
          {surface !== "rail" && (
            <Sparkles
              aria-hidden
              className={cn(
                "size-4 text-ai-accent",
                showStop && "motion-safe:animate-pulse",
              )}
            />
          )}
          Noema
        </MessageHeader>
        <Bubble
          variant="ghost"
          className={surface === "thread" ? "w-full" : undefined}
        >
          <MessagePartsRenderer
            parts={message.parts}
            role="assistant"
            surface={surface}
            chatBusy={chatBusy}
            onExplain={onExplain}
          />
        </Bubble>
        <AssistantMessageActions
          message={message}
          showStop={showStop}
          onStop={onStop}
          compact={surface === "rail"}
        />
      </MessageContent>
    </Message>
  )
}
