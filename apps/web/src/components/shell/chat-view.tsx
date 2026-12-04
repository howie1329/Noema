import { useAuth } from "@clerk/tanstack-react-start"
import type { Id } from "@convex/_generated/dataModel"
import { api } from "@convex/_generated/api"
import { useChat } from "@ai-sdk/react"
import { Sparkles } from "lucide-react"
import { useConvexAuth, useMutation, useQuery } from "convex/react"
import { useEffect, useMemo, useRef, useState } from "react"

import {
  MessageScrollerProvider,
} from "@workspace/ui/components/message-scroller"
import { cn } from "@workspace/ui/lib/utils"

import {
  ChatComposer,
  resolveInitialModelId,
} from "@/components/chat/chat-composer"
import { ChatThread } from "@/components/chat/chat-thread"
import type { ChatModelId } from "@/components/chat/constants"
import { useChatMessages } from "@/hooks/use-workspace-chats"
import { createAgentChatTransport } from "@/lib/chat-send-transport"
import { docsToUiMessages } from "@/lib/chat-messages"
import { isDraftChatId } from "@/lib/draft-chat"
import { CONTENT_COLUMN_CLASS } from "@/lib/content-layout"
import { toastConvexError } from "@/lib/toast-convex-error"
import { useCommitDraftChatAfterTurn } from "@/lib/use-commit-draft-chat-after-turn"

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
  const { getToken } = useAuth()
  const { isAuthenticated } = useConvexAuth()
  const isDraft = isDraftChatId(chatId)
  const persistedChatId = isDraft ? null : (chatId as Id<"chats">)
  const { messages: storedMessages, isLoading: storedLoading } =
    useChatMessages(persistedChatId)
  const chatDoc = useQuery(
    api.chats.get,
    persistedChatId ? { chatId: persistedChatId } : "skip",
  )
  const updateChat = useMutation(api.chats.update)
  const messagesLoading = isDraft ? false : storedLoading
  const [input, setInput] = useState("")
  const hydratedChatId = useRef<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const modelIdRef = useRef<ChatModelId>(resolveInitialModelId())
  const [modelId, setModelId] = useState<ChatModelId>(() => modelIdRef.current)

  useEffect(() => {
    const next = resolveInitialModelId(chatDoc?.modelId)
    modelIdRef.current = next
    setModelId(next)
  }, [chatDoc?.modelId, chatId])

  const initialMessages = useMemo(
    () => docsToUiMessages(storedMessages),
    [storedMessages],
  )

  const transport = useMemo(
    () =>
      createAgentChatTransport({
        getToken: () => getToken({ template: "convex" }),
        ensureChatId,
        getModelId: () => modelIdRef.current,
      }),
    [ensureChatId, getToken],
  )

  const { messages, sendMessage, status, setMessages, error, stop } = useChat({
    id: chatId,
    messages: initialMessages,
    transport,
  })

  useEffect(() => {
    if (isDraft) return
    if (messagesLoading) return
    if (hydratedChatId.current === chatId) return
    hydratedChatId.current = chatId
    setMessages(initialMessages)
  }, [chatId, initialMessages, isDraft, messagesLoading, setMessages])

  useEffect(() => {
    if (error) {
      toastConvexError("Chat failed", error)
    }
  }, [error])

  useCommitDraftChatAfterTurn({ chatId, status, onCommitDraftChat })

  const busy = status === "submitted" || status === "streaming"
  const lastMessage = messages.at(-1)
  const streamingAssistantId =
    busy && lastMessage?.role === "assistant" ? lastMessage.id : null
  const showEmpty = !messagesLoading && messages.length === 0
  const showThread = !messagesLoading && messages.length > 0

  const sendText = async (text: string, files?: File[]) => {
    const trimmed = text.trim()
    if (!trimmed || busy) return
    setInput("")
    if (files && files.length > 0) {
      const list = new DataTransfer()
      for (const file of files) list.items.add(file)
      await sendMessage({ text: trimmed, files: list.files })
    } else {
      await sendMessage({ text: trimmed })
    }
  }

  const onModelIdChange = (next: ChatModelId) => {
    modelIdRef.current = next
    setModelId(next)
    if (isDraft || !persistedChatId || !isAuthenticated) return
    if (chatDoc?.modelId === next) return
    void (async () => {
      try {
        await updateChat({ chatId: persistedChatId, modelId: next })
      } catch (persistError) {
        toastConvexError("Couldn't save model", persistError)
      }
    })()
  }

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
                onExplain={(text) => {
                  if (busy) return
                  void sendMessage({ text })
                }}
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