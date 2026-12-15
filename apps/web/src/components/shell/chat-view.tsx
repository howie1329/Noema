import { useAuth } from "@clerk/tanstack-react-start"
import type { Id } from "@convex/_generated/dataModel"
import { api } from "@convex/_generated/api"
import { useChat } from "@ai-sdk/react"
import { Sparkles } from "lucide-react"
import { useConvexAuth, useMutation, useQuery } from "convex/react"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"

import { MessageScrollerProvider } from "@workspace/ui/components/message-scroller"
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
import "../chat/full-chat.css"
import { toastConvexError } from "@/lib/toast-convex-error"
import { useCommitDraftChatAfterTurn } from "@/lib/use-commit-draft-chat-after-turn"

type ChatViewProps = {
  initialQuestion?: string
  chatId: string
  className?: string
  ensureChatId: (id: string) => Promise<string>
  onCommitDraftChat?: (draftId: string) => void
}

export function ChatView({
  initialQuestion,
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
  const [input, setInput] = useState(initialQuestion ?? "")
  const hydratedChatId = useRef<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (initialQuestion) formRef.current?.querySelector("textarea")?.focus()
  }, [initialQuestion])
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

  const firstSendTop = useRef<number | undefined>(undefined)
  useLayoutEffect(() => {
    const form = formRef.current
    if (!showThread || !form || firstSendTop.current === undefined) return
    const offset = firstSendTop.current - form.getBoundingClientRect().top
    firstSendTop.current = undefined
    form.style.setProperty("--chat-offset", offset + "px")
    form.classList.add("chat-first-send")
  }, [showThread])

  const sendText = async (text: string, files?: File[]) => {
    const trimmed = text.trim()
    if (!trimmed || busy) return
    if (showEmpty)
      firstSendTop.current = formRef.current?.getBoundingClientRect().top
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
      <div className={cn("full-chat flex h-full min-h-0 flex-col", className)}>
        <div className="flex min-h-0 flex-1 flex-col">
          {messagesLoading && messages.length === 0 ? (
            <ChatThread messages={[]} busy={busy} loading surface="thread" />
          ) : null}

          {showThread && (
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
          )}
          {(showEmpty || showThread) && (
            <div className={showEmpty ? "chat-hero" : "chat-dock"}>
              <div className="chat-column">
                {showEmpty && (
                  <h1>
                    <Sparkles className="size-6 text-ai-accent" aria-hidden />
                    What are you working on?
                  </h1>
                )}
                <ChatComposer
                  formRef={formRef}
                  input={input}
                  busy={busy}
                  surface={showEmpty ? "hero" : "thread"}
                  modelId={modelId}
                  onModelIdChange={onModelIdChange}
                  onInputChange={setInput}
                  onSend={sendText}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </MessageScrollerProvider>
  )
}
