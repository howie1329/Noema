import { MemoryContext } from "./memory"
import { WorkspaceSessions, useSession } from "./workspace-switcher"
import { WorkspaceHome } from "./workspace-home"
import type { ComposerDraft } from "../chat/chat-composer"
import { PreferencesContext, usePreferences } from "./preferences"
import { SettingsPage } from "./settings-page"
import "./workspace-search.css"
import { useTheme } from "../theme-provider"
import { NoteVersionHistory } from "./note-version-history"
import { WorkspaceInspector, type PanelMode } from "./workspace-inspector"
import { useIsMobile } from "@workspace/ui/hooks/use-mobile"
import { Sheet, SheetContent, SheetTitle } from "@workspace/ui/components/sheet"
import { useWorkspaceHistory } from "./workspace-history"
import { useAuth as useClerkAuth } from "@clerk/tanstack-react-start"
import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { MentionWorkspace } from "../chat/chat-mentions"
import { useConvex, useConvexAuth, useMutation, useQuery } from "convex/react"
import {
  Activity,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { flushSync } from "react-dom"

import { sidebarSectionKey } from "./sidebar-section"
import {
  SearchTrigger,
  WorkspaceSearchDialog,
  type SearchHit,
} from "./workspace-header"
import { AppSidebar } from "@/components/shell/app-sidebar"
import { NoteDetails } from "./note-details"
import type { MentionTarget } from "@/lib/open-mention"
import { ChatPanel } from "@/components/shell/chat-panel"
import { MainArea } from "@/components/shell/main-area"
import {
  ChatsQueryHost,
  NotesQueryHost,
  ProjectsQueryHost,
} from "@/components/shell/workspace-data-hosts"
import {
  MessageJumpContext,
  type MessageJump,
  useNoteChats,
  type WorkspaceChatsValue,
} from "@/hooks/use-workspace-chats"
import type { WorkspaceNotesValue } from "@/hooks/use-workspace-notes"
import type { WorkspaceProjectsValue } from "@/hooks/use-workspace-projects"
import { isProjectId } from "@/lib/shell-focus"
import {
  createDraftChatSession,
  DEFAULT_NEW_CHAT_TITLE,
  isDraftChatId,
  type DraftChatSession,
} from "@/lib/draft-chat"
import {
  effectivePanelChatId as resolveEffectivePanelChatId,
  sidebarActiveChatId,
  stagingNoteIdForChat,
} from "@/lib/panel-chat"
import {
  inheritProjectId,
  type SidebarMovePatch,
} from "@/lib/sidebar-project-tree"
import {
  toastConvexAuthMismatch,
  toastConvexError,
} from "@/lib/toast-convex-error"
import {
  Resizable,
  ResizablePanel,
  ResizableHandle,
} from "@ui-sdk/react/resizable"

import {
  createDraftSession,
  draftTabTitle,
  isDraftContentEmpty,
  isDraftNoteId,
  type DraftNoteSession,
  type DraftTabController,
  type DraftResume,
} from "@/lib/draft-note"
import { resolveNoteTitleForClose } from "@/lib/note-title-assistant"
import { flushOpenNoteEditor } from "@/lib/open-note-editor"
import { registerOpenNote } from "@/lib/open-note-focus"
import { registerNoteExplain } from "@/lib/open-note-explain"
import type { OpenTab } from "@/lib/shell-fixtures"

function createOpenTab(itemId: string): OpenTab {
  return { id: itemId, itemId }
}

function isNoteId(
  itemId: string,
  noteTitleById: Record<string, string>,
  notes: { _id: Id<"notes"> }[]
): itemId is Id<"notes"> {
  return itemId in noteTitleById || notes.some((note) => note._id === itemId)
}

function isChatId(
  itemId: string,
  chatTitleById: Record<string, string>,
  chats: { _id: Id<"chats"> }[]
): itemId is Id<"chats"> {
  return itemId in chatTitleById || chats.some((chat) => chat._id === itemId)
}

const CONVEX_AUTH_TOAST_KEY = "noema-toast-convex-auth"

export function WorkspaceShell() {
  return (
    <WorkspaceSessions>
      <NotesQueryHost>
        {(notesData) => (
          <ChatsQueryHost>
            {(chatsData) => (
              <ProjectsQueryHost>
                {(projectsData) => (
                  <WorkspaceShellBody
                    notesData={notesData}
                    chatsData={chatsData}
                    projectsData={projectsData}
                  />
                )}
              </ProjectsQueryHost>
            )}
          </ChatsQueryHost>
        )}
      </NotesQueryHost>
    </WorkspaceSessions>
  )
}

type WorkspaceShellBodyProps = {
  notesData: WorkspaceNotesValue
  chatsData: WorkspaceChatsValue
  projectsData: WorkspaceProjectsValue
}

function WorkspaceShellBody({
  notesData,
  chatsData,
  projectsData,
}: WorkspaceShellBodyProps) {
  const workspaceSession = useSession()
  const workspaceId = workspaceSession?.space._id
  const [dirtyMemory] = useState(() => new Set<string>())
  const [home, setHome] = useState(false)
  const add = useMutation(api.workspaceItems.add)
  const removeItem = useMutation(api.workspaceItems.remove)
  const reorder = useMutation(api.workspaceItems.reorder)
  const [jump, setJump] = useState<MessageJump | null>(null)
  const [target, setTarget] = useState<SearchHit | null>(null)
  const [isDraftingFolder, setIsDraftingFolder] = useState(false)
  const { notes, notesById, noteTitleById } = notesData
  const { chats, chatsById: workspaceChats, chatTitleById } = chatsData
  const {
    projects,
    archivedProjects,
    projectsById,
    projectNameById,
    isLoading: projectsLoading,
  } = projectsData

  const { setTheme } = useTheme()
  const [searchQuestion, setSearchQuestion] = useState<{
    id: string
    text: string
  } | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const mobile = useIsMobile()
  const [desktopOpen, setDesktopOpen] = useState(true)
  const [drawerOpen, setDrawerOpen] = useState(false)
  useEffect(() => {
    if (mobile && workspaceSession?.active && workspaceSession.direction)
      setDrawerOpen(true)
  }, [mobile, workspaceSession?.active, workspaceSession?.direction])
  const sidebarOpen = !mobile && desktopOpen
  const setSidebarOpen = mobile ? setDrawerOpen : setDesktopOpen
  const [panelMode, setPanelMode] = useState<PanelMode | null>(null)
  const setChatOpen = useCallback(
    (open: boolean) => setPanelMode(open ? "chat" : null),
    []
  )
  const tabsKey = "noema:tabs:" + workspaceId
  const [loaded] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(tabsKey) ?? "null")
      if (workspaceId && Array.isArray(saved?.tabs))
        return saved as { tabs: SearchHit[]; focused: string | null }
    } catch {
      /* Ignore stale browser storage. */
    }
    return { tabs: [], focused: null }
  })
  const [focusedId, setFocusedId] = useState<string | null>(loaded.focused)
  const [openTabs, setOpenTabs] = useState<OpenTab[]>(() =>
    loaded.tabs.map((hit) => createOpenTab(hit.id))
  )
  useEffect(() => {
    for (const hit of loaded.tabs) {
      if (hit.kind === "note") notesData.include(hit.id as Id<"notes">)
      if (hit.kind === "chat") chatsData.include(hit.id as Id<"chats">)
    }
  }, [loaded, notesData.include, chatsData.include])
  useEffect(() => {
    if (
      !workspaceId ||
      notesData.isLoading ||
      chatsData.isLoading ||
      projectsLoading
    )
      return
    const tabs: SearchHit[] = []
    for (const { itemId: id } of openTabs) {
      if (isDraftNoteId(id) || isDraftChatId(id)) continue
      const kind =
        id in notesById
          ? "note"
          : id in workspaceChats
            ? "chat"
            : id in projectsById
              ? "folder"
              : null
      if (kind) tabs.push({ id: id as SearchHit["id"], kind, title: "" })
      else if (loaded.tabs.some((t) => t.id === id)) {
        if (
          notesData.extra[id] === undefined &&
          chatsData.extra[id] === undefined &&
          loaded.tabs.find((t) => t.id === id)?.kind !== "folder"
        )
          return
        setOpenTabs((old) => old.filter((t) => t.itemId !== id))
        if (focusedId === id) setFocusedId(null)
      }
    }
    try {
      localStorage.setItem(
        tabsKey,
        JSON.stringify({
          tabs,
          focused: tabs.some((t) => t.id === focusedId) ? focusedId : null,
        })
      )
    } catch {
      /* Storage unavailable. */
    }
  }, [
    workspaceId,
    tabsKey,
    loaded,
    openTabs,
    focusedId,
    notesData,
    chatsData,
    projectsLoading,
    notesById,
    workspaceChats,
    projectsById,
  ])

  const { userId, isSignedIn, isLoaded: clerkLoaded, getToken } = useClerkAuth()
  const { isAuthenticated, isLoading: convexAuthLoading } = useConvexAuth()
  const { preferences, update, saveFailed } = usePreferences(userId)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const autoTitle = useRef(preferences.autoTitle)
  autoTitle.current = preferences.autoTitle
  const shortcuts = useQuery(
    api.sidebar.getShortcuts,
    isAuthenticated ? { allRecent: true, workspaceId } : "skip"
  )
  const recordOpen = useMutation(api.sidebar.recordOpen)
  const setPinned = useMutation(api.sidebar.setPinned)
  const remember = useCallback(
    (id: Id<"notes" | "chats">) => {
      void recordOpen({ id, workspaceId }).catch((e) =>
        toastConvexError("Couldn’t add item to workspace", e)
      )
    },
    [recordOpen, workspaceId]
  )
  const createNoteMutation = useMutation(api.notes.create)
  const updateNoteMutation = useMutation(api.notes.update)
  const moveInSidebarMutation = useMutation(api.sidebar.move)
  const removeNoteMutation = useMutation(api.notes.remove)
  const createChatMutation = useMutation(api.chats.create)
  const removeChatMutation = useMutation(api.chats.remove)
  const createProjectMutation = useMutation(api.projects.create)
  const [isDeletingNote, setIsDeletingNote] = useState(false)
  const [isDeletingChat, setIsDeletingChat] = useState(false)
  const [isCreatingProject, setIsCreatingProject] = useState(false)
  const [pendingProjectFocusId, setPendingProjectFocusId] =
    useState<Id<"projects"> | null>(null)
  const [pendingNoteFocusId, setPendingNoteFocusId] =
    useState<Id<"notes"> | null>(null)
  const [pendingChatFocusId, setPendingChatFocusId] =
    useState<Id<"chats"> | null>(null)
  /** Right Ask Noema rail only; main pane chat uses `focusedChatId`. */
  const [panelChatId, setPanelChatId] = useState<string | null>(null)
  const [passage, setPassage] = useState<{
    noteId: Id<"notes">
    chatId: string
    text: string
  } | null>(null)
  const [pendingExplain, setPendingExplain] = useState<{
    id: number
    chatId: string
    text: string
  } | null>(null)
  const explainSeq = useRef(0)
  const explainRef = useRef<(noteId: Id<"notes">, text: string) => void>(
    () => undefined
  )
  const [returnNoteId, setReturnNoteId] = useState<Id<"notes"> | null>(null)
  const [expandedChatId, setExpandedChatId] = useState<string | null>(null)

  const clearExpandState = useCallback(() => {
    setReturnNoteId(null)
    setExpandedChatId(null)
  }, [])

  const [draftNotes, setDraftNotes] = useState<
    Partial<Record<string, DraftNoteSession>>
  >({})
  const [draftChats, setDraftChats] = useState<
    Partial<Record<string, DraftChatSession>>
  >({})
  const draftChatsRef = useRef(draftChats)
  draftChatsRef.current = draftChats
  const draftChatPromoteRef = useRef(new Map<string, Promise<string>>())
  const tabControllersRef = useRef(new Map<string, DraftTabController>())
  const noteTitleMetaRef = useRef(
    new Map<string, { userEditedTitle: boolean; aiTitleAttempted: boolean }>()
  )

  const registerTabController = useCallback(
    (tabId: string, controller: DraftTabController | null) => {
      if (controller) {
        tabControllersRef.current.set(tabId, controller)
      } else {
        tabControllersRef.current.delete(tabId)
      }
    },
    []
  )

  const displayNoteTitleById = useMemo(() => {
    const map: Record<string, string> = { ...noteTitleById }
    for (const draft of Object.values(draftNotes)) {
      if (draft) map[draft.draftId] = draftTabTitle(draft)
    }
    return map
  }, [draftNotes, noteTitleById])

  useEffect(() => {
    if (typeof sessionStorage === "undefined") return
    if (sessionStorage.getItem(CONVEX_AUTH_TOAST_KEY)) return
    if (!clerkLoaded || convexAuthLoading) return
    if (isSignedIn && !isAuthenticated) {
      sessionStorage.setItem(CONVEX_AUTH_TOAST_KEY, "1")
      toastConvexAuthMismatch()
    }
  }, [clerkLoaded, convexAuthLoading, isSignedIn, isAuthenticated])

  const focusedDraftId = useMemo(() => {
    if (!focusedId || !isDraftNoteId(focusedId)) return null
    return focusedId
  }, [focusedId])

  const focusedDraftChatId = useMemo(() => {
    if (!focusedId || !isDraftChatId(focusedId)) return null
    return focusedId
  }, [focusedId])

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
    if (!focusedId) return null
    if (pendingNoteFocusId && focusedId === pendingNoteFocusId) {
      return pendingNoteFocusId
    }
    return isNoteId(focusedId, noteTitleById, notes) ? focusedId : null
  }, [focusedId, noteTitleById, notes, pendingNoteFocusId])

  const chatOpen = Boolean(panelMode && focusedNoteId)
  const [snapshot, setSnapshot] = useState<{
    noteId: string
    id: Id<"noteVersions">
  } | null>(null)
  if (snapshot && (snapshot.noteId !== focusedId || panelMode !== "history"))
    setSnapshot(null)
  const [historyNote, setHistoryNote] = useState<string | null>(null)
  if (historyNote && (!panelMode || historyNote !== focusedNoteId))
    setHistoryNote(null)
  else if (
    panelMode === "history" &&
    focusedNoteId &&
    historyNote !== focusedNoteId
  )
    setHistoryNote(focusedNoteId)
  const versions = useQuery(
    api.noteVersions.listByNote,
    focusedNoteId && historyNote === focusedNoteId
      ? { noteId: focusedNoteId }
      : "skip"
  )
  const preview =
    panelMode === "history" && snapshot?.noteId === focusedNoteId
      ? versions?.find((v) => v._id === snapshot.id)
      : undefined
  const [live, setLive] = useState<{ id: string; body: string } | null>(null)
  const reportBody = useCallback(
    (body: string) => {
      if (focusedNoteId) setLive({ id: focusedNoteId, body })
    },
    [focusedNoteId]
  )

  const allProjects = useMemo(
    () => [...projects, ...archivedProjects],
    [archivedProjects, projects]
  )

  const focusedProjectId = useMemo((): Id<"projects"> | null => {
    if (!focusedId) return null
    if (pendingProjectFocusId && focusedId === pendingProjectFocusId) {
      return pendingProjectFocusId
    }
    return isProjectId(focusedId, projectNameById, allProjects)
      ? focusedId
      : null
  }, [allProjects, focusedId, pendingProjectFocusId, projectNameById])

  useEffect(() => {
    if (pendingProjectFocusId && pendingProjectFocusId in projectNameById) {
      setPendingProjectFocusId(null)
    }
  }, [pendingProjectFocusId, projectNameById])

  const focusedProject = focusedProjectId
    ? (projectsById[focusedProjectId] ?? null)
    : null

  const focusedChatId = useMemo((): Id<"chats"> | null => {
    if (!focusedId) return null
    if (pendingChatFocusId && focusedId === pendingChatFocusId) {
      return pendingChatFocusId
    }
    return isChatId(focusedId, chatTitleById, chats) ? focusedId : null
  }, [chatTitleById, chats, focusedId, pendingChatFocusId])

  const { chats: noteChats, isLoading: loadingNoteChats } = useNoteChats(
    chatOpen ? focusedNoteId : null
  )
  const chatsById = useMemo(() => {
    if (!noteChats.length) return workspaceChats
    const map = { ...workspaceChats }
    for (const chat of noteChats) map[chat._id] = chat
    return map
  }, [workspaceChats, noteChats])
  const effectivePanelChatId = useMemo(
    () =>
      resolveEffectivePanelChatId({
        focusedNoteId,
        panelChatId,
        chatsById,
        draftChats,
      }),
    [chatsById, draftChats, focusedNoteId, panelChatId]
  )

  const expanded = !!expandedChatId && expandedChatId === focusedId
  const composerId = expanded ? expandedChatId : effectivePanelChatId
  const convex = useConvex()
  const drafts = useMemo(
    () => new Map<string, ComposerDraft>(),
    [userId, workspaceId]
  )
  function draft(id: string, initial = "") {
    let value = drafts.get(id)
    if (!value) {
      value = { text: initial, files: [] }
      drafts.set(id, value)
    }
    return value
  }
  const composerDraft = draft(composerId ?? focusedNoteId ?? "panel")
  if (
    passage &&
    !(
      expanded &&
      passage.chatId === expandedChatId &&
      passage.noteId === returnNoteId
    ) &&
    (passage.noteId !== focusedNoteId ||
      passage.chatId !== effectivePanelChatId ||
      !chatOpen)
  )
    setPassage(null)

  const activeChatId = useMemo(
    () =>
      sidebarActiveChatId(
        chatOpen ? effectivePanelChatId : null,
        focusedChatId
      ),
    [chatOpen, effectivePanelChatId, focusedChatId]
  )

  const expandPanelChat = useCallback(() => {
    if (!effectivePanelChatId || !focusedNoteId) return
    if (!isDraftChatId(effectivePanelChatId))
      remember(effectivePanelChatId as Id<"chats">)
    setReturnNoteId(focusedNoteId)
    setExpandedChatId(effectivePanelChatId)
    setFocusedId(effectivePanelChatId)
    setPanelChatId(null)
    setChatOpen(false)
  }, [focusedNoteId, effectivePanelChatId, remember])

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
    const next = resolveEffectivePanelChatId({
      focusedNoteId,
      panelChatId,
      chatsById,
      draftChats,
    })
    if (next !== panelChatId) {
      setPanelChatId(next)
    }
  }, [chatsById, draftChats, focusedNoteId, panelChatId])

  const promotedDraft = useRef<{ noteId: string; resume: DraftResume } | null>(
    null
  )
  const takeDraft = useCallback((noteId: string) => {
    const pending = promotedDraft.current
    if (pending?.noteId !== noteId) return
    promotedDraft.current = null
    return pending.resume
  }, [])
  const promoteDraft = useCallback(
    async (draftId: string, title: string, body: string) => {
      const draft = draftNotes[draftId]
      const noteId = await createNoteMutation({
        workspaceId,
        title: title.trim(),
        body,
        ...(draft?.projectId !== undefined
          ? { projectId: draft.projectId }
          : {}),
      })
      setDraftNotes((prev) => {
        const next = { ...prev }
        delete next[draftId]
        return next
      })
      // Capture edits made while the initial create request was in flight.
      const resume = tabControllersRef.current
        .get(draftId)
        ?.captureDraft?.(title, body)
      if (resume) promotedDraft.current = { noteId, resume }
      tabControllersRef.current.delete(draftId)
      setOpenTabs((tabs) =>
        tabs.map((tab) =>
          tab.itemId === draftId ? createOpenTab(noteId) : tab
        )
      )
      if (focusedId === draftId) {
        setFocusedId(noteId)
      }
      remember(noteId)
      setPendingNoteFocusId(noteId)
      noteTitleMetaRef.current.set(noteId, {
        userEditedTitle: title.trim().length > 0,
        aiTitleAttempted: false,
      })
      return noteId
    },
    [workspaceId, createNoteMutation, draftNotes, focusedId, remember]
  )

  const finalizeNoteTitleIfNeeded = useCallback(
    async (
      noteId: Id<"notes">,
      snap: ReturnType<DraftTabController["getSnapshot"]>
    ) => {
      const titlesEnabled = () => autoTitle.current
      if (!titlesEnabled()) return
      const meta = noteTitleMetaRef.current.get(noteId)
      let aiAttempted = snap.aiTitleAttempted || meta?.aiTitleAttempted === true
      const markAiAttempted = () => {
        aiAttempted = true
        const existing = noteTitleMetaRef.current.get(noteId)
        noteTitleMetaRef.current.set(noteId, {
          userEditedTitle: existing?.userEditedTitle ?? snap.userEditedTitle,
          aiTitleAttempted: true,
        })
      }
      const resolved = await resolveNoteTitleForClose({
        title: snap.title,
        body: snap.body,
        userEditedTitle: snap.userEditedTitle || meta?.userEditedTitle === true,
        aiTitleAttempted: aiAttempted,
        noteId,
        getToken: () => getToken({ template: "convex" }),
        markAiAttempted,
      })
      if (!resolved || !titlesEnabled()) return
      await updateNoteMutation({ noteId, title: resolved })
    },
    [getToken, updateNoteMutation]
  )

  const inheritedProjectId = useMemo(() => {
    const id = inheritProjectId({
      focusedProjectId,
      focusedNoteProjectId:
        focusedNoteId && focusedNoteId in notesById
          ? notesById[focusedNoteId].projectId
          : undefined,
    })
    return id ? (id as Id<"projects">) : undefined
  }, [focusedNoteId, focusedProjectId, notesById])

  const createNote = useCallback(() => {
    if (!isAuthenticated) {
      toastConvexError(
        "Couldn't create note",
        new Error("Not signed in to Convex")
      )
      return
    }
    setHome(false)
    const session = createDraftSession(home ? undefined : inheritedProjectId)
    setDraftNotes((prev) => ({ ...prev, [session.draftId]: session }))
    setFocusedId(session.draftId)
  }, [home, inheritedProjectId, isAuthenticated])

  const moveInSidebar = useCallback(
    async (patch: SidebarMovePatch) => {
      if (!isAuthenticated) {
        throw new Error("Not signed in to Convex")
      }
      if (workspaceId && !patch.projectId && patch.siblingOrders.length) {
        const id = (
          patch.item.kind === "note" ? patch.item.noteId : patch.item.chatId
        ) as Id<"notes" | "chats">
        const peers = patch.siblingOrders.map((s) =>
          s.kind === "note"
            ? s.noteId
            : s.kind === "chat"
              ? s.chatId
              : s.projectId
        )
        const after = peers[peers.indexOf(id) - 1] as
          SearchHit["id"] | undefined
        if (patch.fromFolder) {
          await moveInSidebarMutation({
            workspaceId,
            projectId: null,
            siblingOrders: [],
            item:
              patch.item.kind === "note"
                ? { kind: "note", noteId: patch.item.noteId as Id<"notes"> }
                : { kind: "chat", chatId: patch.item.chatId as Id<"chats"> },
          })
        }
        await reorder({ workspaceId, id, after: after ?? null })
        return
      }
      await moveInSidebarMutation({
        workspaceId,
        item:
          patch.item.kind === "note"
            ? { kind: "note", noteId: patch.item.noteId as Id<"notes"> }
            : { kind: "chat", chatId: patch.item.chatId as Id<"chats"> },
        projectId: patch.projectId as Id<"projects"> | null,
        siblingOrders: (workspaceId && !patch.projectId
          ? []
          : patch.siblingOrders
        ).map((sibling) => {
          if (sibling.kind === "note") {
            return {
              kind: "note" as const,
              noteId: sibling.noteId as Id<"notes">,
              sidebarOrder: sibling.sidebarOrder,
            }
          }
          if (sibling.kind === "chat") {
            return {
              kind: "chat" as const,
              chatId: sibling.chatId as Id<"chats">,
              sidebarOrder: sibling.sidebarOrder,
            }
          }
          return {
            kind: "project" as const,
            projectId: sibling.projectId as Id<"projects">,
            sidebarOrder: sibling.sidebarOrder,
          }
        }),
      })
    },
    [isAuthenticated, moveInSidebarMutation, workspaceId, reorder]
  )

  const commitDraftChatPromotion = useCallback(
    (draftId: string) => {
      if (!isDraftChatId(draftId)) return
      const session = draftChatsRef.current[draftId]
      const chatId = session?.promotedChatId
      if (!chatId) return

      setDraftChats((prev) => {
        if (!(draftId in prev)) return prev
        const next = { ...prev }
        delete next[draftId]
        return next
      })
      setOpenTabs((tabs) =>
        tabs.map((tab) =>
          tab.itemId === draftId ? createOpenTab(chatId) : tab
        )
      )
      if (focusedId === draftId) {
        setExpandedChatId((current) => (current === draftId ? chatId : current))
        setFocusedId(chatId)
      }
      if (panelChatId === draftId) {
        setPanelChatId(chatId)
      }
      remember(chatId)
      setPendingChatFocusId(chatId)
    },
    [focusedId, panelChatId, remember]
  )

  const ensureChatId = useCallback(
    async (id: string): Promise<string> => {
      const sourceId = isDraftChatId(id)
        ? draftChatsRef.current[id]?.noteId
        : id in chatsById
          ? chatsById[id as Id<"chats">].noteId
          : undefined
      if (sourceId) await flushOpenNoteEditor(sourceId)
      if (!isDraftChatId(id)) {
        return id
      }

      const inFlight = draftChatPromoteRef.current.get(id)
      if (inFlight) {
        return inFlight
      }

      const run = async (): Promise<string> => {
        const session = draftChatsRef.current[id]
        if (!session) {
          throw new Error("Draft chat not found")
        }
        if (session.promotedChatId) {
          return session.promotedChatId
        }

        let projectId = session.projectId
        if (session.noteId && projectId === undefined) {
          if (session.noteId in notesById)
            projectId = notesById[session.noteId].projectId
        }

        const chatId = await createChatMutation({
          workspaceId,
          title: DEFAULT_NEW_CHAT_TITLE,
          noteId: session.noteId,
          ...(projectId !== undefined ? { projectId } : {}),
        })

        setDraftChats((prev) => {
          const existing = prev[id]
          if (!existing) return prev
          return {
            ...prev,
            [id]: { ...existing, promotedChatId: chatId },
          }
        })

        return chatId
      }

      const promise = run().finally(() => {
        draftChatPromoteRef.current.delete(id)
      })
      draftChatPromoteRef.current.set(id, promise)
      return promise
    },
    [workspaceId, createChatMutation, notesById, chatsById]
  )

  const createChat = useCallback(
    (options?: { noteId?: Id<"notes">; projectId?: Id<"projects"> }) => {
      if (!isAuthenticated) {
        toastConvexError(
          "Couldn't create chat",
          new Error("Not signed in to Convex")
        )
        return
      }
      let projectId = options?.projectId
      if (options?.noteId && projectId === undefined) {
        if (options.noteId in notesById)
          projectId = notesById[options.noteId].projectId
      }
      if (projectId === undefined && !options?.noteId) {
        projectId = home ? undefined : inheritedProjectId
      }
      const session = createDraftChatSession({
        noteId: options?.noteId,
        projectId,
      })
      setDraftChats((prev) => ({ ...prev, [session.draftId]: session }))
      if (options?.noteId) {
        setPanelChatId(session.draftId)
        setChatOpen(true)
      } else {
        clearExpandState()
        setFocusedId(session.draftId)
        setChatOpen(false)
      }
      return session.draftId
    },
    [home, clearExpandState, inheritedProjectId, isAuthenticated, notesById]
  )

  explainRef.current = (noteId, text) => {
    if (!isAuthenticated) return
    let chatId: string | null = null
    if (
      panelChatId &&
      isDraftChatId(panelChatId) &&
      panelChatId in draftChats
    ) {
      const draft = draftChats[panelChatId]
      if (draft?.noteId === noteId) chatId = panelChatId
    } else if (panelChatId && panelChatId in chatsById) {
      const chat = chatsById[panelChatId as Id<"chats">]
      if (chat.noteId === noteId) chatId = panelChatId
    }
    if (!chatId) {
      const created = createChat({ noteId })
      if (!created) return
      chatId = created
    } else {
      setPanelChatId(chatId)
      setChatOpen(true)
    }
    setPendingExplain({
      id: explainSeq.current + 1,
      chatId,
      text,
    })
    explainSeq.current += 1
  }

  useEffect(() => {
    registerNoteExplain((noteId, text) => {
      explainRef.current(noteId as Id<"notes">, text)
    })
    return () => registerNoteExplain(null)
  }, [])

  const createProject = useCallback(
    async (name: string) => {
      if (isCreatingProject) {
        throw new Error("Already creating a project")
      }
      if (!isAuthenticated) {
        const error = new Error("Not signed in to Convex")
        toastConvexError("Couldn't create project", error)
        throw error
      }
      const trimmed = name.trim()
      if (!trimmed) {
        throw new Error("Project name is required")
      }
      setIsCreatingProject(true)
      try {
        const projectId = await createProjectMutation({
          workspaceId,
          name: trimmed,
        })
        setHome(false)
        setPendingProjectFocusId(projectId)
        setFocusedId(projectId)
      } catch (error) {
        toastConvexError("Couldn't create project", error)
        throw error
      } finally {
        setIsCreatingProject(false)
      }
    },
    [workspaceId, createProjectMutation, isAuthenticated, isCreatingProject]
  )

  const createNoteInProject = useCallback(
    (projectId: Id<"projects">) => {
      if (!isAuthenticated) return
      const session = createDraftSession(projectId)
      setDraftNotes((prev) => ({ ...prev, [session.draftId]: session }))
      setFocusedId(session.draftId)
    },
    [isAuthenticated]
  )

  const onDraftFieldsChange = useCallback(
    (
      draftId: string,
      fields: Pick<
        DraftNoteSession,
        "title" | "body" | "userEditedTitle" | "aiTitleAttempted"
      >
    ) => {
      setDraftNotes((prev) => {
        const existing = prev[draftId]
        if (!existing) return prev
        return {
          ...prev,
          [draftId]: {
            ...existing,
            ...fields,
          },
        }
      })
    },
    []
  )

  const createChatInProject = useCallback(
    (projectId: Id<"projects">) => {
      createChat({ projectId })
    },
    [createChat]
  )

  const createNoteChat = useCallback(() => {
    if (!focusedNoteId) return
    createChat({ noteId: focusedNoteId })
  }, [createChat, focusedNoteId])

  const deleteNote = useCallback(
    async (noteId: Id<"notes">, memoryToken?: string) => {
      if (isDeletingNote) return
      if (!isAuthenticated) {
        toastConvexError(
          "Couldn't delete note",
          new Error("Not signed in to Convex")
        )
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
          const nextFocusId =
            remainingTabs.length > 0
              ? (remainingTabs[Math.min(closedIndex, remainingTabs.length - 1)]
                  ?.itemId ?? null)
              : null
          flushSync(() => setFocusedId(nextFocusId))
        }

        await removeNoteMutation({ noteId, memoryToken })

        setOpenTabs((tabs) => tabs.filter((tab) => tab.itemId !== noteId))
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
    ]
  )

  const deleteChat = useCallback(
    async (chatId: Id<"chats">, memoryToken?: string) => {
      if (isDeletingChat) return
      if (!isAuthenticated) {
        toastConvexError(
          "Couldn't delete chat",
          new Error("Not signed in to Convex")
        )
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
          const nextFocusId =
            remainingTabs.length > 0
              ? (remainingTabs[Math.min(closedIndex, remainingTabs.length - 1)]
                  ?.itemId ?? null)
              : null
          flushSync(() => setFocusedId(nextFocusId))
        }

        await removeChatMutation({ chatId, memoryToken })

        setOpenTabs((tabs) => tabs.filter((tab) => tab.itemId !== chatId))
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
    ]
  )

  const selectNote = useCallback(
    (noteId: Id<"notes">) => {
      remember(noteId)
      setFocusedId(noteId)
    },
    [remember]
  )

  useEffect(() => {
    registerOpenNote((noteId, mode, version) => {
      setSnapshot(version ? { noteId, id: version } : null)
      if (mode) setPanelMode(mode)
      selectNote(noteId as Id<"notes">)
    })
    return () => registerOpenNote(null)
  }, [selectNote])

  const selectProject = useCallback(
    (projectId: Id<"projects">) => {
      if (workspaceId)
        void add({ workspaceId, id: projectId }).catch((e) =>
          toastConvexError("Couldn't add folder", e)
        )
      clearExpandState()
      setFocusedId(projectId)
      setPanelChatId(null)
      setChatOpen(false)
    },
    [clearExpandState, workspaceId, add]
  )

  useEffect(() => {
    if (
      jump &&
      focusedId !== jump.chatId &&
      effectivePanelChatId !== jump.chatId
    )
      setJump(null)
  }, [jump, focusedId, effectivePanelChatId])

  const selectChat = useCallback(
    (chatId: Id<"chats">) => {
      remember(chatId)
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
    [chatsById, clearExpandState, noteTitleById, remember]
  )

  const selectChatInPanel = useCallback(
    (chatId: Id<"chats"> | string) => {
      if (!isDraftChatId(chatId)) {
        remember(chatId as Id<"chats">)
        chatsData.include(chatId as Id<"chats">)
      }
      setPanelChatId(chatId)
      setChatOpen(true)
    },
    [remember, chatsData.include]
  )

  const startingChat = useRef<string | null>(null)
  useEffect(() => {
    if (
      panelMode !== "chat" ||
      !focusedNoteId ||
      !isAuthenticated ||
      effectivePanelChatId
    ) {
      startingChat.current = null
      return
    }
    if (loadingNoteChats || startingChat.current === focusedNoteId) return
    startingChat.current = focusedNoteId
    if (noteChats[0]) setPanelChatId(noteChats[0]._id)
    else createNoteChat()
  }, [
    panelMode,
    focusedNoteId,
    isAuthenticated,
    effectivePanelChatId,
    loadingNoteChats,
    noteChats,
    createNoteChat,
  ])

  const selectTab = useCallback(
    (itemId: string) => {
      if (itemId.startsWith("memory:") || isDraftChatId(itemId)) {
        if (itemId === expandedChatId) return
        clearExpandState()
        setFocusedId(itemId)
        setPanelChatId(null)
        setChatOpen(false)
        return
      }
      if (isChatId(itemId, chatTitleById, chats)) {
        selectChat(itemId)
        return
      }
      if (isProjectId(itemId, projectNameById, allProjects)) {
        selectProject(itemId)
        return
      }
      clearExpandState()
      if (isDraftNoteId(itemId)) setFocusedId(itemId)
      else selectNote(itemId as Id<"notes">)
    },
    [
      expandedChatId,
      allProjects,
      chatTitleById,
      chats,
      clearExpandState,
      projectNameById,
      selectNote,
      selectChat,
      selectProject,
    ]
  )

  const closeTab = useCallback(
    async (itemId: string) => {
      if (itemId === expandedChatId) {
        clearExpandState()
      }

      if (dirtyMemory.has(itemId)) {
        setFocusedId(itemId)
        return
      }
      let tabCloseId = itemId
      const controller = tabControllersRef.current.get(itemId)

      if (isDraftNoteId(itemId)) {
        if (controller) {
          await controller.flush()
        }
        const snap = controller?.getSnapshot() ?? {
          title: draftNotes[itemId]?.title ?? "",
          body: draftNotes[itemId]?.body ?? "",
          userEditedTitle: draftNotes[itemId]?.userEditedTitle ?? false,
          aiTitleAttempted: draftNotes[itemId]?.aiTitleAttempted ?? false,
          promotedNoteId: null,
        }
        if (isDraftContentEmpty(snap)) {
          setDraftNotes((prev) => {
            const next = { ...prev }
            delete next[itemId]
            return next
          })
          tabControllersRef.current.delete(itemId)
        } else {
          try {
            let noteId = snap.promotedNoteId
            if (!noteId) {
              noteId = await promoteDraft(itemId, snap.title, snap.body)
            }
            const liveSnap = tabControllersRef.current
              .get(noteId)
              ?.getSnapshot()
            await finalizeNoteTitleIfNeeded(
              noteId,
              liveSnap ?? { ...snap, promotedNoteId: noteId }
            )
          } catch (error) {
            toastConvexError("Couldn't save note", error)
            return
          }
        }
      } else if (isNoteId(itemId, noteTitleById, notes)) {
        if (controller) {
          await controller.flush()
          const snap = controller.getSnapshot()
          await finalizeNoteTitleIfNeeded(itemId, snap)
        }
      } else if (isDraftChatId(itemId)) {
        const promotedId = draftChats[itemId]?.promotedChatId
        if (promotedId) {
          commitDraftChatPromotion(itemId)
          tabCloseId = promotedId
        } else {
          setDraftChats((prev) => {
            if (!(itemId in prev)) return prev
            const next = { ...prev }
            delete next[itemId]
            return next
          })
          if (panelChatId === itemId) {
            setPanelChatId(null)
          }
        }
      }

      setOpenTabs((tabs) => {
        const closedIndex = tabs.findIndex((tab) => tab.itemId === tabCloseId)
        const next = tabs.filter((tab) => tab.itemId !== tabCloseId)
        if (focusedId === tabCloseId || focusedId === itemId) {
          const nextFocus =
            next.length > 0
              ? (next[Math.min(closedIndex, next.length - 1)]?.itemId ?? null)
              : null
          setFocusedId(nextFocus)
        }
        return next
      })
    },
    [
      clearExpandState,
      draftChats,
      draftNotes,
      expandedChatId,
      finalizeNoteTitleIfNeeded,
      focusedId,
      noteTitleById,
      notes,
      commitDraftChatPromotion,
      dirtyMemory,
      panelChatId,
      promoteDraft,
    ]
  )

  useEffect(() => {
    if (!focusedId) return
    setOpenTabs((tabs) => {
      if (tabs.some((tab) => tab.itemId === focusedId)) return tabs
      return [...tabs, createOpenTab(focusedId)]
    })
  }, [focusedId])

  // Stop listening to search hits once their tabs and chat panels are closed.
  useEffect(() => {
    if (target) return
    const open = new Set(openTabs.map((tab) => tab.itemId))
    if (focusedId) open.add(focusedId)
    if (panelChatId) open.add(panelChatId)
    if (returnNoteId) open.add(returnNoteId)
    notesData.retain(open)
    chatsData.retain(open)
  }, [
    openTabs,
    focusedId,
    panelChatId,
    returnNoteId,
    target,
    notesData.retain,
    chatsData.retain,
  ])

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((open) => !open)
  }, [setSidebarOpen])

  useEffect(() => {
    if (!target) return
    if (target.kind === "folder") {
      selectProject(target.id as Id<"projects">)
    } else if (target.kind === "note") {
      const id = target.id as Id<"notes">
      if (!(id in notesById) && notesData.extra[id] === undefined) return
      if (id in notesById) selectNote(id)
      else toastConvexError("Couldn't open note", new Error("Note unavailable"))
    } else {
      const id = target.id as Id<"chats">
      const chat = id in chatsById ? chatsById[id] : null
      if (!chat && chatsData.extra[id] === undefined) return
      if (
        chat?.noteId &&
        !(chat.noteId in notesById) &&
        notesData.extra[chat.noteId] === undefined
      ) {
        notesData.include(chat.noteId)
        return
      }
      if (chat) {
        selectChat(id)
        setJump(
          target.messageId ? { chatId: id, messageId: target.messageId } : null
        )
      } else
        toastConvexError("Couldn't open chat", new Error("Chat unavailable"))
    }
    setTarget(null)
  }, [
    target,
    notesData,
    chatsData,
    notesById,
    chatsById,
    selectNote,
    selectChat,
    selectProject,
  ])

  const panelAvailable = Boolean(
    isAuthenticated && (focusedNoteId || focusedChatId || focusedProjectId)
  )
  const panelOpen = panelAvailable && panelMode !== null
  useEffect(() => {
    if (!panelMode || !focusedNoteId) return
    try {
      localStorage.setItem("noema.panel.mode", panelMode)
    } catch {
      /* Storage is optional. */
    }
  }, [panelMode, focusedNoteId])
  const togglePanel = useCallback(() => {
    if (!panelAvailable) return
    if (panelOpen) {
      setPanelMode(null)
      return
    }
    let mode: PanelMode = "chat"
    try {
      const value = localStorage.getItem("noema.panel.mode")
      if (value === "properties" || value === "history") mode = value
    } catch {
      /* Use chat by default. */
    }
    const selected = preferences.panel === "last" ? mode : preferences.panel
    setPanelMode(focusedNoteId ? selected : "properties")
  }, [panelOpen, panelAvailable, focusedNoteId, preferences.panel])
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.isComposing || event.repeat || settingsOpen) return
      if (userId && (event.metaKey || event.ctrlKey) && event.key === ",") {
        event.preventDefault()
        setSearchOpen(false)
        setDrawerOpen(false)
        setSettingsOpen(true)
        return
      }
      if (event.metaKey && event.key === ".") {
        event.preventDefault()
        togglePanel()
      }
      if (event.metaKey && event.key === "\\") {
        event.preventDefault()
        toggleSidebar()
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [toggleSidebar, togglePanel, settingsOpen, userId])

  const focusedNoteTitle = focusedNoteId
    ? noteTitleById[focusedNoteId]
    : undefined
  const effectivePanelChat = effectivePanelChatId
    ? isDraftChatId(effectivePanelChatId)
      ? undefined
      : chatsById[effectivePanelChatId as Id<"chats">]
    : undefined

  if (searchQuestion && searchQuestion.id !== focusedDraftChatId)
    setSearchQuestion(null)
  const account = isAuthenticated ? (userId ?? null) : null
  const pins = shortcuts?.pins ?? []
  const recent = shortcuts?.recent ?? []
  const pinId =
    focusedChatId ??
    focusedNoteId ??
    (focusedProject?.archived ? null : focusedProjectId)
  function toggle(id: SearchHit["id"]) {
    const pinned = !pins.some((pin) => pin.id === id)
    if (account && pinned && pins.length === 0) {
      try {
        localStorage.removeItem(sidebarSectionKey(account, "Pinned"))
      } catch {
        /* Optional storage. */
      }
    }
    void setPinned({ id, pinned, workspaceId }).catch((error) =>
      toastConvexError("Couldn't update pin", error)
    )
  }
  function openItem(hit: SearchHit) {
    setHome(false)
    if (hit.kind === "note") notesData.include(hit.id as Id<"notes">)
    if (hit.kind === "chat") chatsData.include(hit.id as Id<"chats">)
    setTarget(hit)
  }
  function openMention(mention: MentionTarget) {
    openItem({
      id: mention.id as SearchHit["id"],
      kind: mention.kind,
      title: mention.title || "Untitled",
    })
  }

  const searchTrigger = (
    <SearchTrigger
      iconOnly
      disabled={!account}
      onClick={() => {
        setDrawerOpen(false)
        setSearchOpen(true)
      }}
    />
  )
  const historyControls = useWorkspaceHistory(focusedId, openTabs, (id) => {
    setDrawerOpen(false)
    setHome(false)
    selectTab(id)
  })
  const storageAccount =
    workspaceSession && !workspaceSession.space.isDefault
      ? account + ":" + workspaceId
      : account
  async function beforeSwitch() {
    await Promise.all(
      [...tabControllersRef.current.values()].map((c) => c.flush())
    )
  }
  async function beforeDelete() {
    await beforeSwitch()
    if (
      dirtyMemory.size ||
      Object.keys(draftNotes).length ||
      Object.keys(draftChats).length ||
      composerDraft.text ||
      composerDraft.files.length ||
      document.querySelector(
        "[data-workspace-active] [data-unsent], [data-workspace-active] [data-save-error]"
      )
    ) {
      toastConvexError(
        "Save or close your drafts before deleting this workspace",
        new Error("Unsaved work")
      )
      return false
    }
    return true
  }
  const actions = {
    pins,
    toggle,
    remove: workspaceId
      ? (id: SearchHit["id"]) => {
          void removeItem({ workspaceId, id }).catch((e) =>
            toastConvexError("Couldn't remove item", e)
          )
        }
      : undefined,
  }
  const sidebar = (
    <aside className="h-full min-h-0">
      <AppSidebar
        onSettings={() => {
          setDrawerOpen(false)
          setSettingsOpen(true)
        }}
        searchTrigger={searchTrigger}
        onToggleSidebar={toggleSidebar}
        beforeSwitch={beforeSwitch}
        beforeDelete={beforeDelete}
        onHome={
          workspaceId
            ? () => {
                setDrawerOpen(false)
                setHome(true)
              }
            : undefined
        }
        key={storageAccount}
        account={storageAccount ?? ""}
        actions={actions}
        recent={recent}
        onOpenItem={(item) => {
          setDrawerOpen(false)
          openItem(item)
        }}
        isDraftingFolder={isDraftingFolder}
        setIsDraftingFolder={setIsDraftingFolder}
        isAuthenticated={isAuthenticated}
        convexAuthLoading={convexAuthLoading}
        focusedNoteId={focusedNoteId}
        onSelectNote={(item) => {
          setDrawerOpen(false)
          openItem({ kind: "note", id: item, title: "" })
        }}
        onCreateNote={() => {
          setDrawerOpen(false)
          setHome(false)
          createNote()
        }}
        createNotePending={false}
        focusedChatId={activeChatId}
        onSelectChat={(item) => {
          setDrawerOpen(false)
          openItem({ kind: "chat", id: item, title: "" })
        }}
        onCreateChat={() => {
          setDrawerOpen(false)
          setHome(false)
          createChat()
        }}
        createChatPending={false}
        historyControls={historyControls}
        projects={projects}
        archivedProjects={
          workspaceSession?.space.isDefault ? archivedProjects : []
        }
        projectsLoading={projectsLoading}
        focusedProjectId={focusedProjectId}
        onSelectProject={(item) => {
          setDrawerOpen(false)
          openItem({ kind: "folder", id: item, title: "" })
        }}
        onCreateProject={createProject}
        createProjectPending={isCreatingProject}
        onMove={moveInSidebar}
      />
    </aside>
  )
  const workspace = (
    <div
      data-workspace-active={workspaceSession?.active ? "" : undefined}
      data-width={preferences.width}
      data-size={preferences.size}
      className="shell-unified-window flex h-dvh w-full min-w-0 flex-col"
    >
      {mobile && (
        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetContent
            side="left"
            showCloseButton={false}
            className="data-[side=left]:w-[min(320px,90vw)] gap-0 motion-reduce:transition-none"
          >
            <SheetTitle className="sr-only">Workspace navigation</SheetTitle>
            {sidebar}
          </SheetContent>
        </Sheet>
      )}
      <WorkspaceSearchDialog
        open={searchOpen}
        onOpenChange={(open) => {
          if (open) setDrawerOpen(false)
          setSearchOpen(open)
        }}
        account={account}
        recent={recent.slice(0, 5)}
        onToggleSidebar={toggleSidebar}
        onTogglePanel={panelAvailable ? togglePanel : undefined}
        onToggleTheme={() =>
          setTheme(
            document.documentElement.classList.contains("dark")
              ? "light"
              : "dark"
          )
        }
        noteActions={
          focusedNoteId
            ? {
                open: setPanelMode,
                pinned: pins.some((pin) => pin.id === focusedNoteId),
                togglePin: shortcuts ? () => toggle(focusedNoteId) : undefined,
              }
            : undefined
        }
        onCreateNamedNote={async (title) => {
          try {
            const id = await createNoteMutation({
              workspaceId,
              title,
              body: "",
              projectId: inheritedProjectId,
            })
            noteTitleMetaRef.current.set(id, {
              userEditedTitle: true,
              aiTitleAttempted: false,
            })
            notesData.include(id)
            setPendingNoteFocusId(id)
            selectNote(id)
          } catch (error) {
            toastConvexError("Couldn't create note", error)
            throw error
          }
        }}
        onAskQuery={(text) => {
          setHome(false)
          const id = createChat()
          if (id) setSearchQuestion({ id, text })
        }}
        onNewNote={createNote}
        onNewChat={() => {
          setHome(false)
          createChat()
        }}
        onNewFolder={() => {
          setSidebarOpen(true)
          setIsDraftingFolder(true)
        }}
        onSelect={openItem}
      />
      <Resizable
        key={userId}
        autoSaveId={userId ? "noema:layout:" + userId : undefined}
        className="flex min-h-0 min-w-0 flex-1"
      >
        {sidebarOpen ? (
          <ResizablePanel
            id="sidebar"
            defaultSize="288px"
            minSize="220px"
            maxSize="400px"
            className="shell-pane-inset"
          >
            {sidebar}
          </ResizablePanel>
        ) : null}
        {sidebarOpen && (
          <ResizableHandle
            aria-label="Resize sidebar"
            className="w-px shrink-0 bg-border/60 hover:bg-ring focus-visible:bg-ring"
          />
        )}
        <ResizablePanel
          id="workspace"
          className="relative flex min-h-0 min-w-0 @container/workspace"
        >
          <section className="shell-pane-inset flex min-h-0 min-w-0 flex-1 flex-col">
            {home && workspaceSession && (
              <WorkspaceHome
                space={workspaceSession.space}
                actions={actions}
                open={openItem}
                close={() => setHome(false)}
                newNote={() => {
                  setHome(false)
                  createNote()
                }}
                newChat={() => {
                  setHome(false)
                  createChat()
                }}
                toggleSidebar={toggleSidebar}
              />
            )}
            <Activity mode={home ? "hidden" : "visible"}>
              <MainArea
                preview={preview}
                onBackToCurrent={() => setSnapshot(null)}
                onLiveBody={panelMode === "properties" ? reportBody : undefined}
                historyControls={historyControls}
                collapsedSearch={
                  sidebarOpen || (mobile && drawerOpen) ? null : searchTrigger
                }
                onToggleSidebar={toggleSidebar}
                dirtyMemory={dirtyMemory}
                openTabs={openTabs}
                focusedId={focusedId}
                isAuthenticated={isAuthenticated}
                focusedNoteId={focusedNoteId}
                focusedChatId={focusedChatId}
                focusedProjectId={focusedProjectId}
                focusedProject={focusedProject}
                noteTitleById={displayNoteTitleById}
                focusedDraftId={focusedDraftId}
                draftProjectId={
                  focusedDraftId
                    ? draftNotes[focusedDraftId]?.projectId
                    : undefined
                }
                onOpenMention={openMention}
                registerTabController={registerTabController}
                onPromoteDraft={({ draftId, title, body }) =>
                  promoteDraft(draftId, title, body)
                }
                onDraftFieldsChange={onDraftFieldsChange}
                takeDraft={takeDraft}
                noteTitleMetaRef={noteTitleMetaRef}
                chatTitleById={chatTitleById}
                projectNameById={projectNameById}
                activeProjects={projects}
                chatsById={chatsById}
                onSelectTab={selectTab}
                onCloseTab={closeTab}
                onCreateNote={createNote}
                createNotePending={false}
                onAskSelection={(text) => {
                  if (!focusedNoteId || !isAuthenticated) return
                  const chatId =
                    effectivePanelChatId ??
                    createChat({ noteId: focusedNoteId })
                  if (!chatId) return
                  setChatOpen(true)
                  setPassage({ noteId: focusedNoteId, chatId, text })
                }}
                panelOpen={panelOpen}
                onTogglePanel={togglePanel}
                panelDisabled={!panelAvailable}
                showBackToNote={Boolean(
                  returnNoteId && expandedChatId && focusedId === expandedChatId
                )}
                onBackToNote={collapseExpandedChat}
                onOpenItem={openItem}
                onCreateNoteInProject={createNoteInProject}
                onCreateChatInProject={createChatInProject}
                expandedNote={
                  expanded && returnNoteId
                    ? {
                        source: {
                          id: returnNoteId,
                          title:
                            displayNoteTitleById[returnNoteId] || "Untitled",
                        },
                        draft: composerDraft,
                        passage: passage?.chatId === focusedId ? passage : null,
                        remove: (sent) =>
                          setPassage((current) =>
                            current === sent ? null : current
                          ),
                      }
                    : undefined
                }
                initialQuestion={searchQuestion?.text}
                focusedDraftChatId={focusedDraftChatId}
                ensureChatId={ensureChatId}
                onCommitDraftChat={commitDraftChatPromotion}
                createChatPending={false}
              />
            </Activity>
          </section>
          {panelOpen && !home && (
            <WorkspaceInspector
              source={focusedNoteId ?? focusedChatId}
              key={focusedId}
              previewing={!!preview}
              history={
                focusedNoteId && historyNote === focusedNoteId ? (
                  <NoteVersionHistory
                    versions={versions}
                    selected={preview?._id}
                    onSelect={(id) =>
                      setSnapshot(id ? { id, noteId: focusedNoteId } : null)
                    }
                  />
                ) : null
              }
              mode={focusedNoteId ? panelMode : "properties"}
              note={Boolean(focusedNoteId)}
              onMode={setPanelMode}
              onClose={() => setPanelMode(null)}
              kind={focusedNoteId ? "note" : focusedChatId ? "chat" : "folder"}
              pin={
                pinId && shortcuts
                  ? {
                      pinned: pins.some((pin) => pin.id === pinId),
                      toggle: () => toggle(pinId),
                    }
                  : null
              }
              remove={
                focusedNoteId && !isDeletingNote
                  ? (token) => void deleteNote(focusedNoteId, token)
                  : focusedChatId && !isDeletingChat
                    ? (token) => void deleteChat(focusedChatId, token)
                    : undefined
              }
              details={
                focusedNoteId ? (
                  <NoteDetails
                    key={focusedNoteId}
                    noteId={focusedNoteId}
                    liveBody={
                      live?.id === focusedNoteId ? live.body : undefined
                    }
                    onCopy={(id) => {
                      notesData.include(id)
                      setPendingNoteFocusId(id)
                      selectNote(id)
                    }}
                    onOpenItem={openMention}
                  />
                ) : (
                  <h2 className="text-[13px] font-medium break-words">
                    {focusedChatId
                      ? chatTitleById[focusedChatId]
                      : focusedProject?.name}
                  </h2>
                )
              }
            >
              <ChatPanel
                draft={composerDraft}
                focusedNoteTitle={focusedNoteTitle}
                effectivePanelChatId={effectivePanelChatId}
                panelChat={effectivePanelChat}
                onSelectChatInPanel={selectChatInPanel}
                onCreateNoteChat={createNoteChat}
                chats={noteChats}
                onExpand={expandPanelChat}
                ensureChatId={ensureChatId}
                onCommitDraftChat={commitDraftChatPromotion}
                pendingExplain={
                  pendingExplain &&
                  pendingExplain.chatId === effectivePanelChatId
                    ? { id: pendingExplain.id, text: pendingExplain.text }
                    : null
                }
                passage={passage}
                onRemovePassage={(sent) =>
                  setPassage((current) => (current === sent ? null : current))
                }
                onExplainConsumed={() => setPendingExplain(null)}
              />
            </WorkspaceInspector>
          )}
        </ResizablePanel>
      </Resizable>
    </div>
  )
  return (
    <MessageJumpContext.Provider value={jump}>
      <PreferencesContext.Provider value={preferences}>
        <MemoryContext.Provider
          value={(projectId) => {
            setDrawerOpen(false)
            setHome(false)
            selectTab("memory:" + (projectId ?? ""))
          }}
        >
          <MentionWorkspace.Provider
            value={{
              draft,
              open: openMention,
              search: async (text, chatId) => {
                const projectId =
                  (chatId && chatsById[chatId as Id<"chats">]?.projectId) ||
                  inheritedProjectId
                const hits = await convex.query(api.search.mentions, {
                  workspaceId,
                  projectId,
                  text,
                })
                return hits.filter((hit) => hit.id !== chatId)
              },
            }}
          >
            {workspace}
          </MentionWorkspace.Provider>
          {userId && (
            <SettingsPage
              open={settingsOpen}
              account={userId}
              update={update}
              saveFailed={saveFailed}
              onClose={() => setSettingsOpen(false)}
            />
          )}
        </MemoryContext.Provider>
      </PreferencesContext.Provider>
    </MessageJumpContext.Provider>
  )
}
