import { v } from "convex/values"

import type { Doc } from "./_generated/dataModel"
import type { MutationCtx, QueryCtx } from "./_generated/server"
import { mutation, query } from "./_generated/server"
import {
  NOTE_EDIT_REASON_MAX,
  applyNoteSpan,
  type NoteSpanError,
} from "./lib/apply_note_span"
import { getCurrentUserIfExists, requireCurrentUser } from "./lib/auth"
import { buildNoteFields } from "./lib/note_properties"

const proposalStatus = v.union(
  v.literal("pending"),
  v.literal("proposed"),
  v.literal("accepted"),
  v.literal("rejected"),
  v.literal("stale"),
  v.literal("failed"),
  v.literal("dismissed"),
)

const proposalOrigin = v.union(v.literal("chat"), v.literal("note"))

const spanError = v.union(
  v.literal("missing"),
  v.literal("ambiguous"),
  v.literal("empty"),
  v.literal("too_long"),
  v.literal("no_note"),
  v.literal("closed"),
)

const proposalDoc = v.object({
  _id: v.id("noteEditProposals"),
  _creationTime: v.number(),
  userId: v.id("users"),
  noteId: v.id("notes"),
  chatId: v.optional(v.id("chats")),
  messageUiId: v.optional(v.string()),
  toolCallId: v.optional(v.string()),
  origin: v.optional(proposalOrigin),
  requestText: v.optional(v.string()),
  anchorSnippet: v.optional(v.string()),
  oldText: v.optional(v.string()),
  newText: v.optional(v.string()),
  reason: v.optional(v.string()),
  status: proposalStatus,
  aiEditId: v.optional(v.id("aiEdits")),
  updatedAt: v.number(),
})

const createResult = v.union(
  v.object({
    ok: v.literal(true),
    proposalId: v.id("noteEditProposals"),
  }),
  v.object({
    ok: v.literal(false),
    error: spanError,
  }),
)

async function requireOwnedChat(
  ctx: QueryCtx | MutationCtx,
  chatId: Doc<"chats">["_id"],
  userId: Doc<"users">["_id"],
): Promise<Doc<"chats">> {
  const chat = await ctx.db.get("chats", chatId)
  if (!chat || chat.userId !== userId) {
    throw new Error("Chat not found")
  }
  return chat
}

async function requireOwnedNote(
  ctx: QueryCtx | MutationCtx,
  noteId: Doc<"notes">["_id"],
  userId: Doc<"users">["_id"],
): Promise<Doc<"notes">> {
  const note = await ctx.db.get("notes", noteId)
  if (!note || note.userId !== userId) {
    throw new Error("Note not found")
  }
  return note
}

async function requireOwnedProposal(
  ctx: QueryCtx | MutationCtx,
  proposalId: Doc<"noteEditProposals">["_id"],
  userId: Doc<"users">["_id"],
): Promise<Doc<"noteEditProposals">> {
  const proposal = await ctx.db.get("noteEditProposals", proposalId)
  if (!proposal || proposal.userId !== userId) {
    throw new Error("Proposal not found")
  }
  return proposal
}

type ProposalStatus =
  | "pending"
  | "proposed"
  | "accepted"
  | "rejected"
  | "stale"
  | "failed"
  | "dismissed"

const OPEN_NOTE_ASK_STATUSES = new Set<ProposalStatus>([
  "pending",
  "proposed",
  "failed",
  "stale",
])

const REQUEST_TEXT_MAX = 4_000
const ANCHOR_SNIPPET_MAX = 500

function spanFailure(status: NoteSpanError | "no_note" | "closed"): {
  ok: false
  error: NoteSpanError | "no_note" | "closed"
} {
  return { ok: false as const, error: status }
}

function proposalResult(status: ProposalStatus): { status: ProposalStatus } {
  return { status }
}

export const create = mutation({
  args: {
    chatId: v.id("chats"),
    messageUiId: v.string(),
    toolCallId: v.string(),
    oldText: v.string(),
    newText: v.string(),
    reason: v.string(),
  },
  returns: createResult,
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const existing = await ctx.db
      .query("noteEditProposals")
      .withIndex("by_toolCallId", (q) => q.eq("toolCallId", args.toolCallId))
      .unique()
    if (existing) {
      if (existing.userId !== user._id) {
        throw new Error("Proposal not found")
      }
      return { ok: true as const, proposalId: existing._id }
    }

    const chat = await requireOwnedChat(ctx, args.chatId, user._id)
    if (!chat.noteId) {
      return spanFailure("no_note")
    }
    const note = await requireOwnedNote(ctx, chat.noteId, user._id)
    if (args.reason.length > NOTE_EDIT_REASON_MAX) {
      return spanFailure("too_long")
    }
    const applied = applyNoteSpan(note.body, args.oldText, args.newText)
    if (applied.status !== "applied") {
      return spanFailure(applied.status)
    }

    const proposalId = await ctx.db.insert("noteEditProposals", {
      userId: user._id,
      noteId: chat.noteId,
      chatId: args.chatId,
      messageUiId: args.messageUiId,
      toolCallId: args.toolCallId,
      origin: "chat",
      oldText: args.oldText,
      newText: args.newText,
      reason: args.reason,
      status: "proposed",
      updatedAt: Date.now(),
    })
    return { ok: true as const, proposalId }
  },
})

export const get = query({
  args: { proposalId: v.id("noteEditProposals") },
  returns: v.union(proposalDoc, v.null()),
  handler: async (ctx, args) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) {
      return null
    }
    const proposal = await ctx.db.get("noteEditProposals", args.proposalId)
    if (!proposal || proposal.userId !== user._id) {
      return null
    }
    return proposal
  },
})

export const accept = mutation({
  args: { proposalId: v.id("noteEditProposals") },
  returns: v.object({ status: proposalStatus }),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const proposal = await requireOwnedProposal(ctx, args.proposalId, user._id)
    if (proposal.status !== "proposed") {
      return proposalResult(proposal.status)
    }

    const note = await requireOwnedNote(ctx, proposal.noteId, user._id)
    const applied = applyNoteSpan(
      note.body,
      proposal.oldText ?? "",
      proposal.newText ?? "",
    )
    const now = Date.now()
    if (applied.status !== "applied") {
      await ctx.db.patch(proposal._id, { status: "stale", updatedAt: now })
      return proposalResult("stale")
    }

    const fields = buildNoteFields(note, { body: applied.body, updatedAt: now })
    await ctx.db.replace(note._id, fields)
    await ctx.db.patch(proposal._id, { status: "accepted", updatedAt: now })
    return proposalResult("accepted")
  },
})

export const reject = mutation({
  args: { proposalId: v.id("noteEditProposals") },
  returns: v.object({ status: proposalStatus }),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const proposal = await requireOwnedProposal(ctx, args.proposalId, user._id)
    if (proposal.status !== "proposed") {
      return proposalResult(proposal.status)
    }
    await ctx.db.patch(proposal._id, {
      status: "rejected",
      updatedAt: Date.now(),
    })
    return proposalResult("rejected")
  },
})

export const beginNoteAsk = mutation({
  args: {
    noteId: v.id("notes"),
    requestText: v.string(),
    anchorSnippet: v.string(),
  },
  returns: v.id("noteEditProposals"),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    await requireOwnedNote(ctx, args.noteId, user._id)
    const requestText = args.requestText.trim()
    if (!requestText) {
      throw new Error("Request is empty")
    }
    return await ctx.db.insert("noteEditProposals", {
      userId: user._id,
      noteId: args.noteId,
      origin: "note",
      requestText: requestText.slice(0, REQUEST_TEXT_MAX),
      anchorSnippet: args.anchorSnippet.trim().slice(0, ANCHOR_SNIPPET_MAX),
      status: "pending",
      updatedAt: Date.now(),
    })
  },
})

export const fill = mutation({
  args: {
    proposalId: v.id("noteEditProposals"),
    oldText: v.string(),
    newText: v.string(),
    reason: v.string(),
  },
  returns: createResult,
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const proposal = await requireOwnedProposal(ctx, args.proposalId, user._id)
    if (proposal.status === "proposed") {
      return { ok: true as const, proposalId: proposal._id }
    }
    if (proposal.status !== "pending") {
      return spanFailure("closed")
    }
    if (args.reason.length > NOTE_EDIT_REASON_MAX) {
      return spanFailure("too_long")
    }
    const note = await requireOwnedNote(ctx, proposal.noteId, user._id)
    const applied = applyNoteSpan(note.body, args.oldText, args.newText)
    if (applied.status !== "applied") {
      return spanFailure(applied.status)
    }
    await ctx.db.patch(proposal._id, {
      oldText: args.oldText,
      newText: args.newText,
      reason: args.reason,
      status: "proposed",
      updatedAt: Date.now(),
    })
    return { ok: true as const, proposalId: proposal._id }
  },
})

export const fail = mutation({
  args: { proposalId: v.id("noteEditProposals") },
  returns: v.object({ status: proposalStatus }),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const proposal = await requireOwnedProposal(ctx, args.proposalId, user._id)
    if (proposal.status !== "pending") {
      return proposalResult(proposal.status)
    }
    await ctx.db.patch(proposal._id, {
      status: "failed",
      updatedAt: Date.now(),
    })
    return proposalResult("failed")
  },
})

export const dismiss = mutation({
  args: { proposalId: v.id("noteEditProposals") },
  returns: v.object({ status: proposalStatus }),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const proposal = await requireOwnedProposal(ctx, args.proposalId, user._id)
    if (proposal.status === "proposed") {
      await ctx.db.patch(proposal._id, {
        status: "rejected",
        updatedAt: Date.now(),
      })
      return proposalResult("rejected")
    }
    if (
      proposal.status === "pending" ||
      proposal.status === "failed" ||
      proposal.status === "stale"
    ) {
      await ctx.db.patch(proposal._id, {
        status: "dismissed",
        updatedAt: Date.now(),
      })
      return proposalResult("dismissed")
    }
    return proposalResult(proposal.status)
  },
})

export const attachAiEdit = mutation({
  args: {
    proposalId: v.id("noteEditProposals"),
    editId: v.id("aiEdits"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const proposal = await requireOwnedProposal(ctx, args.proposalId, user._id)
    const edit = await ctx.db.get("aiEdits", args.editId)
    if (!edit || edit.userId !== user._id || edit.noteId !== proposal.noteId) {
      throw new Error("Edit not found")
    }
    await ctx.db.patch(proposal._id, {
      aiEditId: args.editId,
      updatedAt: Date.now(),
    })
    return null
  },
})

export const listOpenByNote = query({
  args: { noteId: v.id("notes") },
  returns: v.array(proposalDoc),
  handler: async (ctx, args) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) {
      return []
    }
    const note = await ctx.db.get("notes", args.noteId)
    if (!note || note.userId !== user._id) {
      return []
    }
    const rows = await ctx.db
      .query("noteEditProposals")
      .withIndex("by_noteId_and_updatedAt", (q) => q.eq("noteId", args.noteId))
      .order("desc")
      .take(50)
    return rows.filter(
      (row) => row.origin === "note" && OPEN_NOTE_ASK_STATUSES.has(row.status),
    )
  },
})
