import { MentionWorkspace, isSourceTool, mentionMetadata } from "../chat/chat-mentions"
import { Button } from "@workspace/ui/components/button"
import { questionWithPassage } from "@/lib/note-passage"
import type { SourceNote } from "../chat/save-response"
import { useAuth } from "@clerk/tanstack-react-start"
import type { Id } from "@convex/_generated/dataModel"
import { api } from "@convex/_generated/api"
import { useChat } from "@ai-sdk/react"
import { Sparkles, FileText, X } from "lucide-react"
import { useConvexAuth, useMutation, useQuery } from "convex/react"
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"

import { MessageScrollerProvider } from "@workspace/ui/components/message-scroller"
import { cn } from "@workspace/ui/lib/utils"

import {
  ChatComposer,
  type ComposerDraft,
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

export type ExpandedNote = {
  source: SourceNote
  draft: ComposerDraft
  passage: { text: string } | null
  remove: (sent: { text: string }) => void
}
type ChatViewProps = {
  expandedNote?: ExpandedNote
  initialQuestion?: string
  chatId: string
  className?: string
  ensureChatId: (id: string) => Promise<string>
  onCommitDraftChat?: (draftId: string) => void
}

export function ChatView({
  expandedNote,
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
  const { messages: storedMessages, focus, isLoading: storedLoading } =
    useChatMessages(persistedChatId)
  const chatDoc = useQuery(
    api.chats.get,
    persistedChatId ? { chatId: persistedChatId } : "skip",
  )
  const updateChat = useMutation(api.chats.update)
  const messagesLoading = isDraft ? false : storedLoading
  const workspace = useContext(MentionWorkspace)
  const draft = expandedNote?.draft ?? workspace?.draft(chatId, initialQuestion ?? "")
  const [input, setInput] = useState(
    draft?.text ?? initialQuestion ?? "",
  )
  const passage = expandedNote?.passage
  const source = expandedNote?.source
  const submitted = useRef<{
    text: string
    passage?: { text: string } | null
  } | null>(null)
  const hydratedRevision = useRef<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (initialQuestion || passage)
      formRef.current?.querySelector<HTMLElement>(".chat-entry")?.focus()
  }, [initialQuestion, passage])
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
    onFinish: ({ isError, isAbort, isDisconnect }) => {
      const sent = submitted.current
      submitted.current = null
      if (!sent) return
      if (isError || isAbort || isDisconnect) {
        setInput((value) => value || sent.text)
        return
      }
      if (sent.passage) expandedNote?.remove(sent.passage)
    },
  })

  useEffect(() => {
    if (isDraft) return
    if (messagesLoading) return
    // Another workspace can finish a turn while this view is idle.
    if (status === "streaming" || status === "submitted") return
    const last = storedMessages.at(-1)
    const revision = [chatId, last?._id, last?.status, last?.updatedAt].join(":")
    if (hydratedRevision.current === revision) return
    if (
      hydratedRevision.current?.startsWith(chatId + ":") &&
      last?.status === "streaming"
    ) return
    hydratedRevision.current = revision
    setMessages(initialMessages)
  }, [
    chatId, initialMessages, isDraft, messagesLoading,
    setMessages, status, storedMessages,
  ])

  useEffect(() => {
    if (error) {
      toastConvexError("Chat failed", error)
    }
  }, [error])

  useCommitDraftChatAfterTurn({
    chatId,
    status,
    onCommitDraftChat,
    defer: !!passage,
  })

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
    submitted.current = { text, passage }
    const content = passage
      ? questionWithPassage(passage.text, trimmed)
      : trimmed
    setInput("")
    if (files && files.length > 0) {
      const list = new DataTransfer()
      for (const file of files) list.items.add(file)
      await sendMessage({ metadata: mentionMetadata(trimmed), text: content, files: list.files })
    } else {
      await sendMessage({ metadata: mentionMetadata(trimmed), text: content })
    }
  }

  const previous = messages.at(-2)
  const retryText =
    !busy &&
    !input &&
    !passage &&
    lastMessage?.role === "assistant" &&
    lastMessage.parts.every((part) =>
      ["text", "reasoning", "step-start"].includes(part.type) || part.type === "tool-search_workspace" || isSourceTool(part),
    ) &&
    previous?.role === "user" &&
    previous.parts.length === 1 &&
    previous.parts[0].type === "text"
      ? previous.parts[0].text
      : null
  function editQuestion(text: string) {
    if (
      input.trim() &&
      !window.confirm("Replace the current draft with this question?")
    )
      return
    setInput(text)
    const field = formRef.current?.querySelector<HTMLElement>(".chat-entry")
    field?.focus()
    requestAnimationFrame(() => {
      if (field) window.getSelection()?.selectAllChildren(field)
    })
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
              source={source}
              onEdit={editQuestion}
              onRetry={retryText ? () => void sendText(retryText) : undefined}
              focus={focus}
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
                    <Sparkles className="size-5 text-ai-accent" aria-hidden />
                    What are you working on?
                  </h1>
                )}
                <ChatComposer
                  chatId={chatId}
                  draft={draft}
                  noteScoped={!!source}
                  hasPassage={!!passage}
                  context={
                    source && (
                      <div className="w-full px-3.5 pt-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                          <FileText className="size-3.5 shrink-0" />
                          <span className="truncate">{source.title}</span>
                        </span>
                        {passage && (
                          <div className="mt-2 flex items-start gap-2 border-l-2 border-ai-accent pl-2">
                            <div className="min-w-0 flex-1">
                              <span className="font-medium text-foreground">
                                Selected text
                              </span>
                              <p className="line-clamp-2 whitespace-pre-wrap break-words">
                                {passage.text}
                              </p>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              aria-label="Remove selected text"
                              disabled={busy}
                              onClick={() => expandedNote.remove(passage)}
                            >
                              <X />
                            </Button>
                          </div>
                        )}
                      </div>
                    )
                  }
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
