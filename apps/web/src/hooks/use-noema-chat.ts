import { useAuth } from "@clerk/tanstack-react-start"
import { useChat } from "@ai-sdk/react"
import { api } from "@convex/_generated/api"
import type { Doc, Id } from "@convex/_generated/dataModel"
import { lastAssistantMessageIsCompleteWithToolCalls } from "ai"
import { useConvexAuth, useMutation } from "convex/react"
import { useEffect, useMemo, useRef, useState } from "react"

import {
  resolveInitialModelId,
} from "@/components/chat/chat-composer"
import type { ChatModelId } from "@/components/chat/constants"
import { createAgentChatTransport } from "@/lib/chat-send-transport"
import { docsToUiMessages } from "@/lib/chat-messages"
import { toastConvexError } from "@/lib/toast-convex-error"
import { useCommitDraftChatAfterTurn } from "@/lib/use-commit-draft-chat-after-turn"
import { runUiSdkClientTool } from "@/lib/ui-sdk-agent"

export function useNoemaChat(args: {
  chatId: string
  ensureChatId: (id: string) => Promise<string>
  storedMessages: Doc<"messages">[]
  messagesLoading: boolean
  persistedChatId: Id<"chats"> | null
  isDraft: boolean
  chatDoc?: Doc<"chats"> | null
  onCommitDraftChat?: (draftId: string) => void
}) {
  const {
    chatId,
    ensureChatId,
    storedMessages,
    messagesLoading,
    persistedChatId,
    isDraft,
    chatDoc,
    onCommitDraftChat,
  } = args
  const { getToken } = useAuth()
  const { isAuthenticated } = useConvexAuth()
  const updateChat = useMutation(api.chats.update)
  const [input, setInput] = useState("")
  const hydratedChatId = useRef<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const modelIdRef = useRef<ChatModelId>(resolveInitialModelId())
  const [modelId, setModelId] = useState<ChatModelId>(() => modelIdRef.current)
  const toolAbortRef = useRef<AbortController | null>(null)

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

  const {
    messages,
    sendMessage,
    status,
    setMessages,
    error,
    stop,
    addToolOutput,
  } = useChat({
    id: chatId,
    messages: initialMessages,
    transport,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
    onToolCall: ({ toolCall }) => {
      if (!toolAbortRef.current || toolAbortRef.current.signal.aborted) {
        toolAbortRef.current = new AbortController()
      }
      const signal = toolAbortRef.current.signal
      void (async () => {
        try {
          const output = await runUiSdkClientTool(
            {
              toolName: toolCall.toolName,
              input: toolCall.input,
            },
            signal,
          )
          await addToolOutput({
            tool: toolCall.toolName,
            toolCallId: toolCall.toolCallId,
            output,
          })
        } catch (toolError) {
          await addToolOutput({
            tool: toolCall.toolName,
            toolCallId: toolCall.toolCallId,
            state: "output-error",
            errorText:
              toolError instanceof Error
                ? toolError.message
                : "Client tool failed",
          })
        }
      })()
    },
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

  const sendText = async (
    text: string,
    files?: File[],
    mentionIds?: string[],
  ) => {
    const trimmed = text.trim()
    if ((!trimmed && (files?.length ?? 0) === 0) || busy) return
    setInput("")
    const metadata =
      mentionIds && mentionIds.length > 0 ? { mentions: mentionIds } : undefined
    if (files && files.length > 0) {
      const list = new DataTransfer()
      for (const file of files) list.items.add(file)
      await sendMessage({
        text: trimmed || " ",
        files: list.files,
        ...(metadata ? { metadata } : {}),
      })
    } else if (trimmed) {
      await sendMessage({
        text: trimmed,
        ...(metadata ? { metadata } : {}),
      })
    }
  }

  const stopChat = () => {
    toolAbortRef.current?.abort()
    toolAbortRef.current = null
    return stop()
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

  return {
    input,
    setInput,
    formRef,
    modelId,
    onModelIdChange,
    messages,
    busy,
    streamingAssistantId,
    sendText,
    stop: stopChat,
  }
}
