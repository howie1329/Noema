import { ArrowUp, ChevronDown, FileText, Plus, X } from "lucide-react"
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type RefObject,
} from "react"
import {
  createTokenInputController,
  TokenInput,
  TokenInputEditor,
  TokenInputToken,
  TokenInputTokenRemove,
  toLabel,
  type TokenInputValue,
} from "@ui-sdk/react/token-input"
import {
  type TriggerMenuDataItem,
  TriggerMenu,
  TriggerMenuContent,
  TriggerMenuItem,
  TriggerMenuList,
} from "@ui-sdk/react/trigger-menu"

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
import { useWorkspaceNotes } from "@/hooks/use-workspace-notes"
import { payloadFromTokenValue } from "@/lib/token-input-send"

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
          onMouseDown={(event: MouseEvent<HTMLButtonElement>) =>
            event.preventDefault()
          }
          onClick={() => onSelect(suggestion)}
        >
          {suggestion}
        </Button>
      ))}
    </div>
  )
}

export type ChatComposerProps = {
  formRef: RefObject<HTMLFormElement | null>
  input: string
  onInputChange: (value: string) => void
  onSend: (
    text: string,
    files?: File[],
    mentionIds?: string[],
  ) => Promise<void>
  busy: boolean
  className?: string
  surface?: ChatSurface
  modelId: ChatModelId
  onModelIdChange: (modelId: ChatModelId) => void
}

export function ChatComposer({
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
  const [controller] = useState(() => createTokenInputController())
  const [value, setValue] = useState<TokenInputValue>([])
  const { notes } = useWorkspaceNotes()
  const currentModelName = CHAT_MODEL_NAMES[modelId]
  const payload = payloadFromTokenValue(value)
  const hasDraft =
    payload.text.length > 0 || (payload.files?.length ?? 0) > 0
  const expanded = focused || hasDraft
  const canSend = hasDraft && !busy
  const compact = surface === "rail"
  const mentionItems = useMemo(
    () =>
      notes.map((note) => ({
        value: note._id,
        label: note.title.trim() || "Untitled",
      })),
    [notes],
  )

  const applyValue = (next: TokenInputValue) => {
    setValue(next)
    onInputChange(toLabel(next))
  }

  const sendValue = async (next: TokenInputValue) => {
    const outgoing = payloadFromTokenValue(next)
    if (
      (!outgoing.text && (outgoing.files?.length ?? 0) === 0) ||
      busy
    ) {
      return
    }
    controller.clear()
    setValue([])
    onInputChange("")
    await onSend(
      outgoing.text,
      outgoing.files,
      outgoing.mentionIds.length > 0 ? outgoing.mentionIds : undefined,
    )
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    await sendValue(controller.getValue())
  }

  useEffect(() => {
    if (input !== "") return
    if (toLabel(controller.getValue()) === "") return
    controller.clear()
    setValue([])
  }, [controller, input])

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
        <ChatSuggestionRow
          busy={busy}
          onSelect={(label) => {
            controller.setValue([label])
            applyValue([label])
          }}
        />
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
            for (const file of Array.from(selected)) {
              controller.insert(
                {
                  type: "file",
                  value: file.name,
                  label: file.name,
                  data: { file },
                },
                { at: "end" },
              )
            }
            applyValue(controller.getValue())
            event.target.value = ""
          }}
        />
        <div data-agent-hidden="">
          <InputGroup
            className={cn(
              "border-border/50 bg-card shadow-sm",
              "has-[[data-slot=token-input-editor]:focus-visible]:border-border",
              "has-[[data-slot=token-input-editor]:focus-visible]:ring-1",
              "has-[[data-slot=token-input-editor]:focus-visible]:ring-ring/20",
              expanded ? "rounded-xl!" : "rounded-full!",
              compact && "text-xs",
            )}
          >
            <div className="min-w-0 flex-1">
            <TokenInput
              controller={controller}
              disabled={busy}
              submitShortcut="enter"
              onValueChange={(next) => applyValue(next)}
              onSubmit={(next) => {
                void sendValue(next)
              }}
              renderToken={(token) => (
                <TokenInputToken
                  className={cn(
                    "mx-0.5 inline-flex items-center gap-0.5 rounded-md bg-muted px-1.5 py-0.5 align-middle text-xs",
                  )}
                >
                  {token.type === "file" ? (
                    <FileText className="size-3" aria-hidden="true" />
                  ) : null}
                  {token.label}
                  <TokenInputTokenRemove className="inline-flex">
                    <X className="size-3" aria-hidden="true" />
                  </TokenInputTokenRemove>
                </TokenInputToken>
              )}
            >
              <TokenInputEditor
                placeholder={
                  compact ? "Chat, delegate, or search…" : "Ask Noema…"
                }
                aria-label="Message"
                className={cn(
                  "min-w-0 flex-1 outline-none",
                  "data-empty:before:pointer-events-none data-empty:before:text-muted-foreground data-empty:before:content-[attr(aria-placeholder)]",
                  compact ? "text-xs" : "text-sm",
                  expanded
                    ? "min-h-10 overflow-y-auto p-3"
                    : "overflow-hidden px-3.5 py-2 leading-5",
                )}
                style={
                  expanded
                    ? {
                        minHeight: "2.5rem",
                        maxHeight: compact ? "8rem" : "10rem",
                      }
                    : {
                        height: "2.25rem",
                        minHeight: "2.25rem",
                        maxHeight: "2.25rem",
                      }
                }
              />
              <TriggerMenu
                triggers={[
                  {
                    char: "@",
                    type: "note",
                    items: mentionItems,
                  },
                ]}
              >
                <TriggerMenuContent className="z-50 min-w-48 rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
                  <TriggerMenuList>
                    {(state) =>
                      (state.items as TriggerMenuDataItem[]).map((item) => (
                        <TriggerMenuItem
                          key={item.value}
                          value={item.value}
                          label={item.label}
                          className="flex cursor-default items-center rounded-sm px-2 py-1.5 text-xs outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                        >
                          {item.label}
                        </TriggerMenuItem>
                      ))
                    }
                  </TriggerMenuList>
                </TriggerMenuContent>
              </TriggerMenu>
            </TokenInput>
            </div>
            {expanded ? (
              <InputGroupAddon
                align="block-end"
                className={cn("gap-0.5 px-2.5 pt-0.5 pb-2.5", compact && "px-2 pb-2")}
              >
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
                        aria-label={`Model: ${currentModelName}`}
                        className="ml-auto"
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
                      onValueChange={(next: string | null) => {
                        if (!next) return
                        onModelIdChange(next as ChatModelId)
                      }}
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
        </div>
      </form>
    </div>
  )
}

export function resolveInitialModelId(stored?: string): ChatModelId {
  if (stored && CHAT_MODELS.some((model) => model.id === stored)) {
    return stored as ChatModelId
  }
  return DEFAULT_CHAT_MODEL_ID
}
