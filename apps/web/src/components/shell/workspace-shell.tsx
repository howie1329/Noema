import { useAuth as useClerkAuth } from "@clerk/tanstack-react-start"
import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { useConvexAuth, useMutation } from "convex/react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"

import { AppSidebar } from "@/components/shell/app-sidebar"
import { ChatPanel } from "@/components/shell/chat-panel"
import { MainArea } from "@/components/shell/main-area"
import {
  ChatsQueryHost,
  NotesQueryHost,
} from "@/components/shell/workspace-data-hosts"
import type { WorkspaceChatsValue } from "@/hooks/use-workspace-chats"
import type { WorkspaceNotesValue } from "@/hooks/use-workspace-notes"
import {
  panelChatIdForNote,
  sidebarActiveChatId,
  stagingNoteIdForChat,
} from "@/lib/panel-chat"
import { toastConvexAuthMismatch, toastConvexError } from "@/lib/toast-convex-error"
import { cn } from "@workspace/ui/lib/utils"

import {
  DEFAULT_FOCUSED_ID,
  FIXTURE_ITEMS,
  type OpenTab,
  type ShellMode,
} from "@/lib/shell-fixtures"

function createOpenTab(itemId: string): OpenTab {
  return { id: itemId, itemId }
}

function isNoteId(
  itemId: string,
  noteTitleById: Record<string, string>,
  notes: { _id: Id<"notes"> }[],
): itemId is Id<"notes"> {
  return (
    itemId in noteTitleById || notes.some((note) => note._id === itemId)
  )
}

function isChatId(
  itemId: string,
  chatTitleById: Record<string, string>,
  chats: { _id: Id<"chats"> }[],
): itemId is Id<"chats"> {
  return (
    itemId in chatTitleById || chats.some((chat) => chat._id === itemId)
  )
}

const CONVEX_AUTH_TOAST_KEY = "noema-toast-convex-auth"
const DEFAULT_NEW_NOTE_TITLE = "New Note"
const DEFAULT_NEW_CHAT_TITLE = "New chat"

function isFixtureOnlyFocus(
  focusedId: string,
  noteTitleById: Record<string, string>,
): boolean {
  return focusedId in FIXTURE_ITEMS && !(focusedId in noteTitleById)
}

export function WorkspaceShell() {
  const [notesRetryKey, setNotesRetryKey] = useState(0)
  const [chatsRetryKey, setChatsRetryKey] = useState(0)

  return (
    <NotesQueryHost key={notesRetryKey}>
      {(notesData) => (
        <ChatsQueryHost key={chatsRetryKey}>
          {(chatsData) => (
            <WorkspaceShellBody
              notesData={notesData}
              chatsData={chatsData}
              notesRetryKey={notesRetryKey}
              chatsRetryKey={chatsRetryKey}
              onRetryNotes={() => setNotesRetryKey((key) => key + 1)}
              onRetryChats={() => setChatsRetryKey((key) => key + 1)}
            />
          )}
        </ChatsQueryHost>
      )}
    </NotesQueryHost>
  )
}

type WorkspaceShellBodyProps = {
  notesData: WorkspaceNotesValue
  chatsData: WorkspaceChatsValue
  notesRetryKey: number
  chatsRetryKey: number
  onRetryNotes: () => void
  onRetryChats: () => void
}

function WorkspaceShellBody({
  notesData,
  chatsData,
  notesRetryKey,
  chatsRetryKey,
  onRetryNotes,
  onRetryChats,
}: WorkspaceShellBodyProps) {
  const {
    notes,
    noteTitleById,
    isLoading: notesLoading,
    isEmpty: notesEmpty,
  } = notesData
  const {
    chats,
    chatsById,
    chatTitleById,
    isLoading: chatsLoading,
    isEmpty: chatsEmpty,
  } = chatsData

  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [chatOpen, setChatOpen] = useState(false)
  const [mode, setMode] = useState<ShellMode>("home")
  const [focusedId, setFocusedId] = useState(DEFAULT_FOCUSED_ID)
  const [openTabs, setOpenTabs] = useState<OpenTab[]>(() => [
    createOpenTab(DEFAULT_FOCUSED_ID),
  ])

  const { isSignedIn, isLoaded: clerkLoaded } = useClerkAuth()
  const { isAuthenticated, isLoading: convexAuthLoading } = useConvexAuth()
  const createNoteMutation = useMutation(api.notes.create)
  const removeNoteMutation = useMutation(api.notes.remove)
  const createChatMutation = useMutation(api.chats.create)
  const removeChatMutation = useMutation(api.chats.remove)
  const [isCreatingNote, setIsCreatingNote] = useState(false)
  const [isDeletingNote, setIsDeletingNote] = useState(false)
  const [isCreatingChat, setIsCreatingChat] = useState(false)
  const [isDeletingChat, setIsDeletingChat] = useState(false)
  const [pendingNoteFocusId, setPendingNoteFocusId] =
    useState<Id<"notes"> | null>(null)
  const [pendingChatFocusId, setPendingChatFocusId] =
    useState<Id<"chats"> | null>(null)
  /** Right Ask Noema rail only; main pane chat uses `focusedChatId`. */
  const [panelChatId, setPanelChatId] = useState<Id<"chats"> | null>(null)
  const [returnNoteId, setReturnNoteId] = useState<Id<"notes"> | null>(null)
  const [expandedChatId, setExpandedChatId] = useState<Id<"chats"> | null>(
    null,
  )

  const clearExpandState = useCallback(() => {
    setReturnNoteId(null)
    setExpandedChatId(null)
  }, [])

  const didAutoSelectNote = useRef(false)

  useEffect(() => {
    if (typeof sessionStorage === "undefined") return
    if (sessionStorage.getItem(CONVEX_AUTH_TOAST_KEY)) return
    if (!clerkLoaded || convexAuthLoading) return
    if (isSignedIn && !isAuthenticated) {
      sessionStorage.setItem(CONVEX_AUTH_TOAST_KEY, "1")
      toastConvexAuthMismatch()
    }
  }, [clerkLoaded, convexAuthLoading, isSignedIn, isAuthenticated])

  useEffect(() => {
    if (didAutoSelectNote.current || notes.length === 0 || mode !== "library") {
      return
    }
    if (pendingNoteFocusId && focusedId === pendingNoteFocusId) {
      return
    }
    if (!isNoteId(focusedId, noteTitleById, notes)) {
      didAutoSelectNote.current = true
      const firstId = notes[0]._id
      setFocusedId(firstId)
    }
  }, [notes, focusedId, mode, noteTitleById, pendingNoteFocusId])

  useEffect(() => {
    if (notesLoading || notes.length === 0) return
    if (!isFixtureOnlyFocus(focusedId, noteTitleById)) return
    const sorted = [...notes].sort((a, b) => b.updatedAt - a.updatedAt)
    const firstId = sorted[0]?._id
    if (!firstId) return
    setFocusedId(firstId)
  }, [focusedId, noteTitleById, notes, notesLoading])

  useEffect(() => {
    if (pendingNoteFocusId && pendingNoteFocusId in noteTitleById) {
      setPendingNoteFocusId(null)
    }
  }, [noteTitleById, pendingNoteFocusId])

  useEffect(() => {
    if (pendingChatFocusId && pendingChatFocusId in chatTitleById) {
      setPendingChatFocusId(null)
    }
  }, [chatTitleById, pendingChatFocusId])

  const focusedNoteId = useMemo((): Id<"notes"> | null => {
    if (pendingNoteFocusId && focusedId === pendingNoteFocusId) {
      return pendingNoteFocusId
    }
    return isNoteId(focusedId, noteTitleById, notes) ? focusedId : null
  }, [focusedId, noteTitleById, notes, pendingNoteFocusId])

  const focusedChatId = useMemo((): Id<"chats"> | null => {
    if (pendingChatFocusId && focusedId === pendingChatFocusId) {
      return pendingChatFocusId
    }
    return isChatId(focusedId, chatTitleById, chats) ? focusedId : null
  }, [chatTitleById, chats, focusedId, pendingChatFocusId])

  const effectivePanelChatId = useMemo(
    () => panelChatIdForNote(focusedNoteId, panelChatId, chatsById),
    [chatsById, focusedNoteId, panelChatId],
  )

  const activeChatId = useMemo(
    () => sidebarActiveChatId(effectivePanelChatId, focusedChatId),
    [effectivePanelChatId, focusedChatId],
  )

  const expandPanelChat = useCallback(() => {
    if (!effectivePanelChatId) return
    const chat = chatsById[effectivePanelChatId]
    const noteId = stagingNoteIdForChat(chat, noteTitleById)
    if (!noteId) return
    setReturnNoteId(noteId)
    setExpandedChatId(effectivePanelChatId)
    setFocusedId(effectivePanelChatId)
    setPanelChatId(null)
    setChatOpen(false)
  }, [chatsById, effectivePanelChatId, noteTitleById])

  const collapseExpandedChat = useCallback(() => {
    if (!returnNoteId || !expandedChatId) return
    if (focusedId !== expandedChatId) return
    const chatId = expandedChatId
    setOpenTabs((tabs) => {
      const next = tabs.filter((tab) => tab.itemId !== chatId)
      return next.length > 0 ? next : [createOpenTab(returnNoteId)]
    })
    setFocusedId(returnNoteId)
    setPanelChatId(chatId)
    setChatOpen(true)
    clearExpandState()
  }, [clearExpandState, expandedChatId, focusedId, returnNoteId])

  useEffect(() => {
    if (!expandedChatId) return
    if (focusedId === expandedChatId) return
    clearExpandState()
  }, [clearExpandState, expandedChatId, focusedId])

  useEffect(() => {
    const next = panelChatIdForNote(focusedNoteId, panelChatId, chatsById)
    if (next !== panelChatId) {
      setPanelChatId(next)
    }
  }, [chatsById, focusedNoteId, panelChatId])

  const createNote = useCallback(async () => {
    if (isCreatingNote) return
    if (!isAuthenticated) {
      toastConvexError("Couldn't create note", new Error("Not signed in to Convex"))
      return
    }
    setIsCreatingNote(true)
    try {
      const noteId = await createNoteMutation({
        title: DEFAULT_NEW_NOTE_TITLE,
        body: "",
      })
      setPendingNoteFocusId(noteId)
      setMode("library")
      setFocusedId(noteId)
    } catch (error) {
      toastConvexError("Couldn't create note", error)
    } finally {
      setIsCreatingNote(false)
    }
  }, [createNoteMutation, isAuthenticated, isCreatingNote])

  const createChat = useCallback(
    async (options?: { noteId?: Id<"notes"> }) => {
      if (isCreatingChat) return
      if (!isAuthenticated) {
        toastConvexError(
          "Couldn't create chat",
          new Error("Not signed in to Convex"),
        )
        return
      }
      setIsCreatingChat(true)
      try {
        const chatId = await createChatMutation({
          title: DEFAULT_NEW_CHAT_TITLE,
          noteId: options?.noteId,
        })
        if (options?.noteId) {
          setPanelChatId(chatId)
          setChatOpen(true)
        } else {
          clearExpandState()
          setPendingChatFocusId(chatId)
          setMode("chats")
          setFocusedId(chatId)
          setChatOpen(false)
        }
      } catch (error) {
        toastConvexError("Couldn't create chat", error)
      } finally {
        setIsCreatingChat(false)
      }
    },
    [clearExpandState, createChatMutation, isAuthenticated, isCreatingChat],
  )

  const createNoteChat = useCallback(async () => {
    if (!focusedNoteId) return
    await createChat({ noteId: focusedNoteId })
  }, [createChat, focusedNoteId])

  const deleteNote = useCallback(
    async (noteId: Id<"notes">) => {
      if (isDeletingNote) return
      if (!isAuthenticated) {
        toastConvexError("Couldn't delete note", new Error("Not signed in to Convex"))
        return
      }
      setIsDeletingNote(true)
      try {
        if (pendingNoteFocusId === noteId) {
          setPendingNoteFocusId(null)
        }

        if (focusedId === noteId) {
          const closedIndex = openTabs.findIndex((tab) => tab.itemId === noteId)
          const remainingTabs = openTabs.filter((tab) => tab.itemId !== noteId)
          const nextTabs =
            remainingTabs.length > 0
              ? remainingTabs
              : [createOpenTab(DEFAULT_FOCUSED_ID)]
          const nextFocusId =
            nextTabs[Math.min(closedIndex, nextTabs.length - 1)]?.itemId ??
            DEFAULT_FOCUSED_ID
          flushSync(() => setFocusedId(nextFocusId))
        }

        await removeNoteMutation({ noteId })

        setOpenTabs((tabs) => {
          const next = tabs.filter((tab) => tab.itemId !== noteId)
          return next.length > 0 ? next : [createOpenTab(DEFAULT_FOCUSED_ID)]
        })
      } catch (error) {
        toastConvexError("Couldn't delete note", error)
      } finally {
        setIsDeletingNote(false)
      }
    },
    [
      focusedId,
      isAuthenticated,
      isDeletingNote,
      openTabs,
      pendingNoteFocusId,
      removeNoteMutation,
    ],
  )

  const deleteChat = useCallback(
    async (chatId: Id<"chats">) => {
      if (isDeletingChat) return
      if (!isAuthenticated) {
        toastConvexError("Couldn't delete chat", new Error("Not signed in to Convex"))
        return
      }
      setIsDeletingChat(true)
      try {
        if (pendingChatFocusId === chatId) {
          setPendingChatFocusId(null)
        }
        if (panelChatId === chatId) {
          setPanelChatId(null)
          clearExpandState()
        }

        if (focusedId === chatId) {
          clearExpandState()
          const closedIndex = openTabs.findIndex((tab) => tab.itemId === chatId)
          const remainingTabs = openTabs.filter((tab) => tab.itemId !== chatId)
          const nextTabs =
            remainingTabs.length > 0
              ? remainingTabs
              : [createOpenTab(DEFAULT_FOCUSED_ID)]
          const nextFocusId =
            nextTabs[Math.min(closedIndex, nextTabs.length - 1)]?.itemId ??
            DEFAULT_FOCUSED_ID
          flushSync(() => setFocusedId(nextFocusId))
        }

        await removeChatMutation({ chatId })

        setOpenTabs((tabs) => {
          const next = tabs.filter((tab) => tab.itemId !== chatId)
          return next.length > 0 ? next : [createOpenTab(DEFAULT_FOCUSED_ID)]
        })
      } catch (error) {
        toastConvexError("Couldn't delete chat", error)
      } finally {
        setIsDeletingChat(false)
      }
    },
    [
      focusedId,
      isAuthenticated,
      isDeletingChat,
      openTabs,
      panelChatId,
      clearExpandState,
      pendingChatFocusId,
      removeChatMutation,
    ],
  )

  const selectNote = useCallback((noteId: Id<"notes">) => {
    setFocusedId(noteId)
  }, [])

  const selectChat = useCallback(
    (chatId: Id<"chats">) => {
      const chat = chatsById[chatId]
      const noteId = stagingNoteIdForChat(chat, noteTitleById)
      if (noteId) {
        clearExpandState()
        setOpenTabs((tabs) => tabs.filter((tab) => tab.itemId !== chatId))
        setFocusedId(noteId)
        setPanelChatId(chatId)
        setChatOpen(true)
        return
      }
      clearExpandState()
      setFocusedId(chatId)
      setPanelChatId(null)
      setChatOpen(false)
    },
    [chatsById, clearExpandState, noteTitleById],
  )

  const selectChatInPanel = useCallback((chatId: Id<"chats">) => {
    setPanelChatId(chatId)
    setChatOpen(true)
  }, [])

  const clearPanelChat = useCallback(() => {
    setPanelChatId(null)
  }, [])

  const openAskNoema = useCallback(() => {
    if (!isAuthenticated) {
      toastConvexError(
        "Couldn't open Ask Noema",
        new Error("Not signed in to Convex"),
      )
      return
    }
    setChatOpen(true)
    setPanelChatId((current) =>
      panelChatIdForNote(focusedNoteId, current, chatsById),
    )
  }, [chatsById, focusedNoteId, isAuthenticated])

  const selectTab = useCallback(
    (itemId: string) => {
      if (isChatId(itemId, chatTitleById, chats)) {
        selectChat(itemId)
        return
      }
      clearExpandState()
      setFocusedId(itemId)
    },
    [chatTitleById, chats, clearExpandState, selectChat],
  )

  const closeTab = useCallback(
    (itemId: string) => {
      if (itemId === expandedChatId) {
        clearExpandState()
      }
      setOpenTabs((tabs) => {
        if (tabs.length <= 1) return tabs
        const next = tabs.filter((tab) => tab.itemId !== itemId)
        if (focusedId === itemId) {
          const closedIndex = tabs.findIndex((tab) => tab.itemId === itemId)
          const nextFocus =
            next[Math.min(closedIndex, next.length - 1)]?.itemId ??
            DEFAULT_FOCUSED_ID
          setFocusedId(nextFocus)
        }
        return next
      })
    },
    [clearExpandState, expandedChatId, focusedId],
  )

  useEffect(() => {
    setOpenTabs((tabs) => {
      if (tabs.some((tab) => tab.itemId === focusedId)) return tabs
      return [...tabs, createOpenTab(focusedId)]
    })
  }, [focusedId])

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((open) => !open)
  }, [])

  const expandSidebar = useCallback(() => {
    setSidebarOpen(true)
  }, [])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey && event.key === "\\") {
        event.preventDefault()
        toggleSidebar()
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [toggleSidebar])

  const focusedItem = FIXTURE_ITEMS[focusedId] ??
    FIXTURE_ITEMS[DEFAULT_FOCUSED_ID]
  const focusedNoteTitle = focusedNoteId
    ? noteTitleById[focusedNoteId]
    : undefined
  const effectivePanelChat = effectivePanelChatId
    ? chatsById[effectivePanelChatId]
    : undefined

  return (
    <div className="shell-unified-window flex h-dvh w-full min-w-0">
      {sidebarOpen ? (
        <aside
          className={cn(
            "shell-pane-inset w-60 shrink-0 border-r border-border/60 sm:w-64",
          )}
        >
          <AppSidebar
            mode={mode}
            onModeChange={setMode}
            onCollapse={toggleSidebar}
            isAuthenticated={isAuthenticated}
            convexAuthLoading={convexAuthLoading}
            notes={notes}
            notesLoading={notesLoading}
            notesEmpty={notesEmpty}
            focusedNoteId={focusedNoteId}
            onSelectNote={selectNote}
            onCreateNote={createNote}
            createNotePending={isCreatingNote}
            notesRetryKey={notesRetryKey}
            onRetryNotes={onRetryNotes}
            chats={chats}
            chatsLoading={chatsLoading}
            chatsEmpty={chatsEmpty}
            focusedChatId={activeChatId}
            onSelectChat={selectChat}
            onCreateChat={() => createChat()}
            createChatPending={isCreatingChat}
            chatsRetryKey={chatsRetryKey}
            onRetryChats={onRetryChats}
            onOpenAskNoema={openAskNoema}
            askNoemaDisabled={!isAuthenticated}
          />
        </aside>
      ) : null}
      <section className="shell-pane-inset flex min-h-0 min-w-0 flex-1 flex-col">
        <MainArea
          sidebarOpen={sidebarOpen}
          onExpandSidebar={expandSidebar}
          openTabs={openTabs}
          focusedId={focusedId}
          focusedItem={focusedItem}
          focusedNoteId={focusedNoteId}
          focusedChatId={focusedChatId}
          noteTitleById={noteTitleById}
          chatTitleById={chatTitleById}
          shellMode={mode}
          notesLoading={notesLoading}
          notesEmpty={notesEmpty}
          onSelectTab={selectTab}
          onCloseTab={closeTab}
          onCreateNote={createNote}
          createNotePending={isCreatingNote}
          onDeleteNote={deleteNote}
          deleteNotePending={isDeletingNote}
          onDeleteChat={deleteChat}
          deleteChatPending={isDeletingChat}
          chatPanelOpen={chatOpen}
          onOpenChatPanel={openAskNoema}
          chatPanelOpenDisabled={!isAuthenticated}
          showBackToNote={Boolean(
            returnNoteId &&
              expandedChatId &&
              focusedId === expandedChatId,
          )}
          onBackToNote={collapseExpandedChat}
        />
      </section>
      {chatOpen ? (
        <ChatPanel
          focusedNoteId={focusedNoteId}
          focusedNoteTitle={focusedNoteTitle}
          effectivePanelChatId={effectivePanelChatId}
          panelChat={effectivePanelChat}
          onClose={() => setChatOpen(false)}
          onSelectChatInPanel={selectChatInPanel}
          onCreateNoteChat={createNoteChat}
          createNoteChatPending={isCreatingChat}
          onClearPanelChat={clearPanelChat}
          onExpand={expandPanelChat}
        />
      ) : null}
    </div>
  )
}