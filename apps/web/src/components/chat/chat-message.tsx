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
  onRetry,
  onExplain,
}: {
  message: UIMessage
  surface?: ChatSurface
  showStop?: boolean
  onStop?: () => void
  chatBusy?: boolean
  onRetry?: () => void
  onExplain?: (text: string) => void
}) {
  if (message.role === "user") {
    return (
      <Message align="end">
        <MessageContent className={cn(surface === "rail" && "max-w-[85%]")}>
          <Bubble
            align="end"
            variant={surface === "rail" ? "ghost" : "muted"}
            className={
              surface === "thread"
                ? "chat-question max-w-[85%]"
                : surface === "rail"
                  ? "max-w-full rounded-xl border! border-border bg-foreground/[0.06] px-3 py-2 [&_[data-slot=bubble-content]]:text-[13px] [&_[data-slot=bubble-content]]:leading-[21px]"
                  : undefined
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
        className={cn(
          "gap-2",
          surface === "rail" && "group/answer w-full max-w-full",
        )}
      >
        {surface !== "rail" && (
          <MessageHeader className="gap-2 px-0 text-[13px] font-medium text-foreground">
            <Sparkles
              aria-hidden
              className={cn(
                "size-4 text-ai-accent",
                showStop && "motion-safe:animate-pulse",
              )}
            />
            Noema
          </MessageHeader>
        )}
        <Bubble variant="ghost" className="w-full">
          <MessagePartsRenderer
            parts={message.parts}
            role="assistant"
            surface={surface}
            chatBusy={chatBusy}
            onExplain={onExplain}
          />
        </Bubble>
        <AssistantMessageActions
          onRetry={onRetry}
          message={message}
          showStop={showStop}
          onStop={onStop}
          compact={surface === "rail"}
        />
      </MessageContent>
    </Message>
  )
}
