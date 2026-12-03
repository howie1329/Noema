import type { Doc, Id } from "@convex/_generated/dataModel"
import { api } from "@convex/_generated/api"
import { useConvexAuth, useQuery } from "convex/react"
import { Loader2, Maximize2, MessageSquare, Sparkles, X } from "lucide-react"

import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import {
  MessageScrollerProvider,
} from "@workspace/ui/components/message-scroller"
import { cn } from "@workspace/ui/lib/utils"

import { ChatComposer } from "@/components/chat/chat-composer"
import { ChatThread } from "@/components/chat/chat-thread"
import {
  useChatMessages,
  useNoteChats,
} from "@/hooks/use-workspace-chats"
import { useNoemaChat } from "@/hooks/use-noema-chat"
import { isDraftChatId } from "@/lib/draft-chat"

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
}: {
  chatId: string
  scopeLabel: string
  className?: string
  onClose?: () => void
  onBack?: () => void
  onExpand?: () => void
  ensureChatId: (id: string) => Promise<string>
  onCommitDraftChat?: (draftId: string) => void
}) {
  const isDraft = isDraftChatId(chatId)
  const persistedChatId = isDraft ? null : (chatId as Id<"chats">)
  const { messages: storedMessages, isLoading: storedLoading } =
    useChatMessages(persistedChatId)
  const chatDoc = useQuery(
    api.chats.get,
    persistedChatId ? { chatId: persistedChatId } : "skip",
  )
  const messagesLoading = isDraft ? false : storedLoading
  const {
    input,
    setInput,
    formRef,
    modelId,
    onModelIdChange,
    messages,
    busy,
    streamingAssistantId,
    sendText,
    stop,
  } = useNoemaChat({
    chatId,
    ensureChatId,
    storedMessages,
    messagesLoading,
    persistedChatId,
    isDraft,
    chatDoc,
    onCommitDraftChat,
  })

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
      <MessageScrollerProvider autoScroll>
        <div className="flex min-h-0 flex-1 flex-col">
          <ChatThread
            messages={messages}
            busy={busy}
            loading={messagesLoading}
            surface="rail"
            streamingAssistantId={streamingAssistantId}
            onStop={stop}
            emptyHint={
              !messagesLoading && messages.length === 0
                ? "Ask about this note. Replies save to Convex."
                : undefined
            }
          />
        </div>
      </MessageScrollerProvider>
      <div className="shrink-0 border-t border-border/40 px-2.5 pt-2 pb-2.5">
        <ChatComposer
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
