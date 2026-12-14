import {
  AlignLeft,
  ArrowUp,
  ChevronDown,
  FileText,
  Lightbulb,
  ListChecks,
  Plus,
  X,
} from "lucide-react"
import { useRef, useState, type FormEvent, type RefObject } from "react"

import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentMedia,
  AttachmentTitle,
} from "@workspace/ui/components/attachment"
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
import { cn } from "@workspace/ui/lib/utils"

import {
  CHAT_MODELS,
  CHAT_MODEL_NAMES,
  CHAT_SUGGESTIONS,
  DEFAULT_CHAT_MODEL_ID,
  type ChatModelId,
} from "@/components/chat/constants"
import type { ChatSurface } from "@/components/chat/chat-message"

const starters = [
  {
    icon: AlignLeft,
    label: "Draft a note",
    prompt: "Help me draft a note about ",
  },
  {
    icon: ListChecks,
    label: "Plan a project",
    prompt: "Help me plan a project for ",
  },
  {
    icon: Lightbulb,
    label: "Explore an idea",
    prompt: "Help me think through ",
  },
]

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

export type ChatComposerProps = {
  hasPassage?: boolean
  formRef: RefObject<HTMLFormElement | null>
  input: string
  onInputChange: (value: string) => void
  onSend: (text: string, files?: File[]) => Promise<void>
  busy: boolean
  className?: string
  surface?: ChatSurface
  modelId: ChatModelId
  onModelIdChange: (modelId: ChatModelId) => void
}

export function ChatComposer({
  hasPassage,
  formRef,
  input,
  onInputChange,
  onSend,
  busy,
  className,
  surface = "thread",
  modelId,
  onModelIdChange,
}: ChatComposerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [focused, setFocused] = useState(false)
  const [files, setFiles] = useState<PendingAttachment[]>([])
  const currentModelName = CHAT_MODEL_NAMES[modelId]
  const hasDraft = input.trim().length > 0
  const expanded = surface === "hero" || focused || hasDraft || files.length > 0
  const canSend = hasDraft && !busy
  const compact = surface === "rail"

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
      {compact && focused && !hasPassage ? (
        <ChatSuggestionRow busy={busy} onSelect={onInputChange} />
      ) : null}
      <form
        className={compact ? undefined : "chat-form"}
        ref={formRef}
        onSubmit={onSubmit}
      >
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
          data-expanded={expanded}
          className={cn(
            "border-border/50 bg-card shadow-sm",
            "has-[[data-slot=input-group-control]:focus-visible]:border-border",
            "has-[[data-slot=input-group-control]:focus-visible]:ring-1",
            "has-[[data-slot=input-group-control]:focus-visible]:ring-ring/20",
            compact && (expanded ? "rounded-xl!" : "rounded-full!"),
            compact && "text-xs",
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
            placeholder={
              hasPassage
                ? "Ask about this selection…"
                : compact
                  ? "Chat, delegate, or search…"
                  : surface === "hero"
                    ? "Ask Noema…"
                    : "Ask a follow-up…"
            }
            aria-label="Message"
            disabled={busy}
            className={cn(
              compact ? "text-xs" : "text-sm",
              expanded
                ? "min-h-10 overflow-y-auto p-3"
                : "overflow-hidden px-3.5 py-2 leading-5",
            )}
            style={
              expanded
                ? {
                    fieldSizing: "content",
                    minHeight: compact ? "2.5rem" : "66px",
                    maxHeight: compact ? "8rem" : "10rem",
                  }
                : {
                    fieldSizing: "fixed",
                    height: "2.25rem",
                    minHeight: "2.25rem",
                    maxHeight: "2.25rem",
                  }
            }
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault()
                formRef.current?.requestSubmit()
              }
            }}
          />
          {expanded ? (
            <InputGroupAddon
              align="block-end"
              className={
                compact ? "gap-0.5 px-2 pt-0.5 pb-2" : "gap-1 px-3 pt-0 pb-3"
              }
            >
              <InputGroupButton
                type="button"
                size="icon-sm"
                variant={compact ? "outline" : "ghost"}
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
                      variant={compact ? "outline" : "ghost"}
                      aria-label={`Model: ${currentModelName}`}
                      className={
                        compact
                          ? "ml-auto"
                          : "text-[13px] font-normal text-muted-foreground"
                      }
                      disabled={busy}
                    />
                  }
                >
                  {currentModelName}
                  <ChevronDown data-icon="inline-end" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-48">
                  <DropdownMenuRadioGroup
                    value={modelId}
                    onValueChange={(value) =>
                      onModelIdChange(value as ChatModelId)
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
                className={compact ? "rounded-full" : "ml-auto rounded-full"}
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
      {surface === "hero" && !input && !files.length && (
        <div className="flex flex-wrap gap-1">
          {starters.map(({ icon: Icon, label, prompt }) => (
            <Button
              key={label}
              type="button"
              variant="ghost"
              size="sm"
              className="text-[13px] font-normal text-muted-foreground"
              disabled={busy}
              onClick={() => {
                onInputChange(prompt)
                formRef.current?.querySelector("textarea")?.focus()
              }}
            >
              <Icon aria-hidden />
              {label}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}

export function resolveInitialModelId(stored?: string): ChatModelId {
  if (stored && CHAT_MODELS.some((model) => model.id === stored)) {
    return stored as ChatModelId
  }
  return DEFAULT_CHAT_MODEL_ID
}
