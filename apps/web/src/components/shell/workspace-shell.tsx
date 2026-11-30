import { useAuth as useClerkAuth } from "@clerk/tanstack-react-start"
import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { useConvexAuth, useMutation } from "convex/react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"

import { AppSidebar } from "@/components/shell/app-sidebar"
import { ChatPanel } from "@/components/shell/chat-panel"
import { MainArea } from "@/components/shell/main-area"
import { useWorkspaceNotes } from "@/hooks/use-workspace-notes"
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

const CONVEX_AUTH_TOAST_KEY = "noema-toast-convex-auth"
const DEFAULT_NEW_NOTE_TITLE = "New Note"

export function WorkspaceShell() {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [chatOpen, setChatOpen] = useState(true)
  const [mode, setMode] = useState<ShellMode>("home")
  const [focusedId, setFocusedId] = useState(DEFAULT_FOCUSED_ID)
  const [openTabs, setOpenTabs] = useState<OpenTab[]>(() => [
    createOpenTab(DEFAULT_FOCUSED_ID),
  ])

  const {
    notes,
    noteTitleById,
    isLoading: notesLoading,
    isEmpty: notesEmpty,
  } = useWorkspaceNotes()

  const { isSignedIn, isLoaded: clerkLoaded } = useClerkAuth()
  const { isAuthenticated, isLoading: convexAuthLoading } = useConvexAuth()
  const createNoteMutation = useMutation(api.notes.create)
  const removeNoteMutation = useMutation(api.notes.remove)
  const [isCreatingNote, setIsCreatingNote] = useState(false)
  const [isDeletingNote, setIsDeletingNote] = useState(false)
  const [pendingNoteFocusId, setPendingNoteFocusId] =
    useState<Id<"notes"> | null>(null)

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
    if (pendingNoteFocusId && pendingNoteFocusId in noteTitleById) {
      setPendingNoteFocusId(null)
    }
  }, [noteTitleById, pendingNoteFocusId])

  const focusedNoteId = useMemo((): Id<"notes"> | null => {
    if (pendingNoteFocusId && focusedId === pendingNoteFocusId) {
      return pendingNoteFocusId
    }
    return isNoteId(focusedId, noteTitleById, notes) ? focusedId : null
  }, [focusedId, noteTitleById, notes, pendingNoteFocusId])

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

        let nextFocusId: string | null = null
        if (focusedId === noteId) {
          const closedIndex = openTabs.findIndex((tab) => tab.itemId === noteId)
          const remainingTabs = openTabs.filter((tab) => tab.itemId !== noteId)
          const nextTabs =
            remainingTabs.length > 0
              ? remainingTabs
              : [createOpenTab(DEFAULT_FOCUSED_ID)]
          nextFocusId =
            nextTabs[Math.min(closedIndex, nextTabs.length - 1)]?.itemId ??
            DEFAULT_FOCUSED_ID
          flushSync(() => setFocusedId(nextFocusId!))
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

  const selectItem = useCallback((itemId: string) => {
    setFocusedId(itemId)
  }, [])

  const selectNote = useCallback((noteId: Id<"notes">) => {
    setFocusedId(noteId)
  }, [])

  const selectTab = useCallback((itemId: string) => {
    setFocusedId(itemId)
  }, [])

  const closeTab = useCallback(
    (itemId: string) => {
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
    [focusedId],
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
            focusedId={focusedId}
            onSelectItem={selectItem}
            onCollapse={toggleSidebar}
            notes={notes}
            notesLoading={notesLoading}
            notesEmpty={notesEmpty}
            focusedNoteId={focusedNoteId}
            onSelectNote={selectNote}
            onCreateNote={createNote}
            createNotePending={isCreatingNote}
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
          noteTitleById={noteTitleById}
          shellMode={mode}
          notesLoading={notesLoading}
          notesEmpty={notesEmpty}
          onSelectTab={selectTab}
          onCloseTab={closeTab}
          onCreateNote={createNote}
          createNotePending={isCreatingNote}
          onDeleteNote={deleteNote}
          deleteNotePending={isDeletingNote}
        />
      </section>
      {chatOpen ? (
        <ChatPanel
          focusedItem={focusedItem}
          focusedNoteTitle={focusedNoteTitle}
          onClose={() => setChatOpen(false)}
        />
      ) : null}
    </div>
  )
}