import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { useMutation, useQuery } from "convex/react"
import { useState } from "react"
import { Copy, Download, Share2 } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { countWords, formatEditedAgo } from "@/lib/note-meta"
import { toastConvexError } from "@/lib/toast-convex-error"

import { NotePropertiesPanel } from "./note-properties-panel"

export function NoteDetails({
  noteId,
  liveBody,
  onCopy,
}: {
  noteId: Id<"notes">
  liveBody?: string
  onCopy: (id: Id<"notes">) => void
}) {
  const note = useQuery(api.notes.get, { noteId })
  const create = useMutation(api.notes.create)
  const [busy, setBusy] = useState(false)

  if (!note)
    return (
      <p role="status">
        {note === undefined ? "Loading…" : "Note unavailable."}
      </p>
    )
  const body = liveBody ?? note.body
  const words = countWords(body)
  const { projectId, type, tags, status } = note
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
      <h2>Properties</h2>
      <NotePropertiesPanel noteId={noteId} note={note} />
      <section className="mt-6 border-t pt-5">
        <h2>Information</h2>
        <dl className="note-info">
          <dt>Created</dt>
          <dd title={new Date(note._creationTime).toLocaleString()}>
            {new Date(note._creationTime).toLocaleDateString(undefined, {
              dateStyle: "medium",
            })}
          </dd>
          <dt>Modified</dt>
          <dd title={new Date(note.updatedAt).toLocaleString()}>
            {formatEditedAgo(note.updatedAt)}
          </dd>
          <dt>Words</dt>
          <dd>{words.toLocaleString()}</dd>
          <dt>Characters</dt>
          <dd>{Array.from(body).length.toLocaleString()}</dd>
          <dt>Reading time</dt>
          <dd>{Math.ceil(words / 200)} min</dd>
          <dt>File name</dt>
          <dd>
            <button
              className="text-left hover:underline"
              title="Copy file name"
              onClick={() =>
                void navigator.clipboard
                  .writeText(filename)
                  .catch((error) =>
                    toastConvexError("Couldn't copy file name", error),
                  )
              }
            >
              {filename}
            </button>
          </dd>
        </dl>
      </section>
      <section className="mt-6 border-t pt-5">
        <h2>Actions</h2>
        <div className="flex flex-col gap-1">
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
      </section>
    </>
  )
}
