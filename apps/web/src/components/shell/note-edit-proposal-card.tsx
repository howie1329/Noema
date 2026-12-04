import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { useMutation, useQuery } from "convex/react"
import { useState } from "react"

import { Button } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"

import { explainProposalPrompt } from "@/lib/note-edit-proposal"
import { flushOpenNoteEditor } from "@/lib/open-note-editor"
import { toastConvexError } from "@/lib/toast-convex-error"

type NoteEditProposalCardProps = {
  proposalId: Id<"noteEditProposals">
  chatBusy: boolean
  onExplain: (text: string) => void
}

function SpanPreview({
  label,
  text,
  emptyLabel,
}: {
  label: string
  text: string
  emptyLabel: string
}) {
  return (
    <div className="space-y-1">
      <p className="text-[10px] font-medium tracking-wide text-violet-700/80 uppercase dark:text-violet-300/80">
        {label}
      </p>
      <pre className="max-h-36 overflow-auto rounded-md bg-background/70 px-2 py-1.5 font-sans text-[11px] leading-relaxed whitespace-pre-wrap text-foreground/90">
        {text.length === 0 ? emptyLabel : text}
      </pre>
    </div>
  )
}

export function NoteEditProposalPending({ compact = false }: { compact?: boolean }) {
  return (
    <p
      className={cn(
        "rounded-lg border border-violet-300/70 bg-violet-50/80 px-2.5 py-2 text-violet-800 dark:border-violet-400/30 dark:bg-violet-400/10 dark:text-violet-200",
        compact ? "text-[11px]" : "text-xs",
      )}
    >
      Proposing an edit…
    </p>
  )
}

export function NoteEditProposalFailed({ compact = false }: { compact?: boolean }) {
  return (
    <p
      className={cn(
        "rounded-lg border border-violet-300/70 bg-violet-50/80 px-2.5 py-2 text-violet-800 dark:border-violet-400/30 dark:bg-violet-400/10 dark:text-violet-200",
        compact ? "text-[11px]" : "text-xs",
      )}
    >
      That edit didn&apos;t match the note.
    </p>
  )
}

export function NoteEditProposalCard({
  proposalId,
  chatBusy,
  onExplain,
  compact = false,
}: NoteEditProposalCardProps & { compact?: boolean }) {
  const proposal = useQuery(api.noteEditProposals.get, { proposalId })
  const acceptProposal = useMutation(api.noteEditProposals.accept)
  const rejectProposal = useMutation(api.noteEditProposals.reject)
  const [pending, setPending] = useState<"accept" | "reject" | null>(null)
  const locked = chatBusy || pending !== null

  if (proposal === undefined) {
    return <NoteEditProposalPending compact={compact} />
  }
  if (proposal === null) {
    return (
      <p className={cn("text-muted-foreground", compact ? "text-[11px]" : "text-xs")}>
        This edit isn&apos;t available.
      </p>
    )
  }
  if (proposal.status === "pending") {
    return <NoteEditProposalPending compact={compact} />
  }
  if (proposal.status === "failed") {
    return <NoteEditProposalFailed compact={compact} />
  }
  if (proposal.status === "dismissed") {
    return null
  }

  const oldText = proposal.oldText ?? ""
  const newText = proposal.newText ?? ""
  const reason = proposal.reason ?? ""
  const canReview = proposal.status === "proposed"
  const canExplain = proposal.status === "proposed" || proposal.status === "stale"

  const onAccept = async () => {
    if (!canReview || locked) return
    setPending("accept")
    try {
      await flushOpenNoteEditor(proposal.noteId)
      await acceptProposal({ proposalId: proposal._id })
    } catch (error) {
      toastConvexError("Couldn't accept the edit", error)
    } finally {
      setPending(null)
    }
  }

  const onReject = async () => {
    if (!canReview || locked) return
    setPending("reject")
    try {
      await rejectProposal({ proposalId: proposal._id })
    } catch (error) {
      toastConvexError("Couldn't reject the edit", error)
    } finally {
      setPending(null)
    }
  }

  return (
    <section
      aria-label="Proposed note edit"
      className={cn(
        "space-y-2 rounded-lg border border-violet-300/70 bg-violet-50/80 px-2.5 py-2 text-foreground dark:border-violet-400/30 dark:bg-violet-400/10",
        compact ? "text-[11px]" : "text-xs",
      )}
    >
      <p className="leading-relaxed text-violet-950 dark:text-violet-50">{reason}</p>
      <SpanPreview label="Before" text={oldText} emptyLabel="End of the note" />
      <SpanPreview label="After" text={newText} emptyLabel="Remove this span" />
      {proposal.status === "accepted" ? (
        <p className="text-violet-800 dark:text-violet-200">Accepted</p>
      ) : null}
      {proposal.status === "rejected" ? (
        <p className="text-muted-foreground">Rejected</p>
      ) : null}
      {proposal.status === "stale" ? (
        <p className="text-violet-800 dark:text-violet-200">
          The note changed, so this edit no longer matches.
        </p>
      ) : null}
      {canReview || canExplain ? (
        <div className="flex flex-wrap gap-1.5">
          {canReview ? (
            <>
              <Button
                type="button"
                size="xs"
                disabled={locked}
                className="bg-violet-600 text-white hover:bg-violet-600/90"
                onClick={() => void onAccept()}
              >
                Accept
              </Button>
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={locked}
                onClick={() => void onReject()}
              >
                Reject
              </Button>
            </>
          ) : null}
          {canExplain ? (
            <Button
              type="button"
              size="xs"
              variant="ghost"
              disabled={locked}
              onClick={() =>
                onExplain(
                  explainProposalPrompt({
                    reason,
                    oldText,
                    newText,
                  }),
                )
              }
            >
              Explain
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
