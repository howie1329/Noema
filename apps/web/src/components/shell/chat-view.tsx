import { useAuth } from "@clerk/tanstack-react-start"
import type { Id } from "@convex/_generated/dataModel"
import { useChat } from "@ai-sdk/react"
import type { UIMessage } from "ai"
import { ArrowUp, AtSign, Plus, Sparkles } from "lucide-react"
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react"

import { Bubble, BubbleContent } from "@workspace/ui/components/bubble"
import { Button } from "@workspace/ui/components/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@workspace/ui/components/input-group"
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageHeader,
} from "@workspace/ui/components/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@workspace/ui/components/message-scroller"
import { cn } from "@workspace/ui/lib/utils"

import { useChatMessages } from "@/hooks/use-workspace-chats"
import { createAgentChatTransport } from "@/lib/chat-send-transport"
import { AssistantMessageBody } from "@/components/shell/assistant-message-body"
import { docsToUiMessages, textFromParts } from "@/lib/chat-messages"
import { isDraftChatId } from "@/lib/draft-chat"
import { CONTENT_COLUMN_CLASS } from "@/lib/content-layout"
import { CHAT_SUGGESTIONS } from "@/lib/shell-fixtures"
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
  const isDraft = isDraftChatId(chatId)
  const persistedChatId = isDraft ? null : (chatId as Id<"chats">)
  const { messages: storedMessages, isLoading: storedLoading } =
    useChatMessages(persistedChatId)
  const messagesLoading = isDraft ? false : storedLoading
  const [input, setInput] = useState("")
  const hydratedChatId = useRef<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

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
  }, [chatId, initialMessages, isDraft, messagesLoading, setMessages])

  useEffect(() => {
    if (error) {
      toastConvexError("Chat failed", error)
    }
  }, [error])

  useCommitDraftChatAfterTurn({ chatId, status, onCommitDraftChat })

  const busy = status === "submitted" || status === "streaming"
  const showEmpty = !messagesLoading && messages.length === 0
  const showThread = !messagesLoading && messages.length > 0

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const text = input.trim()
    if (!text || busy) return
    setInput("")
    await sendMessage({ text })
  }

  return (
    <MessageScrollerProvider autoScroll>
      <div className={cn("flex h-full min-h-0 flex-col", className)}>
        <div className="flex min-h-0 flex-1 flex-col">
          {messagesLoading && messages.length === 0 ? (
            <div className="flex flex-1 items-center justify-center px-5">
              <p className="text-xs text-muted-foreground">Loading…</p>
            </div>
          ) : null}

          {showEmpty ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-5 pb-[10vh]">
              <div className={cn("w-full space-y-6", CONTENT_COLUMN_CLASS)}>
                <div className="space-y-3 text-center">
                  <span
                    className="mx-auto flex size-8 items-center justify-center rounded-full bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300"
                    aria-hidden
                  >
                    <Sparkles className="size-3.5" />
                  </span>
                  <h1 className="prose-noema-heading text-[1.875rem] leading-[1.2] text-foreground">
                    What are you working on?
                  </h1>
                  <p className="mx-auto max-w-sm text-sm leading-relaxed text-muted-foreground text-pretty">
                    Ask Noema anything. Answers can use your notes once context
                    is wired.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <SuggestionRow busy={busy} onSelect={setInput} />
                  <ChatPromptForm
                    formRef={formRef}
                    input={input}
                    onInputChange={setInput}
                    onSubmit={onSubmit}
                    busy={busy}
                    variant="hero"
                  />
                </div>
              </div>
            </div>
          ) : null}

          {showThread ? (
            <>
              <div className="min-h-0 flex-1">
                <MessageScroller>
                  <MessageScrollerViewport>
                    <MessageScrollerContent
                      aria-busy={busy}
                      className={cn("gap-5 pb-5 pt-7", CONTENT_COLUMN_CLASS)}
                    >
                      {messages.map((message) => (
                        <MessageScrollerItem
                          key={message.id}
                          messageId={message.id}
                          scrollAnchor={message.role === "user"}
                        >
                          <ChatMessage
                            message={message}
                            chatBusy={busy}
                            onExplain={(text) => {
                              if (busy) return
                              void sendMessage({ text })
                            }}
                          />
                        </MessageScrollerItem>
                      ))}
                    </MessageScrollerContent>
                  </MessageScrollerViewport>
                  <MessageScrollerButton />
                </MessageScroller>
              </div>
              <div className="shrink-0 border-t border-border/40 px-5 pt-3 pb-4">
                <div className={cn("space-y-2", CONTENT_COLUMN_CLASS)}>
                  <SuggestionRow busy={busy} onSelect={setInput} />
                  <ChatPromptForm
                    formRef={formRef}
                    input={input}
                    onInputChange={setInput}
                    onSubmit={onSubmit}
                    busy={busy}
                    variant="compact"
                  />
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </MessageScrollerProvider>
  )
}

function SuggestionRow({
  busy,
  onSelect,
}: {
  busy: boolean
  onSelect: (label: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {CHAT_SUGGESTIONS.map((label) => (
        <button
          key={label}
          type="button"
          disabled={busy}
          onClick={() => onSelect(label)}
          className="rounded-full border border-border/60 bg-background/50 px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground disabled:opacity-50"
        >
          {label}
        </button>
      ))}
    </div>
  )
}

type ChatPromptFormProps = {
  formRef: React.RefObject<HTMLFormElement | null>
  input: string
  onInputChange: (value: string) => void
  onSubmit: (event: FormEvent) => void
  busy: boolean
  variant: "hero" | "compact"
}

function ChatPromptForm({
  formRef,
  input,
  onInputChange,
  onSubmit,
  busy,
  variant,
}: ChatPromptFormProps) {
  const canSend = input.trim().length > 0 && !busy
  const isHero = variant === "hero"

  return (
    <form ref={formRef} onSubmit={onSubmit}>
      <InputGroup
        className={cn(
          "border-border/50 bg-card shadow-sm",
          "has-[[data-slot=input-group-control]:focus-visible]:border-border",
          "has-[[data-slot=input-group-control]:focus-visible]:ring-1",
          "has-[[data-slot=input-group-control]:focus-visible]:ring-ring/20",
          isHero ? "rounded-xl has-[textarea]:rounded-xl" : "rounded-xl",
        )}
      >
        <InputGroupTextarea
          value={input}
          onChange={(event) => onInputChange(event.target.value)}
          placeholder="Ask Noema…"
          aria-label="Message"
          disabled={busy}
          className={cn(
            "px-3.5 text-sm",
            isHero ? "min-h-[5.5rem] pt-3.5 pb-2" : "min-h-12 py-2.5",
          )}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault()
              formRef.current?.requestSubmit()
            }
          }}
        />
        <InputGroupAddon
          align="block-end"
          className="gap-0.5 px-2.5 pt-0.5 pb-2.5"
        >
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-7 text-muted-foreground"
            disabled
            aria-label="Mention a note"
          >
            <AtSign className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-7 text-muted-foreground"
            disabled
            aria-label="Attach"
          >
            <Plus className="size-3.5" />
          </Button>
          <InputGroupButton
            type="submit"
            size="icon-sm"
            variant="default"
            className="ml-auto size-7 shrink-0 rounded-full"
            disabled={!canSend}
            aria-label="Send"
          >
            <ArrowUp className="size-3.5" />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </form>
  )
}

function ChatMessage({
  message,
  chatBusy,
  onExplain,
}: {
  message: UIMessage
  chatBusy: boolean
  onExplain: (text: string) => void
}) {
  if (message.role === "user") {
    const text = textFromParts(message.parts)
    return (
      <Message align="end">
        <MessageContent>
          <Bubble align="end" variant="muted">
            <BubbleContent>{text}</BubbleContent>
          </Bubble>
        </MessageContent>
      </Message>
    )
  }

  return (
    <Message>
      <MessageAvatar className="size-7 bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300">
        <Sparkles className="size-3.5" aria-hidden />
      </MessageAvatar>
      <MessageContent>
        <MessageHeader>Noema</MessageHeader>
        <Bubble variant="ghost">
          <BubbleContent>
            <AssistantMessageBody
              parts={message.parts}
              chatBusy={chatBusy}
              onExplain={onExplain}
            />
          </BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  )
}