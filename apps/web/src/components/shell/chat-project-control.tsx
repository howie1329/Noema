import { api } from "@convex/_generated/api"
import type { Doc } from "@convex/_generated/dataModel"
import { useMutation } from "convex/react"

import { ProjectSelect } from "@/components/shell/project-select"
import { toastConvexError } from "@/lib/toast-convex-error"

type ChatProjectControlProps = {
  chat: Doc<"chats">
  projects: Doc<"projects">[]
  className?: string
}

export function ChatProjectControl({
  chat,
  projects,
  className,
}: ChatProjectControlProps) {
  const updateChat = useMutation(api.chats.update)

  return (
    <ProjectSelect
      value={chat.projectId}
      projects={projects}
      className={className}
      onValueChange={(projectId) => {
        if ((projectId ?? undefined) === (chat.projectId ?? undefined)) return
        void (async () => {
          try {
            await updateChat({ chatId: chat._id, projectId })
          } catch (error) {
            toastConvexError("Couldn't update project", error)
          }
        })()
      }}
    />
  )
}