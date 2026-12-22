import { Sources } from "./chat-mentions"
import type { UIMessage } from "ai"
import type { SourceNote } from "./save-response"

import { Bubble } from "@workspace/ui/components/bubble"
import { Message, MessageContent } from "@workspace/ui/components/message"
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
  source,
  latest,
  onEdit,
  onRetry,
  onExplain,
}: {
  message: UIMessage
  surface?: ChatSurface
  showStop?: boolean
  onStop?: () => void
  chatBusy?: boolean
  source?: SourceNote
  latest?: boolean
  onEdit?: (text: string) => void
  onRetry?: () => void
  onExplain?: (text: string) => void
}) {
  if (message.role === "user") {
    return (
      <Message
        data-message=""
        align="end"
        className={surface === "thread" ? "chat-user" : undefined}
      >
        <MessageContent className={cn(surface === "rail" && "max-w-[85%]")}>
          <Bubble
            align="end"
            variant={surface === "rail" ? "ghost" : "muted"}
            className={
              surface === "thread"
                ? "chat-question max-w-[70%]"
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
          {surface === "thread" && (
            <AssistantMessageActions
              message={message}
              onEdit={
                !chatBusy && message.parts.every((p) => p.type === "text")
                  ? onEdit
                  : undefined
              }
            />
          )}
        </MessageContent>
      </Message>
    )
  }

  return (
    <Message data-message="">
      <MessageContent
        className={cn(
          "gap-2",
          surface === "rail" && "group/answer w-full max-w-full",
        )}
      >
        <Bubble variant="ghost" className="w-full">
          <MessagePartsRenderer
            parts={message.parts}
            role="assistant"
            surface={surface}
            chatBusy={chatBusy}
            onExplain={onExplain}
          />
        </Bubble>
        <Sources message={message} />
        <AssistantMessageActions
          source={source}
          latest={latest}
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
