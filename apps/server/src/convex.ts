import { ConvexHttpClient } from "convex/browser"
import { makeFunctionReference } from "convex/server"

export type ChatDoc = {
  _id: string
  userId: string
  title: string
  pinned: boolean
  modelId: string
  noteId?: string
  projectId?: string
  updatedAt: number
}

export type ProjectDoc = {
  _id: string
  userId: string
  name: string
  instructions?: string
  archived: boolean
  updatedAt: number
}

export type NoteDoc = {
  _id: string
  userId: string
  title: string
  body: string
  updatedAt: number
}

export type MessageDoc = {
  _id: string
  chatId: string
  userId: string
  uiId: string
  role: "system" | "user" | "assistant"
  parts: unknown[]
  metadata?: unknown
  status: "streaming" | "done" | "error"
  modelId?: string
  errorText?: string
  updatedAt: number
}

const getChat = makeFunctionReference<
  "query",
  { chatId: string },
  ChatDoc | null
>("chats:get")

const getNote = makeFunctionReference<
  "query",
  { noteId: string },
  NoteDoc | null
>("notes:get")

const getProject = makeFunctionReference<
  "query",
  { projectId: string },
  ProjectDoc | null
>("projects:get")

const listMessages = makeFunctionReference<
  "query",
  { chatId: string; limit?: number },
  MessageDoc[]
>("messages:listByChat")

const upsertMessage = makeFunctionReference<
  "mutation",
  {
    chatId: string
    uiId: string
    role: "system" | "user" | "assistant"
    parts: unknown[]
    metadata?: unknown
    status: "streaming" | "done" | "error"
    modelId?: string
    errorText?: string
  },
  string
>("messages:upsert")

const updateChat = makeFunctionReference<
  "mutation",
  { chatId: string; title?: string },
  null
>("chats:update")

const updateMessageByUiId = makeFunctionReference<
  "mutation",
  {
    chatId: string
    uiId: string
    parts?: unknown[]
    metadata?: unknown
    status?: "streaming" | "done" | "error"
    modelId?: string
    errorText?: string
  },
  null
>("messages:updateByUiId")

export function createAuthedConvexClient(convexUrl: string, token: string) {
  const client = new ConvexHttpClient(convexUrl)
  client.setAuth(token)
  return client
}

export async function loadChat(
  client: ConvexHttpClient,
  chatId: string,
): Promise<ChatDoc | null> {
  return await client.query(getChat, { chatId })
}

export async function loadNote(
  client: ConvexHttpClient,
  noteId: string,
): Promise<NoteDoc | null> {
  return await client.query(getNote, { noteId })
}

export async function loadProject(
  client: ConvexHttpClient,
  projectId: string,
): Promise<ProjectDoc | null> {
  return await client.query(getProject, { projectId })
}

export async function loadMessages(
  client: ConvexHttpClient,
  chatId: string,
): Promise<MessageDoc[]> {
  return await client.query(listMessages, { chatId, limit: 200 })
}

export async function upsertChatMessage(
  client: ConvexHttpClient,
  args: {
    chatId: string
    uiId: string
    role: "system" | "user" | "assistant"
    parts: unknown[]
    metadata?: unknown
    status: "streaming" | "done" | "error"
    modelId?: string
    errorText?: string
  },
): Promise<string> {
  return await client.mutation(upsertMessage, args)
}

export async function patchChatMessage(
  client: ConvexHttpClient,
  args: {
    chatId: string
    uiId: string
    parts?: unknown[]
    metadata?: unknown
    status?: "streaming" | "done" | "error"
    modelId?: string
    errorText?: string
  },
): Promise<null> {
  return await client.mutation(updateMessageByUiId, args)
}

export type CreateNoteEditProposalResult =
  | { ok: true; proposalId: string }
  | {
      ok: false
      error:
        "missing" | "ambiguous" | "empty" | "too_long" | "no_note" | "closed"
    }

export type NoteEditProposalDoc = {
  _id: string
  noteId: string
  origin?: "chat" | "note"
  requestText?: string
  anchorSnippet?: string
  status: string
  aiEditId?: string
}

const createNoteEditProposalRef = makeFunctionReference<
  "mutation",
  {
    chatId: string
    messageUiId: string
    toolCallId: string
    oldText: string
    newText: string
    reason: string
  },
  CreateNoteEditProposalResult
>("noteEditProposals:create")

const getNoteEditProposalRef = makeFunctionReference<
  "query",
  { proposalId: string },
  NoteEditProposalDoc | null
>("noteEditProposals:get")

const fillNoteAskRef = makeFunctionReference<
  "mutation",
  {
    proposalId: string
    oldText: string
    newText: string
    reason: string
  },
  CreateNoteEditProposalResult
>("noteEditProposals:fill")

const failNoteAskRef = makeFunctionReference<
  "mutation",
  { proposalId: string },
  { status: string }
>("noteEditProposals:fail")

export async function loadNoteEditProposal(
  client: ConvexHttpClient,
  proposalId: string,
): Promise<NoteEditProposalDoc | null> {
  return await client.query(getNoteEditProposalRef, { proposalId })
}

export async function fillNoteAsk(
  client: ConvexHttpClient,
  args: {
    proposalId: string
    oldText: string
    newText: string
    reason: string
  },
): Promise<CreateNoteEditProposalResult> {
  return await client.mutation(fillNoteAskRef, args)
}

export async function failNoteAsk(
  client: ConvexHttpClient,
  proposalId: string,
): Promise<{ status: string }> {
  return await client.mutation(failNoteAskRef, { proposalId })
}

export type AiEditSpan = {
  oldMarkdown: string
  newMarkdown: string
}

export type CreateAiEditResult =
  | { ok: true; editId: string; edits: AiEditSpan[]; reason: string }
  | {
      ok: false
      error:
        "missing" | "ambiguous" | "empty" | "too_long" | "too_many" | "no_note"
    }

const createAiEditRef = makeFunctionReference<
  "mutation",
  {
    noteId: string
    chatId?: string
    origin: "chat" | "inline"
    edits: AiEditSpan[]
    reason: string
  },
  CreateAiEditResult
>("aiEdits:create")

const attachAiEditRef = makeFunctionReference<
  "mutation",
  { proposalId: string; editId: string },
  null
>("noteEditProposals:attachAiEdit")

export async function createAiEdit(
  client: ConvexHttpClient,
  args: {
    noteId: string
    chatId?: string
    origin: "chat" | "inline"
    edits: AiEditSpan[]
    reason: string
  },
): Promise<CreateAiEditResult> {
  return await client.mutation(createAiEditRef, args)
}

export async function attachAiEdit(
  client: ConvexHttpClient,
  args: { proposalId: string; editId: string },
): Promise<null> {
  return await client.mutation(attachAiEditRef, args)
}

export async function createNoteEditProposal(
  client: ConvexHttpClient,
  args: {
    chatId: string
    messageUiId: string
    toolCallId: string
    oldText: string
    newText: string
    reason: string
  },
): Promise<CreateNoteEditProposalResult> {
  return await client.mutation(createNoteEditProposalRef, args)
}

export async function patchChatTitle(
  client: ConvexHttpClient,
  args: { chatId: string; title: string },
): Promise<null> {
  return await client.mutation(updateChat, {
    chatId: args.chatId,
    title: args.title,
  })
}
