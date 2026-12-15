import { SaveResponse, type SourceNote } from "./save-response"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  ShellDropdownMenuContent,
  ShellDropdownMenuItem,
} from "../shell/shell-dropdown-menu"
import type { UIMessage } from "ai"
import {
  Check,
  Copy,
  Square,
  RotateCcw,
  FilePlus,
  Ellipsis,
  Pencil,
  Download,
} from "lucide-react"
import { useEffect, useState } from "react"

import { Button } from "@workspace/ui/components/button"
import { MessageFooter } from "@workspace/ui/components/message"
import { cn } from "@workspace/ui/lib/utils"

import { textFromParts } from "@/lib/chat-messages"

type AssistantMessageActionsProps = {
  message: UIMessage
  showStop?: boolean
  onStop?: () => void
  source?: SourceNote
  latest?: boolean
  onEdit?: (text: string) => void
  compact?: boolean
  onRetry?: () => void
}

export function AssistantMessageActions({
  message,
  showStop,
  onStop,
  compact,
  source,
  latest,
  onEdit,
  onRetry,
}: AssistantMessageActionsProps) {
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const copyText = textFromParts(message.parts)
  const canCopy = copyText.trim().length > 0

  useEffect(() => {
    if (!copied) return
    const timeout = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timeout)
  }, [copied])

  const iconSize = "icon-xs"
  const user = message.role === "user"
  if (!canCopy && !showStop) return null
  function download() {
    const url = URL.createObjectURL(
      new Blob([copyText], { type: "text/markdown" }),
    )
    const link = document.createElement("a")
    link.href = url
    link.download = "noema-response.md"
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <MessageFooter
      data-visible={!!(latest || showStop || saving)}
      className={cn(
        "gap-0.5 px-0",
        !compact && "message-tools",
        compact && "text-xs",
        compact &&
          !showStop &&
          "[@media(hover:hover)]:opacity-0 group-hover/answer:opacity-100 focus-within:opacity-100",
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size={iconSize}
        title={copied ? "Copied" : "Copy Markdown"}
        className="text-muted-foreground"
        disabled={!canCopy}
        aria-label={copied ? "Copied" : "Copy"}
        onClick={() => {
          void navigator.clipboard
            .writeText(copyText)
            .then(() => setCopied(true))
            .catch(() => {})
        }}
      >
        {copied ? <Check /> : <Copy />}
      </Button>
      {user && onEdit && (
        <Button
          size={iconSize}
          variant="ghost"
          aria-label="Edit question"
          title="Edit as a new question"
          onClick={() => onEdit(copyText)}
        >
          <Pencil />
        </Button>
      )}
      {onRetry && (
        <Button
          type="button"
          variant="ghost"
          size={iconSize}
          aria-label="Retry question"
          title="Ask again"
          onClick={onRetry}
        >
          <RotateCcw />
        </Button>
      )}
      {!user && !compact && canCopy && !showStop && (
        <>
          <Button
            size={iconSize}
            variant="ghost"
            aria-label="Add to note"
            title="Add to note"
            onClick={() => setSaving(true)}
          >
            <FilePlus />
          </Button>
          {saving && (
            <SaveResponse
              source={source}
              text={copyText}
              onClose={() => setSaving(false)}
            />
          )}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size={iconSize}
                  aria-label="More response actions"
                  title="More"
                />
              }
            >
              <Ellipsis />
            </DropdownMenuTrigger>
            <ShellDropdownMenuContent align="start">
              <ShellDropdownMenuItem onClick={download}>
                <Download />
                Download Markdown
              </ShellDropdownMenuItem>
            </ShellDropdownMenuContent>
          </DropdownMenu>
        </>
      )}
      {showStop ? (
        <Button
          type="button"
          variant="ghost"
          size={iconSize}
          className="text-muted-foreground"
          aria-label="Stop"
          onClick={() => onStop?.()}
        >
          <Square />
        </Button>
      ) : null}
      <span aria-live="polite" className="sr-only">
        {copied ? "Copied to clipboard" : ""}
      </span>
    </MessageFooter>
  )
}
