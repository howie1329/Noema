import { api } from "@convex/_generated/api"
import type { Doc, Id } from "@convex/_generated/dataModel"
import { useConvexAuth, useQuery } from "convex/react"
import { useMemo } from "react"
import { useSearchItems } from "./use-search-items"

const CHATS_PAGE = { numItems: 50, cursor: null } as const

function chatRequest(chatId: Id<"chats">) {
  return { query: api.chats.get, args: { chatId } }
}

export type WorkspaceChatsValue = ReturnType<typeof useWorkspaceChats>

export function useWorkspaceChats() {
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth()

  const listResult = useQuery(
    api.chats.list,
    isAuthenticated ? { paginationOpts: CHATS_PAGE } : "skip",
  )

  const {
    items: chats,
    extra,
    include,
    retain,
  } = useSearchItems(listResult?.page, chatRequest)
  const isLoading = authLoading || (isAuthenticated && listResult === undefined)

  const chatsById = useMemo(() => {
    const map: Record<Id<"chats">, Doc<"chats">> = {}
    for (const chat of chats) {
      map[chat._id] = chat
    }
    return map
  }, [chats])

  const chatTitleById = useMemo(() => {
    const map: Record<string, string> = {}
    for (const chat of chats) {
      map[chat._id] = chat.title.trim() || "Untitled chat"
    }
    return map
  }, [chats])

  return {
    extra,
    include,
    retain,
    chats,
    chatsById,
    chatTitleById,
    isLoading,
    isEmpty: isAuthenticated && !isLoading && chats.length === 0,
  }
}

export function useNoteChats(noteId: Id<"notes"> | null) {
  const { isAuthenticated } = useConvexAuth()
  const chats = useQuery(
    api.chats.listByNote,
    isAuthenticated && noteId ? { noteId, limit: 50 } : "skip",
  )
  return {
    chats: chats ?? [],
    isLoading: isAuthenticated && noteId !== null && chats === undefined,
  }
}

export function useChatMessages(chatId: Id<"chats"> | null) {
  const { isAuthenticated } = useConvexAuth()
  const messages = useQuery(
    api.messages.listByChat,
    isAuthenticated && chatId ? { chatId, limit: 200 } : "skip",
  )
  return {
    messages: messages ?? [],
    isLoading: isAuthenticated && chatId !== null && messages === undefined,
  }
}
