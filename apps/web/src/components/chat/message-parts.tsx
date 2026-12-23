import { LinkedText, isSourceTool, sourceKind } from "./chat-mentions"
import { MemoryReceipt } from "../shell/memory"
import type { Id } from "@convex/_generated/dataModel"
import type { UIMessage } from "ai"
import { FileText, Wrench } from "lucide-react"
import { Fragment, useEffect, useRef, useState } from "react"

import {
  Attachment,
  AttachmentContent,
  AttachmentMedia,
  AttachmentTitle,
} from "@workspace/ui/components/attachment"
import { BubbleContent } from "@workspace/ui/components/bubble"
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@workspace/ui/components/trace"
import { cn } from "@workspace/ui/lib/utils"

import { ChatMarkdown } from "./chat-markdown"
import { HighlightedCodeBlock } from "@/components/chat/highlighted-code-block"
import {
  NoteEditAppliedCard,
  NoteEditAppliedFailed,
  NoteEditAppliedPending,
} from "@/components/chat/note-edit-applied-card"
import {
  NoteEditProposalCard,
  NoteEditProposalFailed,
  NoteEditProposalPending,
} from "@/components/shell/note-edit-proposal-card"
import { isEditNoteTool, readEditNotePart } from "@/lib/ai-edit"
import { readProposeNoteEditPart } from "@/lib/note-edit-proposal"

type ChatSurface = "hero" | "thread" | "rail"

type MessagePartsRendererProps = {
  parts: UIMessage["parts"]
  role: UIMessage["role"]
  surface?: ChatSurface
  className?: string
  chatBusy?: boolean
  onExplain?: (text: string) => void
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

/** Multi-step stream delimiters from the AI SDK — not user-visible content. */
function isInternalStreamPart(part: UIMessage["parts"][number]): boolean {
  return typeof part.type === "string" && part.type.startsWith("step-")
}

function toolLabelFromType(type: string): string {
  const name = type.startsWith("tool-") ? type.slice(5) : type
  return name.replaceAll("_", " ")
}

function toolTraceStatus(
  state: unknown,
): "running" | "error" | "pending" | undefined {
  if (typeof state !== "string") return undefined
  if (state === "output-error") return "error"
  if (state === "input-streaming" || state === "input-available")
    return "running"
  if (state === "approval-requested" || state === "approval-responded") {
    return "pending"
  }
  return undefined
}

function formatToolDetail(part: Record<string, unknown>): string {
  if (part.type === "tool-search_workspace") {
    if (!isRecord(part.output)) return ""
    return typeof part.output.error === "string" ? part.output.error : ""
  }
  if (isSourceTool(part)) {
    if (!isRecord(part.output)) return ""
    if (typeof part.output.error === "string") return part.output.error
    return isRecord(part.output.source) ? String(part.output.source.title) : ""
  }
  if (part.output !== undefined) {
    if (typeof part.output === "string") return part.output
    try {
      return JSON.stringify(part.output, null, 2)
    } catch {
      return String(part.output)
    }
  }
  if (part.input !== undefined) {
    try {
      return JSON.stringify(part.input, null, 2)
    } catch {
      return String(part.input)
    }
  }
  if (typeof part.errorText === "string") return part.errorText
  return ""
}

function splitTextWithFences(text: string) {
  const segments: Array<
    | { kind: "text"; value: string }
    | { kind: "code"; lang: string; value: string }
  > = []
  const fence = /```(\w*)\n([\s\S]*?)```/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = fence.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: "text", value: text.slice(lastIndex, match.index) })
    }
    segments.push({
      kind: "code",
      lang: (match[1] || "").trim() || "text",
      value: match[2],
    })
    lastIndex = fence.lastIndex
  }

  if (lastIndex < text.length) {
    segments.push({ kind: "text", value: text.slice(lastIndex) })
  }

  if (segments.length === 0) {
    segments.push({ kind: "text", value: text })
  }

  return segments
}

function AssistantTextPart({
  text,
  surface,
}: {
  text: string
  surface: ChatSurface
}) {
  if (surface !== "rail") return <ChatMarkdown text={text} />
  const segments = splitTextWithFences(text)
  return (
    <div className="flex min-w-0 flex-col gap-3 text-[13px] leading-[21px]">
      {segments.map((segment, index) => {
        if (segment.kind === "code") {
          return (
            <HighlightedCodeBlock
              key={`code-${index}`}
              code={segment.value}
              language={segment.lang}
            />
          )
        }
        const trimmed = segment.value.trim()
        if (!trimmed) return null
        return (
          <p
            key={`text-${index}`}
            className="whitespace-pre-wrap text-pretty text-foreground/90"
          >
            {segment.value}
          </p>
        )
      })}
    </div>
  )
}

function UserTextPart({ text }: { text: string }) {
  return (
    <BubbleContent className="whitespace-pre-wrap text-sm">
      <LinkedText text={text}/>
    </BubbleContent>
  )
}

function FilePart({
  part,
}: {
  part: Extract<UIMessage["parts"][number], { type: "file" }>
}) {
  const name =
    "filename" in part && typeof part.filename === "string"
      ? part.filename
      : "mediaType" in part && typeof part.mediaType === "string"
        ? part.mediaType
        : "Attachment"

  return (
    <Attachment size="sm">
      <AttachmentMedia>
        <FileText />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>{name}</AttachmentTitle>
      </AttachmentContent>
    </Attachment>
  )
}

function toolStepTitle(
  type: string,
  phase: "running" | "error" | "done",
): string {
  if (type === "tool-search_workspace") {
    if (phase === "running") return "Searching workspace"
    if (phase === "error") return "Search unavailable"
    return "Searched workspace"
  }
  const kind = sourceKind(type)
  if (kind === "folder") {
    if (phase === "running") return "Listing folder"
    if (phase === "error") return "Folder unavailable"
    return "Listed folder"
  }
  if (kind === "chat") {
    if (phase === "running") return "Reading chat"
    if (phase === "error") return "Chat unavailable"
    return "Read chat"
  }
  if (kind === "note") {
    if (phase === "running") return "Reading the note"
    if (phase === "error") return "Failed to read the note"
    return "Read the note"
  }
  const label = toolLabelFromType(type)
  if (phase === "running") return `Using ${label}`
  if (phase === "error") return `Failed to use ${label}`
  return `Used ${label}`
}

function deriveTaskStatus(
  tools: Record<string, unknown>[],
): "running" | "error" | undefined {
  if (tools.some((part) => toolTraceStatus(part.state) === "error")) {
    return "error"
  }
  if (
    tools.some((part) => {
      const status = toolTraceStatus(part.state)
      return status === "running" || status === "pending"
    })
  ) {
    return "running"
  }
  return undefined
}

function deriveTaskTitle(tools: Record<string, unknown>[]): string {
  if (tools.length === 0) return "Working…"

  const errorTool = tools.find(
    (part) => toolTraceStatus(part.state) === "error",
  )
  if (errorTool && typeof errorTool.type === "string") {
    return toolStepTitle(errorTool.type, "error")
  }

  const activeTool = tools.find((part) => {
    const status = toolTraceStatus(part.state)
    return status === "running" || status === "pending"
  })
  if (activeTool && typeof activeTool.type === "string") {
    return toolStepTitle(activeTool.type, "running")
  }

  const last = tools[tools.length - 1]
  const lastType = typeof last.type === "string" ? last.type : "tool"
  return toolStepTitle(lastType, "done")
}

function ToolTaskStep({ part }: { part: Record<string, unknown> }) {
  const type = typeof part.type === "string" ? part.type : "tool"
  const label = toolLabelFromType(type)
  const status = toolTraceStatus(part.state)
  const detail = formatToolDetail(part)
  const hasDetail = detail.trim().length > 0
  const stepKey =
    typeof part.toolCallId === "string" ? part.toolCallId : `${type}-${label}`

  if (hasDetail) {
    return (
      <TraceCollapsible key={stepKey} defaultOpen={status === "error"}>
        <TraceCollapsibleTrigger>
          <TraceLine status={status}>
            <TraceIcon>
              <Wrench className="size-3.5" />
            </TraceIcon>
            <TraceTitle className="capitalize">{label}</TraceTitle>
            {status === "running" ? (
              <TraceDescription>Running…</TraceDescription>
            ) : null}
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <pre className="max-h-48 overflow-auto whitespace-pre-wrap font-mono text-xs">
            {detail}
          </pre>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    )
  }

  return (
    <TraceLine key={stepKey} status={status}>
      <TraceIcon>
        <Wrench className="size-3.5" />
      </TraceIcon>
      <TraceTitle className="capitalize">{label}</TraceTitle>
      {status === "running" ? (
        <TraceDescription>Running…</TraceDescription>
      ) : null}
    </TraceLine>
  )
}

function ToolTask({ tools }: { tools: Record<string, unknown>[] }) {
  const taskStatus = deriveTaskStatus(tools)
  const title = taskStatus
    ? deriveTaskTitle(tools)
    : tools.length + " completed " + (tools.length === 1 ? "action" : "actions")
  const active = taskStatus === "running" || taskStatus === "error"
  const [open, setOpen] = useState(active)
  const wasActiveRef = useRef(active)

  useEffect(() => {
    if (active) {
      setOpen(true)
    } else if (wasActiveRef.current) {
      setOpen(false)
    }
    wasActiveRef.current = active
  }, [active])

  if (tools.length === 0) return null

  return (
    <Trace>
      <TraceCollapsible open={open} onOpenChange={setOpen}>
        <TraceCollapsibleTrigger>
          <TraceLine status={taskStatus}>
            <TraceTitle>{title}</TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <Trace>
            {tools.map((part) => (
              <ToolTaskStep
                key={String(part.toolCallId ?? part.type)}
                part={part}
              />
            ))}
          </Trace>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}

type PartBlock =
  | { kind: "single"; index: number; part: UIMessage["parts"][number] }
  | { kind: "tools"; key: string; tools: Record<string, unknown>[] }

function partitionToolTaskBlocks(parts: UIMessage["parts"]): PartBlock[] {
  const blocks: PartBlock[] = []
  let index = 0

  while (index < parts.length) {
    const part = parts[index]

    if (isInternalStreamPart(part)) {
      index += 1
      continue
    }

    if (
      isRecord(part) &&
      typeof part.type === "string" &&
      part.type.startsWith("source-")
    ) {
      index += 1
      continue
    }

    if (
      isRecord(part) &&
      (part.type === "tool-memory" ||
        part.type === "tool-proposeNoteEdit" ||
        isEditNoteTool(part.type))
    ) {
      blocks.push({ kind: "single", index, part })
      index += 1
      continue
    }

    if (
      isRecord(part) &&
      typeof part.type === "string" &&
      part.type.startsWith("tool-")
    ) {
      const tools: Record<string, unknown>[] = []
      while (index < parts.length) {
        const candidate = parts[index]
        if (isInternalStreamPart(candidate)) {
          index += 1
          continue
        }
        if (
          !isRecord(candidate) ||
          typeof candidate.type !== "string" ||
          candidate.type === "tool-memory" ||
          isEditNoteTool(candidate.type) ||
          candidate.type === "tool-proposeNoteEdit" ||
          !candidate.type.startsWith("tool-")
        ) {
          break
        }
        tools.push(candidate)
        index += 1
      }
      const key =
        tools
          .map((tool) =>
            typeof tool.toolCallId === "string" ? tool.toolCallId : "",
          )
          .filter((id) => id.length > 0)
          .join("-") || `tools-${index}`
      blocks.push({ kind: "tools", key, tools })
      continue
    }

    blocks.push({ kind: "single", index, part })
    index += 1
  }

  return blocks
}

function renderEditPart(
  part: UIMessage["parts"][number],
  index: number,
  surface: ChatSurface,
) {
  const edit = readEditNotePart(part, index)
  if (!edit) return null
  const compact = surface === "rail"
  if (edit.kind === "pending") {
    return <NoteEditAppliedPending key={edit.key} compact={compact} />
  }
  if (edit.kind === "failed") {
    return <NoteEditAppliedFailed key={edit.key} compact={compact} />
  }
  return (
    <NoteEditAppliedCard
      key={edit.key}
      editId={edit.editId}
      compact={compact}
    />
  )
}

function renderProposalPart(
  part: UIMessage["parts"][number],
  index: number,
  surface: ChatSurface,
  chatBusy: boolean,
  onExplain: (text: string) => void,
) {
  const proposal = readProposeNoteEditPart(part, index)
  if (!proposal) return null
  const compact = surface === "rail"
  if (proposal.kind === "pending") {
    return <NoteEditProposalPending key={proposal.key} compact={compact} />
  }
  if (proposal.kind === "failed") {
    return <NoteEditProposalFailed key={proposal.key} compact={compact} />
  }
  return (
    <NoteEditProposalCard
      key={proposal.key}
      proposalId={proposal.proposalId}
      chatBusy={chatBusy}
      compact={compact}
      onExplain={onExplain}
    />
  )
}

function renderSinglePart(
  part: UIMessage["parts"][number],
  index: number,
  role: UIMessage["role"],
  surface: ChatSurface,
  chatBusy: boolean,
  onExplain?: (text: string) => void,
) {
  if (part.type === "tool-memory") {
    if (part.state !== "output-available" || !isRecord(part.output)) return null
    const { changeId, projectId, action } = part.output
    if (
      typeof changeId !== "string" ||
      (projectId !== null && typeof projectId !== "string") ||
      typeof action !== "string"
    )
      return null
    return (
      <MemoryReceipt
        key={changeId}
        changeId={changeId as Id<"memoryChanges">}
        projectId={projectId as Id<"projects"> | null}
        action={action}
      />
    )
  }
  const edit = renderEditPart(part, index, surface)
  if (edit) return edit

  const proposal = renderProposalPart(
    part,
    index,
    surface,
    chatBusy,
    onExplain ?? (() => undefined),
  )
  if (proposal) return proposal

  if (part.type === "text") {
    if (role === "user") {
      return <UserTextPart key={index} text={part.text} />
    }
    return <AssistantTextPart key={index} text={part.text} surface={surface} />
  }

  if (part.type === "file") {
    return <FilePart key={index} part={part} />
  }

  if (isRecord(part) && part.type === "reasoning") {
    return <ReasoningPart key={index} part={part} />
  }

  if (isInternalStreamPart(part)) {
    return null
  }

  return <FallbackPart key={index} part={part} />
}

function ReasoningPart({ part }: { part: Record<string, unknown> }) {
  const text =
    typeof part.text === "string"
      ? part.text
      : typeof part.reasoning === "string"
        ? part.reasoning
        : ""

  if (!text.trim()) return null

  return (
    <Trace>
      <TraceCollapsible defaultOpen={false}>
        <TraceCollapsibleTrigger>
          <TraceLine>
            <TraceTitle>Reasoning</TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <p className="whitespace-pre-wrap text-xs">{text}</p>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}

function SourcesPart({ parts }: { parts: Record<string, unknown>[] }) {
  const urls = parts
    .map((part) => {
      if (part.type === "source-url" && typeof part.url === "string") {
        return part.url
      }
      if (part.type === "source-document" && typeof part.title === "string") {
        return part.title
      }
      return null
    })
    .filter((value): value is string => Boolean(value))

  if (urls.length === 0) return null

  return (
    <Trace>
      <TraceCollapsible defaultOpen={false}>
        <TraceCollapsibleTrigger>
          <TraceLine>
            <TraceTitle>Sources</TraceTitle>
            <TraceDescription>{urls.length}</TraceDescription>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <ul className="list-disc space-y-1 pl-4 text-xs">
            {urls.map((item, index) => (
              <li key={`${item}-${index}`} className="truncate">
                {item.startsWith("http") ? (
                  <a
                    href={item}
                    className="text-foreground underline-offset-2 hover:underline"
                    target="_blank"
                    rel="noreferrer"
                  >
                    {item}
                  </a>
                ) : (
                  item
                )}
              </li>
            ))}
          </ul>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}

function FallbackPart({ part }: { part: unknown }) {
  if (!isRecord(part)) return null
  const snippet =
    typeof part.text === "string"
      ? part.text
      : typeof part.type === "string"
        ? `[${part.type}]`
        : ""
  if (!snippet) return null
  return (
    <p className="text-xs text-muted-foreground whitespace-pre-wrap">
      {snippet}
    </p>
  )
}

export function MessagePartsRenderer({
  parts,
  role,
  surface = "thread",
  className,
  chatBusy = false,
  onExplain,
}: MessagePartsRendererProps) {
  const sourceParts = parts.filter(
    (part) => isRecord(part) && String(part.type).startsWith("source-"),
  ) as Record<string, unknown>[]

  const rendered =
    role === "user"
      ? parts.map((part, index) => {
          if (
            isRecord(part) &&
            typeof part.type === "string" &&
            part.type.startsWith("source-")
          ) {
            return null
          }
          if (isInternalStreamPart(part)) {
            return null
          }
          return renderSinglePart(
            part,
            index,
            role,
            surface,
            chatBusy,
            onExplain,
          )
        })
      : partitionToolTaskBlocks(parts).map((block) => {
          if (block.kind === "tools") {
            return <ToolTask key={block.key} tools={block.tools} />
          }
          return renderSinglePart(
            block.part,
            block.index,
            role,
            surface,
            chatBusy,
            onExplain,
          )
        })

  const hasVisible = rendered.some((node) => node !== null)

  if (role === "user") {
    // Bubble variant styles target direct children with data-slot=bubble-content.
    return <Fragment>{rendered}</Fragment>
  }

  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      {rendered}
      {sourceParts.length > 0 ? <SourcesPart parts={sourceParts} /> : null}
      {!hasVisible ? (
        <BubbleContent className="text-muted-foreground">…</BubbleContent>
      ) : null}
    </div>
  )
}
