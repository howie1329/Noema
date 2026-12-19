import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import type { ConvexReactClient } from "convex/react"

export type MentionTarget = {
  id: string
  kind: "note" | "chat" | "folder"
  title: string
}

export async function openMentionTarget(
  convex: ConvexReactClient,
  target: MentionTarget,
  open: (target: MentionTarget) => void,
) {
  try {
    if (target.kind === "note") {
      const note = await convex.query(api.notes.get, {
        noteId: target.id as Id<"notes">,
      })
      if (!note) return
    } else if (target.kind === "chat") {
      const chat = await convex.query(api.chats.get, {
        chatId: target.id as Id<"chats">,
      })
      if (!chat) return
    } else {
      const folder = await convex.query(api.projects.get, {
        projectId: target.id as Id<"projects">,
      })
      if (!folder) return
    }
  } catch {
    return
  }
  open(target)
}
