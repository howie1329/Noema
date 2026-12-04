import type { Id } from "@convex/_generated/dataModel"
import type { UIMessage } from "ai"

export const PROPOSE_NOTE_EDIT_TOOL = "tool-proposeNoteEdit"

export type ProposeNoteEditView =
  | { kind: "pending"; key: string }
  | { kind: "failed"; key: string }
  | { kind: "proposal"; key: string; proposalId: Id<"noteEditProposals"> }

type ToolLikePart = {
  type: string
  state?: string
  toolCallId?: string
  output?: unknown
}

function asToolLikePart(part: UIMessage["parts"][number]): ToolLikePart {
  return part
}

function proposalIdFromOutput(output: unknown): string | null {
  if (typeof output !== "object" || output === null) return null
  if (!("ok" in output) || output.ok !== true) return null
  if (!("proposalId" in output) || typeof output.proposalId !== "string") {
    return null
  }
  return output.proposalId
}

export function readProposeNoteEditPart(
  part: UIMessage["parts"][number],
  index: number,
): ProposeNoteEditView | null {
  const toolPart = asToolLikePart(part)
  if (toolPart.type !== PROPOSE_NOTE_EDIT_TOOL) return null
  const key = toolPart.toolCallId ?? `propose-${index}`
  if (
    toolPart.state === "input-streaming" ||
    toolPart.state === "input-available" ||
    toolPart.state === undefined
  ) {
    return { kind: "pending", key }
  }
  if (toolPart.state === "output-error") {
    return { kind: "failed", key }
  }
  if (toolPart.state !== "output-available") {
    return { kind: "pending", key }
  }
  const proposalId = proposalIdFromOutput(toolPart.output)
  if (!proposalId) {
    return { kind: "failed", key }
  }
  return {
    kind: "proposal",
    key,
    proposalId: proposalId as Id<"noteEditProposals">,
  }
}

export function explainProposalPrompt(proposal: {
  reason: string
  oldText: string
  newText: string
}): string {
  const before = proposal.oldText.length === 0 ? "(end of note)" : proposal.oldText
  const after = proposal.newText.length === 0 ? "(remove this span)" : proposal.newText
  return [
    "Explain this proposed edit. Do not change the note and do not call proposeNoteEdit.",
    "",
    `Reason: ${proposal.reason}`,
    "",
    "Before:",
    before,
    "",
    "After:",
    after,
  ].join("\n")
}
