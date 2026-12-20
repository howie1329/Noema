import { useSpaceId } from "@/components/shell/workspace-switcher"
import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { useConvex, useMutation, useQuery } from "convex/react"
import { useEffect, useState } from "react"
import { Copy, Download, Share2 } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { countWords, formatEditedAgo } from "@/lib/note-meta"
import type { MentionTarget } from "@/lib/open-mention"
import { toastConvexError } from "@/lib/toast-convex-error"

import { NotePropertiesPanel } from "./note-properties-panel"

type LinkRow = {
  id: string
  kind: MentionTarget["kind"]
  title: string
  folder?: string
  available: boolean
}

function LinkSection({
  label,
  rows,
  onOpen,
}: {
  label: string
  rows: LinkRow[] | undefined
  onOpen: (target: MentionTarget) => void
}) {
  if (!rows?.length) return null
  return (
    <section className="mt-6 border-t pt-5">
      <h2>{label}</h2>
      <ul className="flex flex-col">
        {rows.map((row, index) => (
          <li key={`${row.kind}:${row.id}:${index}`}>
            {row.available ? (
              <button
                type="button"
                className="flex w-full min-w-0 items-baseline gap-2 rounded-md px-1 py-1 text-left text-[13px] hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                onClick={() =>
                  onOpen({ id: row.id, kind: row.kind, title: row.title })
                }
              >
                <span className="min-w-0 flex-1 truncate">{row.title}</span>
                {row.folder ? (
                  <span className="shrink-0 text-muted-foreground">
                    {row.folder}
                  </span>
                ) : null}
              </button>
            ) : (
              <p className="px-1 py-1 text-[13px] text-muted-foreground">
                Unavailable
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function NoteDetails({
  noteId,
  liveBody,
  onCopy,
  onOpenItem,
}: {
  noteId: Id<"notes">
  liveBody?: string
  onCopy: (id: Id<"notes">) => void
  onOpenItem: (target: MentionTarget) => void
}) {
  const note = useQuery(api.notes.get, { noteId })
  const outgoing = useQuery(api.noteLinks.outgoing, { noteId })
  const incoming = useQuery(api.noteLinks.incoming, { noteId })
  const revision = useQuery(api.search.revision, {})
  const convex = useConvex()
  const workspaceId = useSpaceId()
  const create = useMutation(api.notes.create)
  const [busy, setBusy] = useState(false)
  const [related, setRelated] = useState<Array<{
    id: string
    title: string
    folder?: string
  }> | null>(null)
  useEffect(() => {
    let cancel = false
    setRelated(null)
    void convex.action(api.search.related, { noteId }).then(
      (hits) => {
        if (!cancel) {
          setRelated(
            hits.map((hit) => ({
              id: hit.id,
              title: hit.title,
              ...(hit.folder ? { folder: hit.folder } : {}),
            }))
          )
        }
      },
      () => {
        if (!cancel) setRelated([])
      }
    )
    return () => {
      cancel = true
    }
  }, [convex, noteId, revision])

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
          workspaceId,
          title: title + " copy",
          body,
          projectId,
          type,
          tags,
          status,
        })
      )
    } catch (error) {
      toastConvexError("Couldn't duplicate note", error)
    } finally {
      setBusy(false)
    }
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([body], { type: "text/markdown;charset=utf-8" })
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
      <LinkSection label="Links" rows={outgoing} onOpen={onOpenItem} />
      <LinkSection label="Linked from" rows={incoming} onOpen={onOpenItem} />
      <LinkSection
        label="Related"
        rows={related?.map((hit) => ({
          ...hit,
          kind: "note" as const,
          available: true,
        }))}
        onOpen={onOpenItem}
      />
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
                    toastConvexError("Couldn't copy file name", error)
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
