import type { Id } from "@convex/_generated/dataModel"
import { api } from "@convex/_generated/api"
import { Sparkles } from "lucide-react"
import { useQuery } from "convex/react"

import {
  MessageScrollerProvider,
} from "@workspace/ui/components/message-scroller"
import { cn } from "@workspace/ui/lib/utils"

import { ChatComposer } from "@/components/chat/chat-composer"
import { ChatThread } from "@/components/chat/chat-thread"
import { useChatMessages } from "@/hooks/use-workspace-chats"
import { useNoemaChat } from "@/hooks/use-noema-chat"
import { isDraftChatId } from "@/lib/draft-chat"
import { CONTENT_COLUMN_CLASS } from "@/lib/content-layout"

type ChatViewProps = {
  chatId: string
  className?: string
  ensureChatId: (id: string) => Promise<string>
  onCommitDraftChat?: (draftId: string) => void
}

export function ChatView({
  chatId,
  className,
  ensureChatId,
  onCommitDraftChat,
}: ChatViewProps) {
  const isDraft = isDraftChatId(chatId)
  const persistedChatId = isDraft ? null : (chatId as Id<"chats">)
  const { messages: storedMessages, isLoading: storedLoading } =
    useChatMessages(persistedChatId)
  const chatDoc = useQuery(
    api.chats.get,
    persistedChatId ? { chatId: persistedChatId } : "skip",
  )
  const messagesLoading = isDraft ? false : storedLoading
  const {
    input,
    setInput,
    formRef,
    modelId,
    onModelIdChange,
    messages,
    busy,
    streamingAssistantId,
    sendText,
    stop,
  } = useNoemaChat({
    chatId,
    ensureChatId,
    storedMessages,
    messagesLoading,
    persistedChatId,
    isDraft,
    chatDoc,
    onCommitDraftChat,
  })

  const showEmpty = !messagesLoading && messages.length === 0
  const showThread = !messagesLoading && messages.length > 0

  return (
    <MessageScrollerProvider autoScroll>
      <div className={cn("flex h-full min-h-0 flex-col", className)}>
        <div className="flex min-h-0 flex-1 flex-col">
          {messagesLoading && messages.length === 0 ? (
            <ChatThread messages={[]} busy={busy} loading surface="thread" />
          ) : null}

          {showEmpty ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-5 pb-[10vh]">
              <div className={cn("flex w-full flex-col gap-6", CONTENT_COLUMN_CLASS)}>
                <div className="flex flex-col items-center gap-3 text-center">
                  <span
                    className="flex size-8 items-center justify-center rounded-full bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300"
                    aria-hidden
                  >
                    <Sparkles className="size-3.5" />
                  </span>
                  <h1 className="prose-noema-heading text-[1.875rem] leading-[1.2] text-balance text-foreground">
                    What are you working on?
                  </h1>
                  <p className="max-w-sm text-sm leading-relaxed text-pretty text-muted-foreground">
                    Ask Noema anything. Answers can use your notes once context
                    is wired.
                  </p>
                </div>

                <ChatComposer
                  formRef={formRef}
                  input={input}
                  busy={busy}
                  surface="hero"
                  modelId={modelId}
                  onModelIdChange={onModelIdChange}
                  onInputChange={setInput}
                  onSend={sendText}
                />
              </div>
            </div>
          ) : null}

          {showThread ? (
            <>
              <ChatThread
                messages={messages}
                busy={busy}
                surface="thread"
                streamingAssistantId={streamingAssistantId}
                onStop={stop}
              />
              <div className="shrink-0 border-t border-border/40 px-5 pt-3 pb-4">
                <ChatComposer
                  formRef={formRef}
                  className={CONTENT_COLUMN_CLASS}
                  input={input}
                  busy={busy}
                  surface="thread"
                  modelId={modelId}
                  onModelIdChange={onModelIdChange}
                  onInputChange={setInput}
                  onSend={sendText}
                />
              </div>
            </>
          ) : null}
        </div>
      </div>
    </MessageScrollerProvider>
  )
}
