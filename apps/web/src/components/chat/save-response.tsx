import { useSpaceId } from "@/components/shell/workspace-switcher"
import { useState } from "react"
import { useMutation, useQuery } from "convex/react"
import type { Id } from "@convex/_generated/dataModel"
import { api } from "@convex/_generated/api"
import { FilePlus, FileText } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@workspace/ui/components/dialog"
import { toast } from "@workspace/ui/components/sonner"
import { flushOpenNoteEditor } from "@/lib/open-note-editor"
import { toastConvexError } from "@/lib/toast-convex-error"

export type SourceNote = { id: Id<"notes">; title: string }

export function SaveResponse({
  text,
  source,
  onClose,
}: {
  text: string
  source?: SourceNote
  onClose: () => void
}) {
  const [view, setView] = useState<"choose" | "new" | "pick">("choose")
  const [title, setTitle] = useState(
    text
      .split("\n")[0]
      .replace(/^#+\s*/, "")
      .slice(0, 64)
  )
  const [query, setQuery] = useState("")
  const [saving, setSaving] = useState(false)
  const workspaceId = useSpaceId()
  const create = useMutation(api.notes.create)
  const append = useMutation(api.notes.appendMarkdown)
  const recent = useQuery(
    api.notes.list,
    view === "pick" && !query.trim()
      ? { paginationOpts: { cursor: null, numItems: 30 } }
      : "skip"
  )
  const hits = useQuery(
    api.search.workspace,
    view === "pick" && query.trim() ? { text: query.trim() } : "skip"
  )
  const options = query.trim()
    ? hits
        ?.filter((hit) => hit.kind === "note")
        .map((hit) => ({
          id: hit.id as Id<"notes">,
          title: hit.title,
          folder: hit.folder,
        }))
    : recent?.page.map((note) => ({
        id: note._id,
        title: note.title,
        folder: undefined,
      }))
  async function save(target?: SourceNote) {
    if (saving) return
    setSaving(true)
    try {
      if (target) {
        await flushOpenNoteEditor(target.id)
        await append({ noteId: target.id, markdown: text })
      } else
        await create({
          workspaceId,
          title: title.trim() || "Untitled",
          body: text,
        })
      toast.success(
        target ? "Appended to " + (target.title || "Untitled") : "Note created"
      )
      onClose()
    } catch (error) {
      toastConvexError("Couldn't save response", error)
      setSaving(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
    >
      <DialogContent className="gap-3 rounded-xl p-5 sm:max-w-sm">
        <DialogTitle className="text-sm">
          {view === "new" ? "Save as new note" : "Add to note"}
        </DialogTitle>
        <DialogDescription className="text-xs">
          {view === "new"
            ? "Save the response as Markdown."
            : "Choose a note to append the response to the end."}
        </DialogDescription>
        {view === "choose" ? (
          <div className="flex flex-col">
            {source && (
              <Button
                variant="ghost"
                className="justify-start"
                disabled={saving}
                onClick={() => void save(source)}
              >
                <FileText />
                <span className="truncate">Append to {source.title}</span>
              </Button>
            )}
            <Button
              variant="ghost"
              className="justify-start"
              disabled={saving}
              onClick={() => setView("new")}
            >
              <FilePlus />
              Save as new note
            </Button>
            <Button
              variant="ghost"
              className="justify-start"
              disabled={saving}
              onClick={() => setView("pick")}
            >
              <FileText />
              {source ? "Add to another note…" : "Choose existing note…"}
            </Button>
          </div>
        ) : view === "new" ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
          >
            <Input
              autoFocus
              aria-label="Note title"
              placeholder="Untitled"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <Button disabled={saving} type="submit">
              {saving ? "Saving…" : "Create note"}
            </Button>
          </form>
        ) : (
          <>
            <Input
              autoFocus
              value={query}
              aria-label="Search notes"
              placeholder="Search notes…"
              maxLength={160}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="max-h-[45dvh] overflow-y-auto">
              {options?.length ? (
                options.map((note) => (
                  <Button
                    key={note.id}
                    className="flex w-full justify-start"
                    variant="ghost"
                    disabled={saving}
                    onClick={() => void save(note)}
                  >
                    <FileText />
                    <span className="truncate">{note.title || "Untitled"}</span>
                    <span className="ml-auto truncate text-xs text-muted-foreground">
                      {note.folder}
                    </span>
                  </Button>
                ))
              ) : (
                <p role="status">
                  {options ? "No matching notes" : "Loading…"}
                </p>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
