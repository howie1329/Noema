import { provenance, sourceId } from "./lib/learning_fields"
import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"

import { DIMENSIONS } from "./lib/embedding_config"
import { noteStatus } from "./lib/note_properties"

const noteEditProposalStatus = v.union(
  v.literal("pending"),
  v.literal("proposed"),
  v.literal("accepted"),
  v.literal("rejected"),
  v.literal("stale"),
  v.literal("failed"),
  v.literal("dismissed")
)

const messageRole = v.union(
  v.literal("system"),
  v.literal("user"),
  v.literal("assistant")
)

const messageStatus = v.union(
  v.literal("streaming"),
  v.literal("done"),
  v.literal("error")
)

export default defineSchema({
  learningJobs: defineTable({
    ...provenance,
    start: v.number(),
    end: v.number(),
    attempt: v.number(),
  })
    .index("by_source", ["source"])
    .index("by_question", ["question"]),
  learningBlocks: defineTable({
    userId: v.id("users"),
    projectId: v.optional(v.id("projects")),
    through: v.number(),
  }).index("by_scope", ["userId", "projectId"]),
  memoryLinks: defineTable({ source: sourceId, factId: v.id("learnedFacts") })
    .index("by_source", ["source"])
    .index("by_fact", ["factId", "source"]),
  learningLimits: defineTable({
    userId: v.id("users"),
    day: v.number(),
    calls: v.number(),
  }).index("by_user", ["userId"]),
  learnedFacts: defineTable({
    documentId: v.id("memoryDocuments"),
    line: v.string(),
    protected: v.boolean(),
    retained: v.optional(v.boolean()),
  }).index("by_document_line", ["documentId", "line"]),
  memoryActivity: defineTable({
    ...provenance,
    needsFolder: v.optional(v.boolean()),
    projectId: v.optional(v.id("projects")),
    before: v.string(),
    after: v.string(),
    memoryRevision: v.number(),
    changeId: v.optional(v.id("memoryChanges")),
    status: v.union(v.literal("pending"), v.literal("applied")),
  })
    .index("by_source", ["source"])
    .index("by_status", ["userId", "projectId", "status"]),
  memoryDocuments: defineTable({
    indexedKey: v.optional(v.string()),
    userId: v.id("users"),
    projectId: v.optional(v.id("projects")),
    body: v.string(),
    revision: v.number(),
    updatedAt: v.number(),
  }).index("by_scope", ["userId", "projectId"]),
  memoryEntries: defineTable({
    documentId: v.id("memoryDocuments"),
    userId: v.id("users"),
    projectId: v.optional(v.id("projects")),
    key: v.string(),
    hash: v.string(),
    heading: v.string(),
    start: v.number(),
    end: v.number(),
    embedding: v.array(v.float64()),
  })
    .index("by_documentId", ["documentId"])
    .vectorIndex("by_embedding", {
      vectorField: "embedding",
      dimensions: DIMENSIONS,
      filterFields: ["key"],
    }),
  memoryChanges: defineTable({
    documentId: v.id("memoryDocuments"),
    revision: v.number(),
    start: v.number(),
    removed: v.array(v.string()),
    added: v.array(v.string()),
    chatId: v.optional(v.id("chats")),
    undone: v.optional(v.boolean()),
    undoOf: v.optional(v.id("memoryChanges")),
  }).index("by_revision", ["documentId", "revision"]),
  searchRevisions: defineTable({
    userId: v.id("users"),
    revision: v.number(),
  }).index("by_userId", ["userId"]),
  searchBuckets: defineTable({
    userId: v.id("users"),
    tokens: v.number(),
    updatedAt: v.number(),
  }).index("by_userId", ["userId"]),
  users: defineTable({
    tokenIdentifier: v.string(),
    clerkId: v.string(),
    email: v.optional(v.string()),
    name: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    memoryGeneration: v.optional(v.number()),
    useMemory: v.optional(v.boolean()),
    learnAutomatically: v.optional(v.boolean()),
    learningGeneration: v.optional(v.number()),
  })
    .index("by_tokenIdentifier", ["tokenIdentifier"])
    .index("by_clerkId", ["clerkId"]),
  workspaces: defineTable({
    userId: v.id("users"),
    name: v.string(),
    order: v.number(),
    isDefault: v.boolean(),
    backfill: v.optional(
      v.object({
        table: v.union(
          v.literal("projects"),
          v.literal("notes"),
          v.literal("chats")
        ),
        cursor: v.union(v.string(), v.null()),
      })
    ),
  }).index("by_owner", ["userId", "order"]),
  workspaceItems: defineTable({
    workspaceId: v.id("workspaces"),
    itemId: v.union(v.id("notes"), v.id("chats"), v.id("projects")),
    order: v.number(),
    excluded: v.boolean(),
  })
    .index("by_order", ["workspaceId", "excluded", "order"])
    .index("by_item", ["itemId", "workspaceId"]),
  sidebarPreferences: defineTable({
    workspaceId: v.optional(v.id("workspaces")),
    userId: v.id("users"),
    pins: v.array(v.union(v.id("notes"), v.id("chats"), v.id("projects"))),
    recent: v.array(v.union(v.id("notes"), v.id("chats"))),
  }).index("by_userId", ["userId", "workspaceId"]),
  projects: defineTable({
    userId: v.id("users"),
    name: v.string(),
    instructions: v.optional(v.string()),
    archived: v.boolean(),
    sidebarOrder: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_name", ["userId", "name"])
    .index("by_userId_and_updatedAt", ["userId", "updatedAt"])
    .searchIndex("search_name", {
      searchField: "name",
      filterFields: ["userId"],
    })
    .index("by_userId", ["userId"])
    .index("by_userId_and_archived_and_updatedAt", [
      "userId",
      "archived",
      "updatedAt",
    ]),
  noteEmbeddings: defineTable({
    projectId: v.optional(v.id("projects")),
    noteId: v.id("notes"),
    userId: v.id("users"),
    embedding: v.optional(v.array(v.float64())),
    model: v.string(),
    version: v.number(),
    contentHash: v.optional(v.string()),
    status: v.union(
      v.literal("pending"),
      v.literal("ready"),
      v.literal("failed")
    ),
    scheduledJobId: v.optional(v.id("_scheduled_functions")),
    attempts: v.number(),
    lastError: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_noteId", ["noteId"])
    .index("by_status_and_updatedAt", ["status", "updatedAt"])
    .vectorIndex("by_embedding", {
      vectorField: "embedding",
      dimensions: DIMENSIONS,
      filterFields: ["userId", "projectId"],
    }),
  notes: defineTable({
    userId: v.id("users"),
    title: v.string(),
    bodyRevision: v.optional(v.number()),
    body: v.string(),
    type: v.optional(v.string()),
    status: v.optional(noteStatus),
    tags: v.optional(v.array(v.string())),
    projectId: v.optional(v.id("projects")),
    sidebarOrder: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .searchIndex("search_title", {
      searchField: "title",
      filterFields: ["userId", "projectId"],
    })
    .searchIndex("search_body", {
      searchField: "body",
      filterFields: ["userId", "projectId"],
    })
    .index("by_userId", ["userId"])
    .index("by_userId_and_updatedAt", ["userId", "updatedAt"])
    .index("by_loose", ["userId", "projectId", "updatedAt"])
    .index("by_name", ["userId", "title"])
    .index("by_projectId_and_updatedAt", ["projectId", "updatedAt"]),
  noteLinks: defineTable({
    userId: v.id("users"),
    sourceNoteId: v.id("notes"),
    kind: v.union(v.literal("note"), v.literal("chat"), v.literal("folder")),
    targetNoteId: v.optional(v.id("notes")),
    targetChatId: v.optional(v.id("chats")),
    targetProjectId: v.optional(v.id("projects")),
  })
    .index("by_sourceNoteId", ["sourceNoteId"])
    .index("by_targetNoteId", ["targetNoteId"])
    .index("by_targetChatId", ["targetChatId"])
    .index("by_targetProjectId", ["targetProjectId"]),
  chats: defineTable({
    userId: v.id("users"),
    title: v.string(),
    pinned: v.boolean(),
    modelId: v.string(),
    noteId: v.optional(v.id("notes")),
    projectId: v.optional(v.id("projects")),
    sidebarOrder: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .searchIndex("search_title", {
      searchField: "title",
      filterFields: ["userId", "projectId"],
    })
    .index("by_userId", ["userId"])
    .index("by_userId_and_updatedAt", ["userId", "updatedAt"])
    .index("by_noteId_and_updatedAt", ["noteId", "updatedAt"])
    .index("by_loose", ["userId", "projectId", "updatedAt"])
    .index("by_name", ["userId", "title"])
    .index("by_projectId_and_updatedAt", ["projectId", "updatedAt"]),
  chatEmbeddings: defineTable({
    projectId: v.optional(v.id("projects")),
    userId: v.id("users"),
    chatId: v.id("chats"),
    answerId: v.id("messages"),
    model: v.string(),
    version: v.number(),
    attempt: v.number(),
    status: v.union(
      v.literal("pending"),
      v.literal("ready"),
      v.literal("failed")
    ),
    embedding: v.optional(v.array(v.float64())),
  })
    .index("by_answer", ["answerId"])
    .vectorIndex("by_embedding", {
      vectorField: "embedding",
      dimensions: DIMENSIONS,
      filterFields: ["userId", "projectId"],
    }),
  messages: defineTable({
    projectId: v.optional(v.id("projects")),
    questionId: v.optional(v.id("messages")),
    chatId: v.id("chats"),
    userId: v.id("users"),
    /** AI SDK `UIMessage.id` — stable across stream and reload. */
    uiId: v.string(),
    role: messageRole,
    /** Opaque `UIMessage.parts` for AI SDK round-trip. */
    parts: v.array(v.any()),
    searchText: v.optional(v.string()),
    metadata: v.optional(v.any()),
    status: messageStatus,
    modelId: v.optional(v.string()),
    errorText: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .searchIndex("search_text", {
      searchField: "searchText",
      filterFields: ["userId", "projectId"],
    })
    .index("by_chatId", ["chatId"])
    .searchIndex("within_chat", {
      searchField: "searchText",
      filterFields: ["userId", "chatId"],
    })
    .index("by_question", ["questionId"])
    .index("by_chatId_and_uiId", ["chatId", "uiId"]),
  noteEditProposals: defineTable({
    userId: v.id("users"),
    noteId: v.id("notes"),
    chatId: v.optional(v.id("chats")),
    messageUiId: v.optional(v.string()),
    toolCallId: v.optional(v.string()),
    origin: v.optional(v.union(v.literal("chat"), v.literal("note"))),
    requestText: v.optional(v.string()),
    anchorSnippet: v.optional(v.string()),
    baseBodyRevision: v.optional(v.number()),
    oldText: v.optional(v.string()),
    newText: v.optional(v.string()),
    reason: v.optional(v.string()),
    status: noteEditProposalStatus,
    aiEditId: v.optional(v.id("aiEdits")),
    updatedAt: v.number(),
  })
    .index("by_chatId", ["chatId"])
    .index("by_noteId_and_updatedAt", ["noteId", "updatedAt"])
    .index("by_toolCallId", ["toolCallId"]),
  noteVersions: defineTable({
    noteId: v.id("notes"),
    userId: v.id("users"),
    title: v.string(),
    body: v.string(),
    source: v.literal("ai-edit"),
    createdAt: v.number(),
  }).index("by_note", ["noteId"]),
  aiEdits: defineTable({
    baseBodyRevision: v.optional(v.number()),
    noteId: v.id("notes"),
    userId: v.id("users"),
    chatId: v.optional(v.id("chats")),
    origin: v.union(v.literal("chat"), v.literal("inline")),
    edits: v.array(
      v.object({
        oldMarkdown: v.string(),
        newMarkdown: v.string(),
      })
    ),
    reason: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("applied"),
      v.literal("failed"),
      v.literal("undone")
    ),
    preVersionId: v.optional(v.id("noteVersions")),
    postVersionId: v.optional(v.id("noteVersions")),
    error: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_note", ["noteId"])
    .index("by_user", ["userId"]),
})
