import { isSourceTool, mentionMetadata } from "../chat/chat-mentions"
import { questionWithPassage } from "@/lib/note-passage"
import { useAuth } from "@clerk/tanstack-react-start"
import type { Doc, Id } from "@convex/_generated/dataModel"
import { api } from "@convex/_generated/api"
import { useChat } from "@ai-sdk/react"
import { useConvexAuth, useMutation, useQuery } from "convex/react"
import { History, Maximize2, Plus, Sparkles, X } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"

import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  ShellDropdownMenuContent,
  ShellDropdownMenuItem,
} from "./shell-dropdown-menu"
import { MessageScrollerProvider } from "@workspace/ui/components/message-scroller"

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
import { toastConvexError } from "@/lib/toast-convex-error"
import { useCommitDraftChatAfterTurn } from "@/lib/use-commit-draft-chat-after-turn"

type Passage = { text: string }
type ChatPanelProps = {
  draft: ComposerDraft
  chats: Doc<"chats">[]
  focusedNoteTitle?: string
  effectivePanelChatId: string | null
  panelChat?: Doc<"chats">
  onSelectChatInPanel: (chatId: Id<"chats"> | string) => void
  onCreateNoteChat: () => void
  onExpand?: () => void
  ensureChatId: (id: string) => Promise<string>
  onCommitDraftChat: (draftId: string) => void
  passage: Passage | null
  onRemovePassage: (passage: Passage) => void
  pendingExplain?: { id: number; text: string } | null
  onExplainConsumed?: () => void
}

export function ChatPanel({
  draft,
  chats,
  focusedNoteTitle,
  effectivePanelChatId,
  panelChat,
  onSelectChatInPanel,
  onCreateNoteChat,
  onExpand,
  ensureChatId,
  onCommitDraftChat,
  passage,
  onRemovePassage,
  pendingExplain = null,
  onExplainConsumed,
}: ChatPanelProps) {
  if (!effectivePanelChatId)
    return (
      <p role="status" className="p-4 text-muted-foreground">
        Loading conversation…
      </p>
    )
  return (
    <>
      <header className="flex h-11 shrink-0 items-center gap-1 px-4">
        <span
          className="min-w-0 flex-1 truncate text-[13px] text-muted-foreground"
          title={focusedNoteTitle}
        >
          {focusedNoteTitle || "Untitled"}
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Previous conversations"
                title="Previous conversations"
              />
            }
          >
            <History />
          </DropdownMenuTrigger>
          <ShellDropdownMenuContent
            align="end"
            className="max-h-72 w-60 overflow-y-auto"
          >
            {chats.length === 0 ? (
              <ShellDropdownMenuItem disabled>
                No previous conversations
              </ShellDropdownMenuItem>
            ) : (
              chats.map((chat) => (
                <ShellDropdownMenuItem
                  key={chat._id}
                  className={
                    chat._id === effectivePanelChatId ? "bg-muted" : undefined
                  }
                  onClick={() => onSelectChatInPanel(chat._id)}
                >
                  <span className="truncate">
                    {chat.title || "Untitled chat"}
                  </span>
                </ShellDropdownMenuItem>
              ))
            )}
          </ShellDropdownMenuContent>
        </DropdownMenu>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="New conversation"
          title="New conversation"
          onClick={onCreateNoteChat}
        >
          <Plus />
        </Button>
        {(panelChat || isDraftChatId(effectivePanelChatId)) && onExpand && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Expand chat"
            title="Expand chat"
            onClick={onExpand}
          >
            <Maximize2 />
          </Button>
        )}
      </header>
      <LiveChatPanel
        draft={draft}
        key={effectivePanelChatId}
        chatId={effectivePanelChatId}
        ensureChatId={ensureChatId}
        onCommitDraftChat={onCommitDraftChat}
        passage={passage}
        onRemovePassage={onRemovePassage}
        pendingExplain={pendingExplain}
        onExplainConsumed={onExplainConsumed}
      />
    </>
  )
}

function LiveChatPanel({
  draft,
  chatId,
  ensureChatId,
  onCommitDraftChat,
  passage,
  onRemovePassage,
  pendingExplain = null,
  onExplainConsumed,
}: {
  draft: ComposerDraft
  chatId: string
  ensureChatId: (id: string) => Promise<string>
  onCommitDraftChat?: (draftId: string) => void
  passage: Passage | null
  onRemovePassage: (passage: Passage) => void
  pendingExplain?: { id: number; text: string } | null
  onExplainConsumed?: () => void
}) {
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
  const [input, setInput] = useState(draft.text)
  const hydratedRevision = useRef<string | null>(null)
  const [hydrated, setHydrated] = useState(isDraft)
  const explainSentId = useRef<number | null>(null)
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

  const submitted = useRef<{
    passage: Passage | null
    question: string
  } | null>(null)
  const { messages, sendMessage, status, setMessages, error, stop } = useChat({
    id: chatId,
    messages: initialMessages,
    transport,
    onFinish: ({ isError, isAbort, isDisconnect }) => {
      const sent = submitted.current
      submitted.current = null
      if (!sent) return
      if (isError || isAbort || isDisconnect) {
        setInput((current) => current || sent.question)
        return
      }
      setInput((current) => (current === sent.question ? "" : current))
      if (sent.passage) onRemovePassage(sent.passage)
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
    setHydrated(true)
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
  useEffect(() => {
    if (passage) formRef.current?.querySelector<HTMLElement>(".chat-entry")?.focus()
  }, [passage])

  const busy = status === "submitted" || status === "streaming"
  const lastMessage = messages.at(-1)
  const previous = messages.at(-2)
  const retryQuestion =
    !busy &&
    !input &&
    !passage &&
    lastMessage?.role === "assistant" &&
    lastMessage.parts.every(
      (part) =>
        part.type === "text" ||
        part.type === "step-start" ||
        part.type === "reasoning" || part.type === "tool-search_workspace" || isSourceTool(part),
    ) &&
    previous?.role === "user" &&
    previous.parts.length === 1 &&
    previous.parts[0].type === "text"
      ? previous.parts[0].text
      : null
  const streamingAssistantId =
    busy && lastMessage?.role === "assistant" ? lastMessage.id : null

  useEffect(() => {
    if (!pendingExplain || !onExplainConsumed) return
    if (messagesLoading || !hydrated || busy) return
    if (explainSentId.current === pendingExplain.id) return
    explainSentId.current = pendingExplain.id
    onExplainConsumed()
    void sendMessage({ text: pendingExplain.text }).catch(
      (explainError: unknown) => {
        toastConvexError("Couldn't explain the edit", explainError)
      },
    )
  }, [
    busy,
    hydrated,
    messagesLoading,
    onExplainConsumed,
    pendingExplain,
    sendMessage,
  ])

  const sendText = async (text: string, files?: File[]) => {
    const trimmed = text.trim()
    if (!trimmed || busy) return
    submitted.current = { passage, question: text }
    if (!passage) setInput("")
    const message = passage
      ? questionWithPassage(passage.text, trimmed)
      : trimmed
    if (files && files.length > 0) {
      const list = new DataTransfer()
      for (const file of files) list.items.add(file)
      await sendMessage({ metadata: mentionMetadata(trimmed), text: message, files: list.files })
    } else {
      await sendMessage({ metadata: mentionMetadata(trimmed), text: message })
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
    <div className="flex min-h-0 flex-1 flex-col text-xs">
      <MessageScrollerProvider autoScroll>
        <div className="flex min-h-0 flex-1 flex-col">
          {!messagesLoading && messages.length === 0 && !passage && !input && (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4">
              <div className="my-auto flex flex-col gap-1 py-4">
                <Sparkles className="mx-auto mb-2 size-5 text-ai-accent" />
                <h2 className="text-center">Ask about this note</h2>
                {[
                  "Summarize this note",
                  "Extract action items",
                  "Suggest improvements",
                ].map((prompt) => (
                  <Button
                    key={prompt}
                    variant="ghost"
                    size="sm"
                    className="justify-start font-normal text-[13px]"
                    onClick={() => {
                      setInput(prompt)
                      formRef.current?.querySelector<HTMLElement>(".chat-entry")?.focus()
                    }}
                  >
                    {prompt}
                  </Button>
                ))}
              </div>
            </div>
          )}
          <ChatThread
            onRetry={
              retryQuestion ? () => void sendText(retryQuestion) : undefined
            }
            focus={focus}
            messages={messages}
            busy={busy}
            loading={messagesLoading}
            surface="rail"
            streamingAssistantId={streamingAssistantId}
            onStop={stop}
            onExplain={(text) => {
              if (busy) return
              void sendMessage({ text })
            }}
          />
        </div>
      </MessageScrollerProvider>
      <div className="shrink-0 p-4 pt-2">
        <ChatComposer
          chatId={chatId}
          draft={draft}
          hasPassage={!!passage}
          followUp={messages.length > 0}
          context={
            passage && (
              <div className="mt-3 flex w-[calc(100%-24px)] items-start gap-1 border-l-2 border-ai-accent pl-2 text-xs">
                <div className="min-w-0 flex-1">
                  <span className="font-medium">Selected text</span>
                  <p className="line-clamp-2 whitespace-pre-wrap break-words text-muted-foreground">
                    {passage.text}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Remove selected text"
                  disabled={busy}
                  onClick={() => onRemovePassage(passage)}
                >
                  <X />
                </Button>
              </div>
            )
          }
          formRef={formRef}
          input={input}
          busy={busy || !hydrated}
          surface="rail"
          modelId={modelId}
          onModelIdChange={onModelIdChange}
          onInputChange={setInput}
          onSend={sendText}
        />
      </div>
    </div>
  )
}
