import { useAuth } from "@clerk/tanstack-react-start"
import type { Id } from "@convex/_generated/dataModel"
import { useChat } from "@ai-sdk/react"
import type { UIMessage } from "ai"
import { ArrowUp, ChevronDown, FileText, Plus, Sparkles, X } from "lucide-react"
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react"

import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentMedia,
  AttachmentTitle,
} from "@workspace/ui/components/attachment"
import { Bubble, BubbleContent } from "@workspace/ui/components/bubble"
import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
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
                  onInputChange={setInput}
                  onSend={sendText}
                />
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
                          <ChatMessage message={message} />
                        </MessageScrollerItem>
                      ))}
                    </MessageScrollerContent>
                  </MessageScrollerViewport>
                  <MessageScrollerButton />
                </MessageScroller>
              </div>
              <div className="shrink-0 border-t border-border/40 px-5 pt-3 pb-4">
                <ChatComposer
                  formRef={formRef}
                  className={CONTENT_COLUMN_CLASS}
                  input={input}
                  busy={busy}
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

const CHAT_MODELS = [
  { id: "openai/gpt-4.1-mini", name: "GPT-4.1 Mini" },
] as const

type PendingAttachment = {
  id: string
  name: string
  file: File
}

function ChatSuggestionRow({
  busy,
  onSelect,
}: {
  busy: boolean
  onSelect: (label: string) => void
}) {
  return (
    <div className="flex gap-2 overflow-x-auto overscroll-x-contain">
      {CHAT_SUGGESTIONS.map((suggestion) => (
        <Button
          key={suggestion}
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          disabled={busy}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onSelect(suggestion)}
        >
          {suggestion}
        </Button>
      ))}
    </div>
  )
}

type ChatComposerProps = {
  formRef: React.RefObject<HTMLFormElement | null>
  input: string
  onInputChange: (value: string) => void
  onSend: (text: string, files?: File[]) => Promise<void>
  busy: boolean
  className?: string
}

function ChatComposer({
  formRef,
  input,
  onInputChange,
  onSend,
  busy,
  className,
}: ChatComposerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [focused, setFocused] = useState(false)
  const [files, setFiles] = useState<PendingAttachment[]>([])
  const [modelId, setModelId] = useState<(typeof CHAT_MODELS)[number]["id"]>(
    CHAT_MODELS[0].id,
  )
  const currentModel = CHAT_MODELS[0]
  const hasDraft = input.trim().length > 0
  const expanded = focused || hasDraft || files.length > 0
  const canSend = hasDraft && !busy

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!canSend) return
    const pending = files.map((item) => item.file)
    setFiles([])
    await onSend(input, pending.length > 0 ? pending : undefined)
  }

  return (
    <div
      className={cn("flex flex-col gap-2", className)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        const next = event.relatedTarget
        if (next instanceof Node && event.currentTarget.contains(next)) return
        setFocused(false)
      }}
    >
      {focused ? (
        <ChatSuggestionRow busy={busy} onSelect={onInputChange} />
      ) : null}
      <form ref={formRef} onSubmit={onSubmit}>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => {
            const selected = event.target.files
            if (!selected) return
            setFiles((current) => [
              ...current,
              ...Array.from(selected, (file) => ({
                id: crypto.randomUUID(),
                name: file.name,
                file,
              })),
            ])
            event.target.value = ""
          }}
        />
        <InputGroup
          className={cn(
            "border-border/50 bg-card shadow-sm",
            "has-[[data-slot=input-group-control]:focus-visible]:border-border",
            "has-[[data-slot=input-group-control]:focus-visible]:ring-1",
            "has-[[data-slot=input-group-control]:focus-visible]:ring-ring/20",
            expanded ? "rounded-xl!" : "rounded-full!",
          )}
        >
          {expanded && files.length > 0 ? (
            <InputGroupAddon align="block-start" className="flex-wrap">
              {files.map((file) => (
                <Attachment key={file.id} size="sm">
                  <AttachmentMedia>
                    <FileText />
                  </AttachmentMedia>
                  <AttachmentContent>
                    <AttachmentTitle>{file.name}</AttachmentTitle>
                  </AttachmentContent>
                  <AttachmentActions>
                    <AttachmentAction
                      aria-label={`Remove ${file.name}`}
                      onClick={() =>
                        setFiles((current) =>
                          current.filter((item) => item.id !== file.id),
                        )
                      }
                    >
                      <X />
                    </AttachmentAction>
                  </AttachmentActions>
                </Attachment>
              ))}
            </InputGroupAddon>
          ) : null}
          <InputGroupTextarea
            value={input}
            rows={expanded ? undefined : 1}
            onChange={(event) => onInputChange(event.target.value)}
            placeholder="Ask Noema…"
            aria-label="Message"
            disabled={busy}
            className={cn(
              "text-sm",
              expanded ? "min-h-10 overflow-y-auto p-3" : "overflow-hidden px-3.5 py-2 leading-5",
            )}
            style={
              expanded
                ? {
                    fieldSizing: "content",
                    minHeight: "2.5rem",
                    maxHeight: "10rem",
                  }
                : {
                    fieldSizing: "fixed",
                    height: "2.25rem",
                    minHeight: "2.25rem",
                    maxHeight: "2.25rem",
                  }
            }
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault()
                formRef.current?.requestSubmit()
              }
            }}
          />
          {expanded ? (
            <InputGroupAddon align="block-end" className="gap-0.5 px-2.5 pt-0.5 pb-2.5">
              <InputGroupButton
                type="button"
                size="icon-sm"
                variant="outline"
                className="rounded-full"
                aria-label="Attach files"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
              >
                <Plus />
              </InputGroupButton>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <InputGroupButton
                      size="sm"
                      variant="outline"
                      aria-label={`Model: ${currentModel.name}`}
                      className="ml-auto"
                      disabled={busy}
                    />
                  }
                >
                  {currentModel.name}
                  <ChevronDown data-icon="inline-end" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-48">
                  <DropdownMenuRadioGroup
                    value={modelId}
                    onValueChange={(value) =>
                      setModelId(value as (typeof CHAT_MODELS)[number]["id"])
                    }
                  >
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>OpenAI</DropdownMenuLabel>
                      {CHAT_MODELS.map((model) => (
                        <DropdownMenuRadioItem key={model.id} value={model.id}>
                          {model.name}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuGroup>
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
              <InputGroupButton
                type="submit"
                size="icon-sm"
                variant="default"
                className="rounded-full"
                disabled={!canSend}
                aria-label="Send"
              >
                <ArrowUp />
              </InputGroupButton>
            </InputGroupAddon>
          ) : (
            <InputGroupAddon align="inline-end" className="py-0 pr-1.5">
              <InputGroupButton
                type="submit"
                size="icon-sm"
                variant="default"
                className="size-7 shrink-0 rounded-full"
                disabled={!canSend}
                aria-label="Send"
              >
                <ArrowUp />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>
      </form>
    </div>
  )
}

function ChatMessage({ message }: { message: UIMessage }) {
  const text = textFromParts(message.parts)

  if (message.role === "user") {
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
          <BubbleContent className="whitespace-pre-wrap text-foreground/90">
            {text || "…"}
          </BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  )
}