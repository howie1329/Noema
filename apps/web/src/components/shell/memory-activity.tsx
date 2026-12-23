import { useContext, useState } from "react"
import { useMutation, useQuery } from "convex/react"
import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { Button } from "@workspace/ui/components/button"
import { Switch } from "@workspace/ui/components/switch"
import { toastConvexError } from "@/lib/toast-convex-error"
import { MentionWorkspace } from "../chat/chat-mentions"

export function LearningControl({
  enabled,
  learning,
}: {
  enabled: boolean
  learning: boolean
}) {
  const set = useMutation(api.learning.setEnabled)
  return (
    <div className="mb-4 space-y-2 text-xs text-muted-foreground">
      <label className="flex items-center justify-between gap-2 text-sm text-foreground">
        Learn automatically
        <Switch
          checked={learning}
          disabled={!enabled}
          onCheckedChange={(value) =>
            void set({ enabled: value }).catch((error) =>
              toastConvexError("Couldn’t update learning", error)
            )
          }
        />
      </label>
      <p>
        {!enabled ? "Learning is paused. " : ""}When enabled, Noema sends
        eligible new chat text, typed note changes and relevant memory excerpts
        to OpenRouter to learn preferences and project decisions. Turn this off
        to keep using saved memory without learning more.
      </p>
    </div>
  )
}
export function MemoryActivity({
  projectId,
  busy,
}: {
  projectId: Id<"projects"> | null
  busy: boolean
}) {
  const list = useQuery(api.learning.activity, { projectId })
  const workspace = useContext(MentionWorkspace)
  const review = useMutation(api.learning.review)
  const undo = useMutation(api.memory.undo)
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState("")
  const [saving, setSaving] = useState(false)
  const [destinations, setDestinations] = useState<
    Record<string, Id<"projects">>
  >({})
  const folders = useQuery(
    api.projects.list,
    open && list?.some((r) => r.needsFolder) ? {} : "skip"
  )
  const pending = list?.filter((r) => r.pending).length ?? 0
  async function perform(action: () => Promise<boolean>) {
    setSaving(true)
    try {
      setNotice(
        (await action())
          ? "Memory activity updated."
          : "This change is no longer available. Check the current memory or dismiss the suggestion."
      )
    } catch (error) {
      toastConvexError("Couldn’t update memory", error)
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="mb-5 text-sm">
      <Button
        variant="outline"
        size="sm"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Memory activity{" "}
        {pending > 0 && (
          <span className="rounded-full bg-muted px-2 text-xs">
            {pending} to review
          </span>
        )}
      </Button>
      {open && (
        <section
          aria-label="Memory activity"
          className="mt-3 max-h-[50dvh] divide-y overflow-auto rounded-lg border px-3"
        >
          <p role="status" className="text-xs text-muted-foreground">
            {busy ? "Save your draft before applying changes." : notice}
          </p>
          {!list ? (
            <p className="py-3">Loading activity…</p>
          ) : !list.length ? (
            <p className="py-3">No recent changes or suggestions.</p>
          ) : (
            list.map((row) => (
              <article key={row.id} className="space-y-2 py-3 wrap-anywhere">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <strong>
                    {row.pending
                      ? "Needs review"
                      : row.undone
                        ? "Undone"
                        : row.before
                          ? "Updated"
                          : "Added"}
                  </strong>
                  <span>{new Date(row.when).toLocaleDateString()}</span>
                  {row.source ? (
                    <Button
                      variant="link"
                      size="sm"
                      className="max-w-full"
                      onClick={() => row.source && workspace?.open(row.source)}
                    >
                      <span className="truncate">
                        {row.source.title || "Open source"}
                      </span>
                    </Button>
                  ) : (
                    <span>Source unavailable</span>
                  )}
                </div>
                {row.before && (
                  <p className="text-muted-foreground">
                    <del>{row.before}</del>
                  </p>
                )}
                <p>{row.after}</p>
                {row.needsFolder && (
                  <select
                    aria-label="Destination folder"
                    className="max-w-full rounded-md border bg-background p-2"
                    value={destinations[row.id] ?? ""}
                    onChange={(event) =>
                      setDestinations({
                        ...destinations,
                        [row.id]: event.target.value as Id<"projects">,
                      })
                    }
                  >
                    <option value="">Choose a folder</option>
                    {folders?.map((folder) => (
                      <option key={folder._id} value={folder._id}>
                        {folder.name}
                      </option>
                    ))}
                  </select>
                )}
                {row.pending ? (
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={
                        busy ||
                        saving ||
                        (row.needsFolder && !destinations[row.id])
                      }
                      onClick={() =>
                        void perform(() =>
                          review({
                            id: row.id,
                            accept: true,
                            destination: destinations[row.id],
                          })
                        )
                      }
                    >
                      Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={saving}
                      onClick={() =>
                        void perform(() =>
                          review({ id: row.id, accept: false })
                        )
                      }
                    >
                      Dismiss
                    </Button>
                  </div>
                ) : (
                  row.changeId &&
                  !row.undone && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={saving || busy}
                      onClick={() =>
                        void perform(
                          async () =>
                            typeof (await undo({ changeId: row.changeId! })) !==
                            "string"
                        )
                      }
                    >
                      Undo
                    </Button>
                  )
                )}
              </article>
            ))
          )}
        </section>
      )}
    </div>
  )
}
