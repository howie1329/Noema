import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { useQuery } from "convex/react"

import { Button } from "@workspace/ui/components/button"

import { clearNoteHistory } from "@/lib/open-note-focus"

function formatVersionTime(createdAt: number): string {
  return new Date(createdAt).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
}

export function NoteVersionHistory({ noteId }: { noteId: Id<"notes"> }) {
  const versions = useQuery(api.noteVersions.listByNote, { noteId })

  return (
    <section
      aria-label="Version history"
      className="mt-3 space-y-2 rounded-lg border border-border bg-muted/30 px-3 py-2"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-foreground">Version history</p>
        <Button
          type="button"
          size="xs"
          variant="ghost"
          onClick={clearNoteHistory}
        >
          Close
        </Button>
      </div>
      {versions === undefined ? (
        <p className="text-xs text-muted-foreground">Loading snapshots…</p>
      ) : versions.length === 0 ? (
        <p className="text-xs text-muted-foreground">No snapshots yet.</p>
      ) : (
        <ul className="space-y-2">
          {versions.map((version) => (
            <li key={version._id} className="text-xs leading-relaxed">
              <p className="text-foreground">
                {version.source} · {formatVersionTime(version.createdAt)}
              </p>
              <p className="text-muted-foreground">
                {version.title.trim() || "Untitled"}
              </p>
              <pre className="mt-1 max-h-24 overflow-auto whitespace-pre-wrap font-sans text-[11px] text-foreground/80">
                {version.body.trim() || "Empty note"}
              </pre>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
