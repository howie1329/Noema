import type { UIMessage } from "ai"

import { readProposeNoteEditPart } from "@/lib/note-edit-proposal"
import { cn } from "@workspace/ui/lib/utils"

import {
  NoteEditProposalCard,
  NoteEditProposalFailed,
  NoteEditProposalPending,
} from "@/components/shell/note-edit-proposal-card"

type AssistantMessageBodyProps = {
  parts: UIMessage["parts"]
  chatBusy: boolean
  compact?: boolean
  onExplain: (text: string) => void
}

export function AssistantMessageBody({
  parts,
  chatBusy,
  compact = false,
  onExplain,
}: AssistantMessageBodyProps) {
  const blocks = parts.flatMap((part, index) => {
    if (part.type === "text") {
      if (!part.text) return []
      return [
        <p
          key={`text-${index}`}
          className={cn(
            "whitespace-pre-wrap text-foreground/90",
            compact ? "text-[11px] leading-relaxed" : undefined,
          )}
        >
          {part.text}
        </p>,
      ]
    }
    const proposal = readProposeNoteEditPart(part, index)
    if (!proposal) return []
    if (proposal.kind === "pending") {
      return [<NoteEditProposalPending key={proposal.key} compact={compact} />]
    }
    if (proposal.kind === "failed") {
      return [<NoteEditProposalFailed key={proposal.key} compact={compact} />]
    }
    return [
      <NoteEditProposalCard
        key={proposal.key}
        proposalId={proposal.proposalId}
        chatBusy={chatBusy}
        compact={compact}
        onExplain={onExplain}
      />,
    ]
  })

  if (blocks.length === 0) {
    return <p className="text-foreground/90">…</p>
  }

  return <div className="flex flex-col gap-2">{blocks}</div>
}
