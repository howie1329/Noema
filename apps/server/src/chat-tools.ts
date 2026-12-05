import { jsonSchema, tool, type ToolSet } from "ai"

import { loadNote, type NoteDoc } from "./convex.js"
import { createEditNoteTool } from "./edit-note.js"

const NOTE_BODY_MAX = 8_000

function truncateNoteBody(body: string): string {
  if (body.length <= NOTE_BODY_MAX) return body
  return `${body.slice(0, NOTE_BODY_MAX)}\n\n[…truncated]`
}

export function createChatTools(args: {
  client: Parameters<typeof loadNote>[0]
  defaultNoteId?: string
  chatId?: string
}) {
  const read_note = tool({
    description:
      "Load a note from the user's workspace by id. Use when you need the full note body beyond what is already in instructions.",
    inputSchema: jsonSchema<{ noteId?: string }>({
      type: "object",
      properties: {
        noteId: {
          type: "string",
          description:
            "Note id. Defaults to the chat's scoped note when omitted.",
        },
      },
      additionalProperties: false,
    }),
    execute: async (input) => {
      const noteId = input.noteId ?? args.defaultNoteId
      if (!noteId) {
        return {
          error: "No note id in scope. Ask the user which note to open.",
        }
      }

      const note = await loadNote(args.client, noteId)
      if (!note) {
        return { error: "Note not found or not accessible." }
      }

      return formatNotePayload(note)
    },
  })

  const tools: ToolSet = { read_note }
  if (args.defaultNoteId && args.chatId) {
    tools.editNote = createEditNoteTool({
      client: args.client,
      noteId: args.defaultNoteId,
      origin: "chat",
      chatId: args.chatId,
    })
  }
  return tools
}

function formatNotePayload(note: NoteDoc) {
  return {
    id: note._id,
    title: note.title.trim() || "Untitled",
    body: truncateNoteBody(note.body),
  }
}
