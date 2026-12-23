import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { useQuery } from "convex/react"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@workspace/ui/components/dialog"
import { useState, type ReactNode } from "react"
import { Pin, Sparkles, Trash2, X } from "lucide-react"
import { Button } from "@workspace/ui/components/button"

export type PanelMode = "chat" | "properties" | "history"
const widthKey = "noema.panel.width"
function clamp(width: number) {
  return Math.min(520, Math.max(300, width))
}
function readWidth() {
  try {
    return clamp(Number(localStorage.getItem(widthKey)) || 340)
  } catch {
    return 340
  }
}

export function WorkspaceInspector({
  mode,
  onMode,
  onClose,
  note,
  children,
  details,
  history,
  previewing,
  pin,
  remove,
  source,
  kind,
}: {
  mode: PanelMode
  onMode: (mode: PanelMode) => void
  onClose: () => void
  note: boolean
  children: ReactNode
  details: ReactNode
  history: ReactNode
  previewing: boolean
  pin: { pinned: boolean; toggle: () => void } | null
  source?: Id<"notes"> | Id<"chats"> | null
  remove?: (token?: string) => void
  kind: string
}) {
  const [deleting, setDeleting] = useState<string | null>(null)
  const [selection, setSelection] = useState<string | null>(null)
  const preview = useQuery(
    api.learning.deletionPreview,
    source && source === deleting ? { source } : "skip",
  )
  const [width, setWidth] = useState(readWidth)
  function resize(value: number) {
    const next = clamp(value)
    setWidth(next)
    try {
      localStorage.setItem(widthKey, String(next))
    } catch {
      /* Storage is optional. */
    }
  }
  return (
    <aside
      aria-label="Right panel"
      data-preview={previewing}
      style={{ width }}
      className="note-side-panel relative flex shrink-0 flex-col text-[13px]"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) {
          event.stopPropagation()
          onClose()
        }
      }}
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize right panel"
        aria-valuenow={width}
        aria-valuemin={300}
        aria-valuemax={520}
        tabIndex={0}
        className="absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize touch-none hover:bg-foreground/10 focus-visible:bg-ring/30"
        onPointerDown={(event) => {
          event.preventDefault()
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId))
            setWidth(
              clamp(
                Math.round(
                  event.currentTarget.parentElement!.getBoundingClientRect()
                    .right - event.clientX,
                ),
              ),
            )
        }}
        onLostPointerCapture={() => resize(width)}
        onDoubleClick={() => resize(340)}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault()
            resize(width + (event.key === "ArrowLeft" ? 16 : -16))
          }
        }}
      />
      <header className="flex h-12 shrink-0 items-center gap-0.5 border-b border-border/60 px-1">
        {(["chat", "properties", "history"] as const).map((item) =>
          !note && item !== "properties" ? null : (
            <button
              key={item}
              type="button"
              aria-pressed={mode === item}
              onClick={() => onMode(item)}
              className="flex h-full min-w-0 items-center justify-center gap-1 border-b-2 border-transparent px-2 text-[13px] font-medium whitespace-nowrap text-muted-foreground hover:text-foreground aria-pressed:border-foreground aria-pressed:text-foreground"
            >
              {item === "chat" ? (
                <>
                  <Sparkles className="size-3.5 text-ai-accent" />
                  Ask Noema
                </>
              ) : item === "properties" ? (
                "Details"
              ) : (
                "History"
              )}
            </button>
          ),
        )}
        <Button
          className="ml-auto"
          variant="ghost"
          size="icon-sm"
          aria-label="Close panel"
          onClick={onClose}
        >
          <X />
        </Button>
      </header>
      {note && (
        <div
          className="flex min-h-0 flex-1 flex-col"
          style={{ display: mode === "chat" ? "flex" : "none" }}
        >
          {children}
        </div>
      )}
      <div
        style={{ display: mode === "history" ? "block" : "none" }}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
      >
        {history}
      </div>
      <div
        style={{ display: mode === "properties" ? "block" : "none" }}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
      >
        {details}

        <div className="flex flex-col gap-1 pt-1">
          {pin && (
            <Button
              variant="ghost"
              size="sm"
              className="justify-start"
              onClick={pin.toggle}
            >
              <Pin className={pin.pinned ? "fill-current" : ""} />
              {pin.pinned ? "Unpin" : "Pin"} {kind}
            </Button>
          )}
          {remove && (
            <Button
              variant="ghost"
              size="sm"
              className="mt-3 justify-start text-destructive"
              onClick={() => {
                setSelection(null)
                setDeleting(source ?? null)
              }}
            >
              <Trash2 />
              Delete {kind}
            </Button>
          )}
        </div>
      </div>
      <Dialog
        open={!!source && deleting === source}
        onOpenChange={(value) => {
          if (!value) setDeleting(null)
        }}
      >
        <DialogContent>
          <DialogTitle>Delete this {kind}?</DialogTitle>
          <DialogDescription>
            This permanently deletes the {kind}. Saved memories stay unless you
            choose to remove them.
          </DialogDescription>
          {!preview ? (
            <p role="status">Checking linked memories…</p>
          ) : (
            <>
              {preview.remove > 0 && (
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selection === preview.token}
                    onChange={(event) =>
                      setSelection(event.target.checked ? preview.token : null)
                    }
                  />
                  Remove associated memories ({preview.remove} unedited, only
                  from this {kind})
                </label>
              )}
              {(preview.edited > 0 || preview.shared > 0) && (
                <details className="text-sm text-muted-foreground">
                  <summary className="cursor-pointer">
                    Keeping {preview.edited + preview.shared} linked memories
                  </summary>
                  <ul className="mt-2 max-h-36 space-y-2 overflow-auto">
                    {preview.kept.map((item) => (
                      <li key={item.id} className="wrap-anywhere">
                        {item.line || "Original wording changed or removed"} ·{" "}
                        {item.reason === "edited"
                          ? "Edited or protected"
                          : "Other sources or previously retained"}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!preview || !remove}
              onClick={() => {
                setDeleting(null)
                remove?.(selection === preview?.token ? selection : undefined)
              }}
            >
              Delete {kind}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </aside>
  )
}
