import { useAuth } from "@clerk/tanstack-react-start"
import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { useChat } from "@ai-sdk/react"
import { DefaultChatTransport, type UIMessage } from "ai"
import { useConvexAuth, useMutation } from "convex/react"
import { ArrowUp, Mic, Plus, Sparkles, X } from "lucide-react"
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
  useWorkspaceChats,
} from "@/hooks/use-workspace-chats"
import { docsToUiMessages, textFromParts } from "@/lib/chat-messages"
import {
  FIXTURE_CHAT_SUGGESTIONS,
  getFixtureChatMessages,
  type FixtureItem,
} from "@/lib/shell-fixtures"
import { toastConvexError } from "@/lib/toast-convex-error"

const AGENT_URL = import.meta.env.VITE_AGENT_URL ?? "http://localhost:3001"

type ChatPanelProps = {
  focusedItem: FixtureItem
  focusedNoteTitle?: string
  className?: string
  onClose?: () => void
}

function LiveChatPanel({
  chatId,
  scopeLabel,
  className,
  onClose,
}: {
  chatId: Id<"chats">
  scopeLabel: string
  className?: string
  onClose?: () => void
}) {
  const { getToken } = useAuth()
  const { messages: storedMessages, isLoading: messagesLoading } =
    useChatMessages(chatId)
  const [input, setInput] = useState("")
  const hydratedChatId = useRef<string | null>(null)

  const initialMessages = useMemo(
    () => docsToUiMessages(storedMessages),
    [storedMessages],
  )

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: `${AGENT_URL}/chat`,
        prepareSendMessagesRequest: async ({ messages, id }) => {
          const token = await getToken({ template: "convex" })
          if (!token) {
            throw new Error("Not signed in")
          }
          return {
            body: {
              chatId: id,
              message: messages[messages.length - 1],
            },
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        },
      }),
    [getToken],
  )

  const { messages, sendMessage, status, setMessages, error } = useChat({
    id: chatId,
    messages: initialMessages,
    transport,
  })

  useEffect(() => {
    if (messagesLoading) return
    if (hydratedChatId.current === chatId) return
    hydratedChatId.current = chatId
    setMessages(initialMessages)
  }, [chatId, initialMessages, messagesLoading, setMessages])

  useEffect(() => {
    if (error) {
      toastConvexError("Chat failed", error)
    }
  }, [error])

  const busy = status === "submitted" || status === "streaming"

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
      <ChatHeader scopeLabel={scopeLabel} onClose={onClose} />
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-3 px-2.5 py-3">
          {messagesLoading && messages.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">Loading…</p>
          ) : null}
          {messages.map((message) => (
            <MessageBubble key={message.id} message={message} />
          ))}
          {!messagesLoading && messages.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">
              Ask anything. Replies stream from the agent server and save to
              Convex.
            </p>
          ) : null}
        </div>
      </ScrollArea>
      <ChatComposer
        input={input}
        onInputChange={setInput}
        onSubmit={onSubmit}
        busy={busy}
        suggestions={FIXTURE_CHAT_SUGGESTIONS}
        onSuggestion={(label) => {
          setInput(label)
        }}
      />
    </aside>
  )
}

function FixtureChatPanel({
  focusedItem,
  scopeLabel,
  className,
  onClose,
}: {
  focusedItem: FixtureItem
  scopeLabel: string
  className?: string
  onClose?: () => void
}) {
  const messages = getFixtureChatMessages(focusedItem.title)
  return (
    <aside
      className={cn(
        "shell-pane-glass-inset flex w-[min(22rem,30vw)] shrink-0 flex-col text-xs",
        className,
      )}
    >
      <ChatHeader scopeLabel={scopeLabel} onClose={onClose} />
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-3 px-2.5 py-3">
          {messages.map((message) => (
            <div
              key={message.id}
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
              {message.content}
            </div>
          ))}
          <p className="text-[11px] text-muted-foreground">
            Sign in to use live chat. Fixture preview only for now.
          </p>
        </div>
      </ScrollArea>
      <ChatComposer
        input=""
        onInputChange={() => {}}
        onSubmit={(event) => event.preventDefault()}
        busy
        readOnly
        suggestions={FIXTURE_CHAT_SUGGESTIONS}
      />
    </aside>
  )
}

export function ChatPanel({
  focusedItem,
  focusedNoteTitle,
  className,
  onClose,
}: ChatPanelProps) {
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth()
  const { chats, isLoading: chatsLoading } = useWorkspaceChats()
  const createChat = useMutation(api.chats.create)
  const [activeChatId, setActiveChatId] = useState<Id<"chats"> | null>(null)
  const createAttempted = useRef(false)

  const scopeLabel = focusedNoteTitle
    ? `Scoped to ${focusedNoteTitle}`
    : focusedItem.kind === "note"
      ? `Scoped to ${focusedItem.title}`
      : "Noema"

  useEffect(() => {
    if (!isAuthenticated || chatsLoading) return
    if (activeChatId && chats.some((chat) => chat._id === activeChatId)) {
      return
    }
    if (chats.length > 0) {
      setActiveChatId(chats[0]._id)
      return
    }
    if (createAttempted.current || activeChatId) return
    createAttempted.current = true
    let cancelled = false
    void createChat({ title: "Ask Noema" })
      .then((chatId) => {
        if (!cancelled) setActiveChatId(chatId)
      })
      .catch((error) => {
        createAttempted.current = false
        toastConvexError("Couldn't start chat", error)
      })
    return () => {
      cancelled = true
    }
  }, [activeChatId, chats, chatsLoading, createChat, isAuthenticated])

  if (authLoading) {
    return (
      <aside
        className={cn(
          "shell-pane-glass-inset w-[min(22rem,30vw)] shrink-0 text-xs",
          className,
        )}
      >
        <ChatHeader scopeLabel={scopeLabel} onClose={onClose} />
        <p className="px-2.5 py-3 text-[11px] text-muted-foreground">
          Connecting…
        </p>
      </aside>
    )
  }

  if (!isAuthenticated || !activeChatId) {
    return (
      <FixtureChatPanel
        focusedItem={focusedItem}
        scopeLabel={scopeLabel}
        className={className}
        onClose={onClose}
      />
    )
  }

  return (
    <LiveChatPanel
      chatId={activeChatId}
      scopeLabel={scopeLabel}
      className={className}
      onClose={onClose}
    />
  )
}

function ChatHeader({
  scopeLabel,
  onClose,
}: {
  scopeLabel: string
  onClose?: () => void
}) {
  return (
    <>
      <header className="flex h-10 shrink-0 items-center gap-2 border-b border-border/40 px-2.5">
        <Sparkles className="size-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
        <span className="min-w-0 flex-1 truncate font-medium">Ask Noema</span>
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

function MessageBubble({ message }: { message: UIMessage }) {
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
      {text || (message.role === "assistant" ? "…" : null)}
    </div>
  )
}

function ChatComposer({
  input,
  onInputChange,
  onSubmit,
  busy,
  readOnly,
  suggestions,
  onSuggestion,
}: {
  input: string
  onInputChange: (value: string) => void
  onSubmit: (event: FormEvent) => void
  busy: boolean
  readOnly?: boolean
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
            disabled={readOnly || busy}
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
          readOnly={readOnly}
          disabled={readOnly}
          placeholder="Chat, delegate, or search…"
          className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground/80 disabled:opacity-60"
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
          disabled={readOnly || busy || !input.trim()}
        >
          <ArrowUp className="size-3" />
        </Button>
      </form>
    </div>
  )
}
