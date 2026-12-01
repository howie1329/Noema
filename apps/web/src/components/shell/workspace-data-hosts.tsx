import type { ReactNode } from "react"

import {
  useWorkspaceChats,
  type WorkspaceChatsValue,
} from "@/hooks/use-workspace-chats"
import {
  useWorkspaceNotes,
  type WorkspaceNotesValue,
} from "@/hooks/use-workspace-notes"

export function NotesQueryHost({
  children,
}: {
  children: (value: WorkspaceNotesValue) => ReactNode
}) {
  const value = useWorkspaceNotes()
  return children(value)
}

export function ChatsQueryHost({
  children,
}: {
  children: (value: WorkspaceChatsValue) => ReactNode
}) {
  const value = useWorkspaceChats()
  return children(value)
}