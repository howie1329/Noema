import { useAuth as useClerkAuth } from "@clerk/tanstack-react-start"
import type { Id } from "@convex/_generated/dataModel"
import { useConvexAuth } from "convex/react"
import { useCallback, useEffect, useRef, useState } from "react"

import { AppSidebar } from "@/components/shell/app-sidebar"
import { ChatPanel } from "@/components/shell/chat-panel"
import { MainArea } from "@/components/shell/main-area"
import { useWorkspaceNotes } from "@/hooks/use-workspace-notes"
import { toastConvexAuthMismatch } from "@/lib/toast-convex-error"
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
): itemId is Id<"notes"> {
  return itemId in noteTitleById
}

const CONVEX_AUTH_TOAST_KEY = "noema-toast-convex-auth"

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
    if (!isNoteId(focusedId, noteTitleById)) {
      didAutoSelectNote.current = true
      const firstId = notes[0]._id
      setFocusedId(firstId)
    }
  }, [notes, focusedId, mode, noteTitleById])

  const focusedNoteId = isNoteId(focusedId, noteTitleById) ? focusedId : null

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

  const focusedItem =
    FIXTURE_ITEMS[focusedId] ?? FIXTURE_ITEMS[DEFAULT_FOCUSED_ID]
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
          />
        </aside>
      ) : null}
      <section className="shell-pane-inset min-w-0 flex-1">
        <MainArea
          sidebarOpen={sidebarOpen}
          onExpandSidebar={expandSidebar}
          openTabs={openTabs}
          focusedItem={focusedItem}
          focusedNoteId={focusedNoteId}
          noteTitleById={noteTitleById}
          shellMode={mode}
          notesLoading={notesLoading}
          notesEmpty={notesEmpty}
          onSelectTab={selectTab}
          onCloseTab={closeTab}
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