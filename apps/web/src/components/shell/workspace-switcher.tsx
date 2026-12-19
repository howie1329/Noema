import {
  Activity,
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { useConvexAuth, useQuery, useMutation } from "convex/react"
import { api } from "@convex/_generated/api"
import type { Doc, Id } from "@convex/_generated/dataModel"
import { MoreHorizontal, Plus } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  ShellDropdownMenuContent,
  ShellDropdownMenuItem,
} from "./shell-dropdown-menu"
import { toastConvexError } from "@/lib/toast-convex-error"

type Space = Doc<"workspaces">
type Session = {
  space: Space
  spaces: Space[]
  active: boolean
  editing: boolean
  direction: number
  gesture: { last: number; total: number; locked: boolean }
  select: (space: Space, edit?: boolean) => void
  endEdit: () => void
}
const Context = createContext<Session | null>(null)
export function useSession() {
  return useContext(Context)
}
export function useSpaceId() {
  return useSession()?.space._id
}

export function WorkspaceSessions({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useConvexAuth()
  const spaces = useQuery(api.workspaces.list, isAuthenticated ? {} : "skip")
  const ensure = useMutation(api.workspaces.ensureDefault)
  const [failed, setFailed] = useState(false)
  const initializing =
    spaces != null && (!spaces.length || !!spaces[0]?.backfill)
  useEffect(() => {
    if (!initializing || failed) return
    let cancelled = false
    async function migrate() {
      try {
        while (!cancelled && !(await ensure({}))) {
          /* Commit one page at a time. */
        }
      } catch (error) {
        if (!cancelled) {
          setFailed(true)
          toastConvexError("Couldn't prepare workspaces", error)
        }
      }
    }
    void migrate()
    return () => {
      cancelled = true
    }
  }, [initializing, failed, ensure])
  if (!spaces?.length)
    return (
      <div
        role="status"
        className="grid h-dvh place-items-center text-sm text-muted-foreground"
      >
        {failed ? (
          <button onClick={() => setFailed(false)}>
            Retry workspace setup
          </button>
        ) : (
          "Loading workspace…"
        )}
      </div>
    )
  return (
    <Sessions key={spaces[0].userId} spaces={spaces}>
      {children}
      {failed && (
        <button
          className="fixed bottom-4 right-4 rounded-md bg-background p-3 shadow"
          onClick={() => setFailed(false)}
        >
          Retry workspace setup
        </button>
      )}
    </Sessions>
  )
}

export function Sessions({
  children,
  spaces,
}: {
  children: ReactNode
  spaces: Space[]
}) {
  const key = "noema:active:" + spaces[0].userId
  const [current, setCurrent] = useState(() => {
    try {
      return (
        spaces.find((s) => s._id === localStorage.getItem(key)) ?? spaces[0]
      )
    } catch {
      return spaces[0]
    }
  })
  const active = spaces.find((s) => s._id === current._id) ?? spaces[0]
  const [visited, setVisited] = useState([active._id])
  const [editing, setEditing] = useState(false)
  const gesture = useRef({ last: 0, total: 0, locked: false })
  const [direction, setDirection] = useState(0)
  function select(space: Space, edit = false) {
    if (space._id === active._id) return
    setDirection(Math.sign(space.order - active.order))
    setVisited((ids) => (ids.includes(space._id) ? ids : [...ids, space._id]))
    setEditing(edit)
    setCurrent(space)
  }
  useEffect(() => {
    try {
      localStorage.setItem(key, active._id)
    } catch {
      /* Private browsing. */
    }
  }, [key, active._id])
  return spaces
    .filter((s) => visited.includes(s._id) || s._id === active._id)
    .map((space) => {
      const visible = space._id === active._id
      return (
        <Context.Provider
          key={space._id}
          value={{
            space,
            spaces,
            active: visible,
            editing: visible && editing,
            direction,
            gesture: gesture.current,
            select,
            endEdit: () => setEditing(false),
          }}
        >
          <Activity mode={visible ? "visible" : "hidden"}>{children}</Activity>
        </Context.Provider>
      )
    })
}

export function WorkspaceName({
  beforeDelete,
}: {
  beforeDelete: () => Promise<boolean>
}) {
  const session = useSession()
  const rename = useMutation(api.workspaces.rename)
  const remove = useMutation(api.workspaces.remove)
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const editing = draft !== null || session?.editing
  useLayoutEffect(() => {
    if (editing) {
      input.current?.focus()
      input.current?.select()
    }
  }, [editing])
  if (!session) return null
  const { space, spaces, select, endEdit } = session
  function cancel() {
    setDraft(null)
    setError(false)
    endEdit()
  }
  async function commit() {
    if (saving) return
    const name = draft?.trim()
    if (!name || name === space.name) {
      cancel()
      return
    }
    setSaving(true)
    try {
      await rename({ workspaceId: space._id, name })
      cancel()
    } catch (e) {
      setError(true)
      toastConvexError("Couldn't rename workspace", e)
    } finally {
      setSaving(false)
    }
  }
  async function deleteSpace() {
    if (
      !window.confirm(
        "Delete “" +
          space.name +
          "”? Your notes, chats and folders will remain in All items and search."
      )
    )
      return
    try {
      if (!(await beforeDelete())) return
      select(spaces[0])
      await remove({ workspaceId: space._id })
    } catch (e) {
      toastConvexError("Couldn't delete workspace", e)
    }
  }
  return (
    <div className="flex shrink-0 items-center gap-1 px-1">
      {editing ? (
        <>
          <input
            className="nav-row min-w-0 flex-1 rounded-md bg-background px-1 font-medium"
            aria-label="Workspace name"
            maxLength={80}
            ref={input}
            readOnly={saving}
            value={draft ?? space.name}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              if (!error) void commit()
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === "Escape") {
                e.preventDefault()
                e.stopPropagation()
                cancel()
              }
              if (e.key === "Enter") {
                e.preventDefault()
                void commit()
              }
            }}
          />
          {error && <button onClick={() => void commit()}>Retry</button>}
        </>
      ) : (
        <>
          <button
            className="nav-row min-w-0 flex-1 truncate rounded-md px-1 text-left font-medium"
            title={space.name}
            aria-label={"Rename " + space.name}
            onClick={() => setDraft(space.name)}
          >
            {space.name}
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  aria-label="Workspace options"
                  className="grid size-6 place-items-center rounded-md hover:bg-sidebar-accent"
                />
              }
            >
              <MoreHorizontal size={16} />
            </DropdownMenuTrigger>
            <ShellDropdownMenuContent align="end">
              <ShellDropdownMenuItem onClick={() => setDraft(space.name)}>
                Rename
              </ShellDropdownMenuItem>
              {!space.isDefault && (
                <ShellDropdownMenuItem onClick={() => void deleteSpace()}>
                  Delete workspace
                </ShellDropdownMenuItem>
              )}
            </ShellDropdownMenuContent>
          </DropdownMenu>
        </>
      )}
    </div>
  )
}

export function WorkspaceDots({
  beforeSwitch,
}: {
  beforeSwitch: () => Promise<void>
}) {
  const session = useSession()
  const create = useMutation(api.workspaces.create)
  const [pending, setPending] = useState<Id<"workspaces"> | null>(null)
  const [busy, setBusy] = useState(false)
  const strip = useRef<HTMLDivElement>(null)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const current = session?.space._id
  useLayoutEffect(() => {
    if (!session?.active) return
    const dot = strip.current?.querySelector<HTMLButtonElement>(
      '[aria-current="true"]'
    )
    dot?.scrollIntoView({ block: "nearest", inline: "nearest" })
    if (session.direction && !session.editing)
      dot?.focus({ preventScroll: true })
  }, [current, session?.active, session?.direction])
  useEffect(() => {
    const element = strip.current
    function preventHistory(e: WheelEvent) {
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY))
        e.preventDefault()
    }
    element?.addEventListener("wheel", preventHistory, { passive: false })
    return () => element?.removeEventListener("wheel", preventHistory)
  }, [session?.space.backfill])
  useEffect(() => {
    const added = session?.spaces.find((s) => s._id === pending)
    if (added && session) {
      setPending(null)
      session.select(added, true)
    }
  }, [pending, session])
  if (!session || session.space.backfill) return null
  const { spaces, space, select } = session
  const index = spaces.findIndex((s) => s._id === space._id)
  function offset(amount: number) {
    const body = strip.current?.parentElement?.querySelector<HTMLElement>(
      '[data-slot="sidebar-content"]'
    )
    if (body && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      body.style.translate = amount + "px"
  }
  async function go(next?: Space, add = false) {
    offset(0)
    if (busy || pending || (!add && (!next || next === space))) return
    setBusy(true)
    try {
      await beforeSwitch()
      if (add) setPending(await create({}))
      else if (next) select(next)
    } catch (e) {
      toastConvexError("Couldn't switch workspaces", e)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div
      ref={strip}
      role="group"
      aria-label="Switch workspace"
      className="flex shrink-0 touch-pan-y items-center justify-center gap-1 px-3 py-1"
      onWheel={(e) => {
        if (e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
        const g = session.gesture
        const now = performance.now()
        if (now - g.last > 220) {
          g.total = 0
          g.locked = false
        }
        g.last = now
        if (g.locked) return
        g.total += e.deltaX
        if (Math.abs(g.total) >= 40) {
          g.locked = true
          void go(spaces[index + Math.sign(g.total)])
        }
      }}
      onTouchStart={(e) => {
        const t = e.touches.item(0)
        touch.current = { x: t.clientX, y: t.clientY }
      }}
      onTouchMove={(e) => {
        const start = touch.current,
          t = e.touches.item(0)
        if (!start) return
        const dx = t.clientX - start.x
        if (Math.abs(dx) > Math.abs(t.clientY - start.y))
          offset(Math.max(-80, Math.min(80, dx)))
      }}
      onTouchCancel={() => {
        touch.current = null
        offset(0)
      }}
      onTouchEnd={(e) => {
        const start = touch.current,
          t = e.changedTouches.item(0)
        touch.current = null
        offset(0)
        if (!start) return
        const dx = start.x - t.clientX
        if (Math.abs(dx) > Math.max(40, Math.abs(start.y - t.clientY)))
          void go(spaces[index + Math.sign(dx)])
      }}
    >
      <div className="flex min-w-0 overflow-x-auto overscroll-x-contain [scrollbar-width:none]">
        {spaces.map((s, i) => (
          <button
            key={s._id}
            title={s.name}
            aria-label={s.name}
            aria-current={s === space ? "true" : undefined}
            className="grid size-7 shrink-0 place-items-center rounded-md hover:bg-sidebar-accent"
            onClick={() => void go(s)}
            onKeyDown={(e) => {
              if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return
              e.preventDefault()
              const buttons =
                e.currentTarget.parentElement?.querySelectorAll("button")
              buttons?.[i + (e.key === "ArrowLeft" ? -1 : 1)]?.focus()
            }}
          >
            <span
              className={
                "size-2 rounded-full border border-current " +
                (s === space ? "bg-current" : "text-muted-foreground")
              }
            />
          </button>
        ))}
      </div>
      <button
        aria-label="Create workspace"
        title="Create workspace"
        disabled={busy || !!pending}
        className="grid size-7 shrink-0 place-items-center rounded-md hover:bg-sidebar-accent"
        onClick={() => void go(undefined, true)}
      >
        <Plus size={15} />
      </button>
    </div>
  )
}
