import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { useQuery } from "convex/react"
import { X } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { NoteVersionHistory } from "./note-version-history"
import { NotePropertiesPanel } from "./note-properties-panel"

export type NoteDetailsMode = "properties" | "history"

export function NoteDetails({
  noteId,
  mode,
  onMode,
  onClose,
}: {
  noteId: Id<"notes">
  mode: NoteDetailsMode
  onMode: (mode: NoteDetailsMode) => void
  onClose: () => void
}) {
  const note = useQuery(api.notes.get, { noteId })
  return (
    <aside
      aria-label="Note details"
      className="note-side-panel flex shrink-0 flex-col text-xs"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) onClose()
      }}
    >
      <header className="flex h-[46px] shrink-0 items-center justify-between border-b px-3">
        <h2 className="text-[13px] font-medium">Note details</h2>
        <Button
          autoFocus
          size="icon-sm"
          variant="ghost"
          aria-label="Close note details"
          onClick={onClose}
        >
          <X />
        </Button>
      </header>
      <div className="flex gap-2 px-3 py-2">
        {(["properties", "history"] as const).map((item) => (
          <Button
            key={item}
            size="sm"
            variant={mode === item ? "secondary" : "ghost"}
            aria-pressed={mode === item}
            onClick={() => onMode(item)}
          >
            {item === "properties" ? "Properties" : "History"}
          </Button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
        {note === undefined ? (
          <p role="status">Loading…</p>
        ) : !note ? (
          <p>Note unavailable.</p>
        ) : mode === "history" ? (
          <NoteVersionHistory noteId={noteId} />
        ) : (
          <NotePropertiesPanel noteId={noteId} note={note} />
        )}
      </div>
    </aside>
  )
}
