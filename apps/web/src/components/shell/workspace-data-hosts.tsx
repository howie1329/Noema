import type { ReactNode } from "react"

import {
  useWorkspaceChats,
  type WorkspaceChatsValue,
} from "@/hooks/use-workspace-chats"
import {
  useWorkspaceNotes,
  type WorkspaceNotesValue,
} from "@/hooks/use-workspace-notes"
import {
  useWorkspaceProjects,
  type WorkspaceProjectsValue,
} from "@/hooks/use-workspace-projects"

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

export function ProjectsQueryHost({
  children,
}: {
  children: (value: WorkspaceProjectsValue) => ReactNode
}) {
  const value = useWorkspaceProjects()
  return children(value)
}