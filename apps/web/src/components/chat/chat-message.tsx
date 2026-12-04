import type { UIMessage } from "ai"
import { Sparkles } from "lucide-react"

import { Bubble } from "@workspace/ui/components/bubble"
import {
  Message,
  MessageAvatar,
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
          <Bubble align="end" variant="muted">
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
      {surface !== "rail" ? (
        <MessageAvatar className="size-7 bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300">
          <Sparkles className="size-3.5" aria-hidden />
        </MessageAvatar>
      ) : null}
      <MessageContent
        className={cn("gap-2", surface === "rail" && "max-w-[95%]")}
      >
        <MessageHeader
          className={cn(surface === "rail" && "text-[10px] font-medium")}
        >
          Noema
        </MessageHeader>
        <Bubble variant="ghost">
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