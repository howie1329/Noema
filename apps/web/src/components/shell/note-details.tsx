import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { useMutation, useQuery } from "convex/react"
import { useState } from "react"
import { Copy, Download, Share2 } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { countWords } from "@/lib/note-meta"
import { toastConvexError } from "@/lib/toast-convex-error"
import { NoteVersionHistory } from "./note-version-history"
import { NotePropertiesPanel } from "./note-properties-panel"

export function NoteDetails({
  noteId,
  history,
  onCopy,
}: {
  noteId: Id<"notes">
  history: boolean
  onCopy: (id: Id<"notes">) => void
}) {
  const note = useQuery(api.notes.get, { noteId })
  const create = useMutation(api.notes.create)
  const [busy, setBusy] = useState(false)
  if (history) return <NoteVersionHistory noteId={noteId} />
  if (!note)
    return (
      <p role="status">
        {note === undefined ? "Loading…" : "Note unavailable."}
      </p>
    )
  const { body, projectId, type, tags, status } = note
  const title = note.title.trim() || "Untitled"
  const filename =
    (title
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() || "untitled") + ".md"
  async function duplicate() {
    setBusy(true)
    try {
      onCopy(
        await create({
          title: title + " copy",
          body,
          projectId,
          type,
          tags,
          status,
        }),
      )
    } catch (error) {
      toastConvexError("Couldn't duplicate note", error)
    } finally {
      setBusy(false)
    }
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([body], { type: "text/markdown;charset=utf-8" }),
    )
    const link = document.createElement("a")
    link.href = url
    link.download = filename
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <>
      <NotePropertiesPanel noteId={noteId} note={note} />
      <dl className="my-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        <dt>Words</dt>
        <dd>{countWords(body)}</dd>
        <dt>File name</dt>
        <dd className="break-all">{filename}</dd>
      </dl>
      <div className="flex flex-col gap-1 border-t pt-2">
        {typeof navigator !== "undefined" &&
          typeof navigator.share === "function" && (
            <Button
              variant="ghost"
              size="sm"
              className="justify-start"
              onClick={() =>
                void navigator
                  .share({ title, text: body || title })
                  .catch((error) => {
                    if (error.name !== "AbortError")
                      toastConvexError("Couldn't share note", error)
                  })
              }
            >
              <Share2 />
              Share text
            </Button>
          )}
        <Button
          variant="ghost"
          size="sm"
          className="justify-start"
          disabled={busy}
          onClick={() => void duplicate()}
        >
          <Copy />
          Duplicate
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="justify-start"
          onClick={download}
        >
          <Download />
          Export Markdown
        </Button>
      </div>
    </>
  )
}
