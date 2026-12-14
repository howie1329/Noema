import { useState, type ReactNode } from "react"
import { Pin, Sparkles, Trash2, X } from "lucide-react"
import { Button } from "@workspace/ui/components/button"

export type PanelMode = "chat" | "properties" | "history"
const widthKey = "noema.panel.width"
function clamp(width: number) {
  return Math.min(480, Math.max(280, width))
}
function readWidth() {
  try {
    return clamp(Number(localStorage.getItem(widthKey)) || 320)
  } catch {
    return 320
  }
}

export function WorkspaceInspector({
  mode,
  onMode,
  onClose,
  note,
  children,
  details,
  pin,
  remove,
  kind,
}: {
  mode: PanelMode
  onMode: (mode: PanelMode) => void
  onClose: () => void
  note: boolean
  children: ReactNode
  details: ReactNode
  pin: { pinned: boolean; toggle: () => void } | null
  remove?: () => void
  kind: string
}) {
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
      style={{ width }}
      className="note-side-panel relative flex shrink-0 flex-col text-xs"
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
        aria-valuemin={280}
        aria-valuemax={480}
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
        onDoubleClick={() => resize(320)}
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
              className="flex h-[30px] min-w-0 items-center justify-center gap-1 rounded-md px-1.5 text-[13px] font-medium whitespace-nowrap text-muted-foreground hover:bg-foreground/5 aria-pressed:bg-foreground/10 aria-pressed:text-foreground"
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
          hidden={mode !== "chat"}
          style={{ display: mode === "chat" ? "flex" : "none" }}
        >
          {children}
        </div>
      )}
      {mode !== "chat" && (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {details}
          {mode === "properties" && (
            <div className="mt-2 flex flex-col gap-1 border-t pt-2">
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
                  className="justify-start text-destructive"
                  onClick={() => {
                    if (
                      window.confirm(
                        "Permanently delete this " +
                          kind +
                          "? This cannot be undone.",
                      )
                    )
                      remove()
                  }}
                >
                  <Trash2 />
                  Delete {kind}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </aside>
  )
}
