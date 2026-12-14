import { questionWithPassage } from "@/lib/note-passage"
import { useAuth } from "@clerk/tanstack-react-start"
import type { Doc, Id } from "@convex/_generated/dataModel"
import { api } from "@convex/_generated/api"
import { useChat } from "@ai-sdk/react"
import { useConvexAuth, useMutation, useQuery } from "convex/react"
import { Loader2, Maximize2, MessageSquare, Sparkles, X } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"

import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { MessageScrollerProvider } from "@workspace/ui/components/message-scroller"
import { cn } from "@workspace/ui/lib/utils"

import {
  ChatComposer,
  resolveInitialModelId,
} from "@/components/chat/chat-composer"
import { ChatThread } from "@/components/chat/chat-thread"
import type { ChatModelId } from "@/components/chat/constants"
import { useChatMessages, useNoteChats } from "@/hooks/use-workspace-chats"
import { createAgentChatTransport } from "@/lib/chat-send-transport"
import { docsToUiMessages } from "@/lib/chat-messages"
import { isDraftChatId } from "@/lib/draft-chat"
import { toastConvexError } from "@/lib/toast-convex-error"
import { useCommitDraftChatAfterTurn } from "@/lib/use-commit-draft-chat-after-turn"

type Passage = { text: string }
type ChatPanelProps = {
  focusedNoteId: Id<"notes"> | null
  focusedNoteTitle?: string
  effectivePanelChatId: string | null
  panelChat?: Doc<"chats">
  className?: string
  onClose?: () => void
  onSelectChatInPanel: (chatId: Id<"chats"> | string) => void
  onCreateNoteChat: () => void
  createNoteChatPending: boolean
  onClearPanelChat: () => void
  onExpand?: () => void
  ensureChatId: (id: string) => Promise<string>
  onCommitDraftChat: (draftId: string) => void
  passage: Passage | null
  onRemovePassage: (passage: Passage) => void
  pendingExplain?: { id: number; text: string } | null
  onExplainConsumed?: () => void
}

export function ChatPanel({
  focusedNoteId,
  focusedNoteTitle,
  effectivePanelChatId,
  panelChat,
  className,
  onClose,
  onSelectChatInPanel,
  onCreateNoteChat,
  createNoteChatPending,
  onClearPanelChat,
  onExpand,
  ensureChatId,
  onCommitDraftChat,
  passage,
  onRemovePassage,
  pendingExplain = null,
  onExplainConsumed,
}: ChatPanelProps) {
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth()

  const scopeLabel =
    panelChat &&
    focusedNoteId &&
    panelChat.noteId === focusedNoteId &&
    focusedNoteTitle
      ? `Scoped to ${focusedNoteTitle}`
      : panelChat
        ? panelChat.title.trim() || "Untitled chat"
        : focusedNoteTitle
          ? `Scoped to ${focusedNoteTitle}`
          : "Workspace"

  const panelShell = (children: React.ReactNode) => (
    <aside
      className={cn(
        "note-side-panel flex shrink-0 flex-col text-xs",
        className,
      )}
    >
      <ChatHeader scopeLabel={scopeLabel} onClose={onClose} />
      {children}
    </aside>
  )

  if (authLoading) {
    return panelShell(
      <p className="px-2.5 py-3 text-muted-foreground">Connecting…</p>,
    )
  }

  if (!isAuthenticated) {
    return panelShell(
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-8 text-center">
        <Sparkles className="size-4 text-ai-accent" />
        <p className="text-muted-foreground">
          Sign in to ask Noema and save chats.
        </p>
      </div>,
    )
  }

  if (effectivePanelChatId) {
    const panelIsDraft = isDraftChatId(effectivePanelChatId)
    return (
      <LiveChatPanel
        key={effectivePanelChatId}
        chatId={effectivePanelChatId}
        scopeLabel={scopeLabel}
        className={className}
        onClose={onClose}
        onBack={focusedNoteId ? onClearPanelChat : undefined}
        onExpand={
          !panelIsDraft &&
          panelChat &&
          focusedNoteId &&
          panelChat.noteId === focusedNoteId
            ? onExpand
            : undefined
        }
        ensureChatId={ensureChatId}
        onCommitDraftChat={onCommitDraftChat}
        passage={passage}
        onRemovePassage={onRemovePassage}
        pendingExplain={pendingExplain}
        onExplainConsumed={onExplainConsumed}
      />
    )
  }

  if (focusedNoteId) {
    return (
      <NoteChatPicker
        noteId={focusedNoteId}
        noteTitle={focusedNoteTitle ?? "Untitled"}
        className={className}
        onClose={onClose}
        onSelectChat={onSelectChatInPanel}
        onCreateChat={onCreateNoteChat}
        createPending={createNoteChatPending}
      />
    )
  }

  return panelShell(
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-8 text-center">
      <p className="text-muted-foreground">
        Open a note, or pick a chat from the Chats tab.
      </p>
    </div>,
  )
}

function NoteChatPicker({
  noteId,
  noteTitle,
  className,
  onClose,
  onSelectChat,
  onCreateChat,
  createPending,
}: {
  noteId: Id<"notes">
  noteTitle: string
  className?: string
  onClose?: () => void
  onSelectChat: (chatId: Id<"chats">) => void
  onCreateChat: () => void
  createPending: boolean
}) {
  const { chats, isLoading } = useNoteChats(noteId)

  return (
    <aside
      className={cn(
        "note-side-panel flex shrink-0 flex-col text-xs",
        className,
      )}
    >
      <ChatHeader scopeLabel={`Scoped to ${noteTitle}`} onClose={onClose} />
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-1 px-2.5 py-3">
          {isLoading ? (
            <p className="flex items-center gap-2 px-1 py-1 text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              Loading chats…
            </p>
          ) : null}
          {!isLoading && chats.length === 0 ? (
            <p className="px-1 py-1 text-muted-foreground">
              No chats on this note yet.
            </p>
          ) : null}
          {chats.map((chat) => (
            <NoteChatRow
              key={chat._id}
              chat={chat}
              onSelect={() => onSelectChat(chat._id)}
            />
          ))}
        </div>
      </ScrollArea>
      <div className="shrink-0 border-t border-border/40 p-2.5">
        <Button
          type="button"
          size="sm"
          className="w-full"
          disabled={createPending}
          onClick={() => onCreateChat()}
        >
          {createPending ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
          ) : (
            <MessageSquare className="size-3.5" aria-hidden />
          )}
          {createPending ? "Creating…" : "New chat"}
        </Button>
      </div>
    </aside>
  )
}

function NoteChatRow({
  chat,
  onSelect,
}: {
  chat: Doc<"chats">
  onSelect: () => void
}) {
  const title = chat.title.trim() || "Untitled chat"
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted/60"
    >
      <MessageSquare className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 truncate text-xs">{title}</span>
    </button>
  )
}

function LiveChatPanel({
  chatId,
  scopeLabel,
  className,
  onClose,
  onBack,
  onExpand,
  ensureChatId,
  onCommitDraftChat,
  passage,
  onRemovePassage,
  pendingExplain = null,
  onExplainConsumed,
}: {
  chatId: string
  scopeLabel: string
  className?: string
  onClose?: () => void
  onBack?: () => void
  onExpand?: () => void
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

  const submitted = useRef<{ passage: Passage; question: string } | null>(null)
  const { messages, sendMessage, status, setMessages, error, stop } = useChat({
    id: chatId,
    messages: initialMessages,
    transport,
    onFinish: ({ isError, isAbort, isDisconnect }) => {
      const sent = submitted.current
      submitted.current = null
      if (!sent || isError || isAbort || isDisconnect) return
      setInput((current) => (current === sent.question ? "" : current))
      onRemovePassage(sent.passage)
    },
  })

  useEffect(() => {
    if (isDraft) return
    if (messagesLoading) return
    if (hydratedChatId.current === chatId) return
    hydratedChatId.current = chatId
    setMessages(initialMessages)
    setHydrated(true)
  }, [chatId, initialMessages, isDraft, messagesLoading, setMessages])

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
    if (passage) formRef.current?.querySelector("textarea")?.focus()
  }, [passage])

  const busy = status === "submitted" || status === "streaming"
  const lastMessage = messages.at(-1)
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
    if (passage) submitted.current = { passage, question: text }
    else setInput("")
    const message = passage
      ? questionWithPassage(passage.text, trimmed)
      : trimmed
    if (files && files.length > 0) {
      const list = new DataTransfer()
      for (const file of files) list.items.add(file)
      await sendMessage({ text: message, files: list.files })
    } else {
      await sendMessage({ text: message })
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
    <aside
      className={cn(
        "note-side-panel flex shrink-0 flex-col text-xs",
        className,
      )}
    >
      <ChatHeader
        scopeLabel={scopeLabel}
        onClose={onClose}
        onBack={onBack}
        onExpand={onExpand}
      />
      <MessageScrollerProvider autoScroll>
        <div className="flex min-h-0 flex-1 flex-col">
          <ChatThread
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
            emptyHint={
              !messagesLoading && messages.length === 0
                ? "Ask about this note. Replies save to Convex."
                : undefined
            }
          />
        </div>
      </MessageScrollerProvider>
      <div className="shrink-0 border-t border-border/40 px-2.5 pt-2 pb-2.5">
        {passage && (
          <div className="mb-2 flex items-start gap-2 rounded-md border bg-muted/40 p-2">
            <div className="min-w-0 flex-1">
              <span className="font-medium">Selected text</span>
              <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-muted-foreground">
                {passage.text}
              </p>
            </div>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              aria-label="Remove selected text"
              disabled={busy}
              onClick={() => onRemovePassage(passage)}
            >
              <X />
            </Button>
          </div>
        )}
        <ChatComposer
          hasPassage={!!passage}
          formRef={formRef}
          input={input}
          busy={busy}
          surface="rail"
          modelId={modelId}
          onModelIdChange={onModelIdChange}
          onInputChange={setInput}
          onSend={sendText}
        />
      </div>
    </aside>
  )
}

function ChatHeader({
  scopeLabel,
  onClose,
  onBack,
  onExpand,
}: {
  scopeLabel: string
  onClose?: () => void
  onBack?: () => void
  onExpand?: () => void
}) {
  return (
    <>
      <header className="flex h-10 shrink-0 items-center gap-2 border-b border-border/40 px-2.5">
        <Sparkles className="size-3.5 shrink-0 text-ai-accent" />
        <span className="min-w-0 flex-1 truncate font-medium">Ask Noema</span>
        {onExpand ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-6 text-muted-foreground"
            onClick={onExpand}
            aria-label="Expand chat"
          >
            <Maximize2 className="size-3" />
          </Button>
        ) : null}
        {onBack ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-6 text-muted-foreground"
            onClick={onBack}
            aria-label="Back to note chats"
          >
            <MessageSquare className="size-3" />
          </Button>
        ) : null}
        {onClose ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-6 text-muted-foreground"
            onClick={onClose}
            aria-label="Close chat panel"
          >
            <X className="size-3" />
          </Button>
        ) : null}
      </header>
      <div className="shrink-0 border-b border-border/30 px-2.5 py-1.5">
        <Badge
          variant="secondary"
          className="h-5 max-w-full truncate px-1.5 font-normal"
        >
          {scopeLabel}
        </Badge>
      </div>
    </>
  )
}
