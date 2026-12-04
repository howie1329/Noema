import { useAuth } from "@clerk/tanstack-react-start"
import type { Doc, Id } from "@convex/_generated/dataModel"
import { useChat } from "@ai-sdk/react"
import type { UIMessage } from "ai"
import { useConvexAuth } from "convex/react"
import {
  ArrowUp,
  Loader2,
  Maximize2,
  MessageSquare,
  Mic,
  Plus,
  Sparkles,
  X,
} from "lucide-react"
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react"

import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { cn } from "@workspace/ui/lib/utils"

import {
  useChatMessages,
  useNoteChats,
} from "@/hooks/use-workspace-chats"
import { createAgentChatTransport } from "@/lib/chat-send-transport"
import { AssistantMessageBody } from "@/components/shell/assistant-message-body"
import { docsToUiMessages, textFromParts } from "@/lib/chat-messages"
import { isDraftChatId } from "@/lib/draft-chat"
import { CHAT_SUGGESTIONS } from "@/lib/shell-fixtures"
import { toastConvexError } from "@/lib/toast-convex-error"
import { useCommitDraftChatAfterTurn } from "@/lib/use-commit-draft-chat-after-turn"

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
        "shell-pane-glass-inset flex w-[min(22rem,30vw)] shrink-0 flex-col text-xs",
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
        <Sparkles className="size-4 text-violet-600 dark:text-violet-400" />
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
        "shell-pane-glass-inset flex w-[min(22rem,30vw)] shrink-0 flex-col text-xs",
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
  pendingExplain?: { id: number; text: string } | null
  onExplainConsumed?: () => void
}) {
  const { getToken } = useAuth()
  const isDraft = isDraftChatId(chatId)
  const persistedChatId = isDraft ? null : (chatId as Id<"chats">)
  const { messages: storedMessages, isLoading: storedLoading } =
    useChatMessages(persistedChatId)
  const messagesLoading = isDraft ? false : storedLoading
  const [input, setInput] = useState("")
  const hydratedChatId = useRef<string | null>(null)
  const [hydrated, setHydrated] = useState(isDraft)
  const explainSentId = useRef<number | null>(null)

  const initialMessages = useMemo(
    () => docsToUiMessages(storedMessages),
    [storedMessages],
  )

  const transport = useMemo(
    () =>
      createAgentChatTransport({
        getToken: () => getToken({ template: "convex" }),
        ensureChatId,
      }),
    [ensureChatId, getToken],
  )

  const { messages, sendMessage, status, setMessages, error } = useChat({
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
    setHydrated(true)
  }, [chatId, initialMessages, isDraft, messagesLoading, setMessages])

  useEffect(() => {
    if (error) {
      toastConvexError("Chat failed", error)
    }
  }, [error])

  useCommitDraftChatAfterTurn({ chatId, status, onCommitDraftChat })

  const busy = status === "submitted" || status === "streaming"

  useEffect(() => {
    if (!pendingExplain || !onExplainConsumed) return
    if (messagesLoading || !hydrated || busy) return
    if (explainSentId.current === pendingExplain.id) return
    explainSentId.current = pendingExplain.id
    onExplainConsumed()
    void sendMessage({ text: pendingExplain.text }).catch((explainError: unknown) => {
      toastConvexError("Couldn't explain the edit", explainError)
    })
  }, [
    busy,
    hydrated,
    messagesLoading,
    onExplainConsumed,
    pendingExplain,
    sendMessage,
  ])

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const text = input.trim()
    if (!text || busy) return
    setInput("")
    await sendMessage({ text })
  }

  return (
    <aside
      className={cn(
        "shell-pane-glass-inset flex w-[min(22rem,30vw)] shrink-0 flex-col text-xs",
        className,
      )}
    >
      <ChatHeader
        scopeLabel={scopeLabel}
        onClose={onClose}
        onBack={onBack}
        onExpand={onExpand}
      />
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-3 px-2.5 py-3">
          {messagesLoading && messages.length === 0 ? (
            <p className="text-muted-foreground">Loading…</p>
          ) : null}
          {messages.map((message) => (
            <MessageBubble
              key={message.id}
              message={message}
              chatBusy={busy}
              onExplain={(text) => {
                if (busy) return
                void sendMessage({ text })
              }}
            />
          ))}
          {!messagesLoading && messages.length === 0 ? (
            <p className="text-muted-foreground">
              Ask about this note. Replies save to Convex.
            </p>
          ) : null}
        </div>
      </ScrollArea>
      <ChatComposer
        input={input}
        onInputChange={setInput}
        onSubmit={onSubmit}
        busy={busy}
        suggestions={CHAT_SUGGESTIONS}
        onSuggestion={(label) => {
          setInput(label)
        }}
      />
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
        <Sparkles className="size-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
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

function MessageBubble({
  message,
  chatBusy,
  onExplain,
}: {
  message: UIMessage
  chatBusy: boolean
  onExplain: (text: string) => void
}) {
  const text = textFromParts(message.parts)
  return (
    <div
      className={cn(
        "max-w-[95%] text-xs leading-relaxed",
        message.role === "user"
          ? "ml-auto rounded-2xl rounded-br-md bg-foreground/8 px-3 py-2 text-foreground dark:bg-white/10"
          : "text-foreground/90",
      )}
    >
      {message.role === "assistant" ? (
        <span className="mb-1 block text-[10px] font-medium text-muted-foreground">
          Noema
        </span>
      ) : null}
      {message.role === "assistant" ? (
        <AssistantMessageBody
          parts={message.parts}
          chatBusy={chatBusy}
          compact
          onExplain={onExplain}
        />
      ) : (
        text
      )}
    </div>
  )
}

function ChatComposer({
  input,
  onInputChange,
  onSubmit,
  busy,
  suggestions,
  onSuggestion,
}: {
  input: string
  onInputChange: (value: string) => void
  onSubmit: (event: FormEvent) => void
  busy: boolean
  suggestions: readonly string[]
  onSuggestion?: (label: string) => void
}) {
  return (
    <div className="shrink-0 border-t border-border/40 px-2.5 pt-2 pb-2.5">
      <div className="mb-2 flex flex-wrap gap-1">
        {suggestions.map((label) => (
          <button
            key={label}
            type="button"
            disabled={busy}
            onClick={() => onSuggestion?.(label)}
            className="rounded-full border border-border/60 bg-background/50 px-2 py-0.5 text-[10px] text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground disabled:opacity-50"
          >
            {label}
          </button>
        ))}
      </div>
      <form
        onSubmit={onSubmit}
        className="flex items-center gap-1 rounded-full border border-border/60 bg-background/60 px-2 py-1 shadow-sm dark:bg-black/25"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="size-6 shrink-0 text-muted-foreground"
          aria-label="Attach"
          disabled
        >
          <Plus className="size-3" />
        </Button>
        <input
          value={input}
          onChange={(event) => onInputChange(event.target.value)}
          placeholder="Chat, delegate, or search…"
          className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground/80"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="size-6 shrink-0 text-muted-foreground"
          aria-label="Dictate"
          disabled
        >
          <Mic className="size-3" />
        </Button>
        <Button
          type="submit"
          size="icon-xs"
          className="size-6 shrink-0 rounded-full"
          aria-label="Send"
          disabled={busy || !input.trim()}
        >
          <ArrowUp className="size-3" />
        </Button>
      </form>
    </div>
  )
}