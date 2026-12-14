import type { UIMessage } from "ai"
import { Check, Copy, Square, RotateCcw } from "lucide-react"
import { useEffect, useState } from "react"

import { Button } from "@workspace/ui/components/button"
import { MessageFooter } from "@workspace/ui/components/message"
import { cn } from "@workspace/ui/lib/utils"

import { textFromParts } from "@/lib/chat-messages"

type AssistantMessageActionsProps = {
  message: UIMessage
  showStop?: boolean
  onStop?: () => void
  compact?: boolean
  onRetry?: () => void
}

export function AssistantMessageActions({
  message,
  showStop,
  onStop,
  compact,
  onRetry,
}: AssistantMessageActionsProps) {
  const [copied, setCopied] = useState(false)
  const copyText = textFromParts(message.parts)
  const canCopy = copyText.trim().length > 0

  useEffect(() => {
    if (!copied) return
    const timeout = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timeout)
  }, [copied])

  const iconSize = compact ? "icon-xs" : "icon-sm"

  return (
    <MessageFooter
      className={cn(
        "gap-0.5 px-0",
        compact && "text-xs",
        compact &&
          !showStop &&
          "[@media(hover:hover)]:opacity-0 group-hover/answer:opacity-100 focus-within:opacity-100",
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size={compact ? iconSize : "sm"}
        className={cn(
          "text-muted-foreground",
          !compact &&
            "-ml-2 text-xs transition-colors duration-[120ms] motion-reduce:transition-none",
        )}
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
        {!compact && (copied ? "Copied" : "Copy")}
      </Button>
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
