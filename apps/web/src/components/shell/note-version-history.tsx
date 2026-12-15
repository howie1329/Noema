import type { Doc, Id } from "@convex/_generated/dataModel"
import { Sparkles, CircleDot } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { ChatMarkdown } from "../chat/chat-markdown"

type Version = Doc<"noteVersions">
export function dayLabel(timestamp: number, now = new Date()) {
  const day = new Date(timestamp)
  if (day.toDateString() === now.toDateString()) return "Today"
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (day.toDateString() === yesterday.toDateString()) return "Yesterday"
  return day.toLocaleDateString(undefined, { dateStyle: "medium" })
}
// snapshotAndPatch writes both snapshots in one mutation. The query is newest first.
function editLabel(versions: Version[], index: number) {
  const timestamp = versions[index].createdAt
  const newer = index > 0 && versions[index - 1].createdAt === timestamp
  const older =
    index + 1 < versions.length && versions[index + 1].createdAt === timestamp
  if (
    newer === older ||
    (index >= 2 && versions[index - 2].createdAt === timestamp) ||
    (index + 2 < versions.length && versions[index + 2].createdAt === timestamp)
  )
    return "AI edit"
  return newer ? "Before AI edit" : "After AI edit"
}
export function NoteVersionHistory({
  versions,
  selected,
  onSelect,
}: {
  versions: Version[] | undefined
  selected?: Id<"noteVersions">
  onSelect: (id: Id<"noteVersions"> | null) => void
}) {
  const row =
    "flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-[13px] hover:bg-foreground/5 aria-current:bg-foreground/10"
  return (
    <section aria-label="Version history">
      <button
        type="button"
        className={row}
        aria-current={!selected ? true : undefined}
        onClick={() => onSelect(null)}
      >
        <CircleDot className="size-4" />
        Current version
      </button>
      {!versions ? (
        <p role="status" className="mt-4">
          Loading versions…
        </p>
      ) : !versions.length ? (
        <p className="mt-4 text-muted-foreground">
          Versions will appear here when Noema edits this note.
        </p>
      ) : (
        versions.map((v, i) => {
          const day = dayLabel(v.createdAt)
          return (
            <div key={v._id}>
              {(!i || dayLabel(versions[i - 1].createdAt) !== day) && (
                <h2 className="mt-6">{day}</h2>
              )}
              <button
                ref={(node) => {
                  if (node && selected === v._id)
                    node.scrollIntoView({ block: "nearest" })
                }}
                type="button"
                className={
                  row +
                  " relative before:absolute before:inset-y-0 before:left-4 before:w-px before:bg-border"
                }
                aria-current={selected === v._id ? true : undefined}
                onClick={() => onSelect(v._id)}
              >
                <Sparkles className="relative size-4 shrink-0 bg-editor text-ai-accent" />
                <span className="min-w-0">
                  <span className="block">{editLabel(versions, i)}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {v.title || "Untitled"}
                  </span>
                </span>
                <time
                  className="ml-auto shrink-0 text-xs text-muted-foreground"
                  title={new Date(v.createdAt).toLocaleString()}
                >
                  {new Date(v.createdAt).toLocaleTimeString(undefined, {
                    timeStyle: "medium",
                  })}
                </time>
              </button>
            </div>
          )
        })
      )}
    </section>
  )
}

export function VersionPreview({
  version,
  onBack,
}: {
  version: Version
  onBack: () => void
}) {
  return (
    <section
      aria-label="Read-only version"
      className="flex min-h-0 flex-1 flex-col"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs">
        <span>Read-only · {new Date(version.createdAt).toLocaleString()}</span>
        <Button autoFocus variant="secondary" size="sm" onClick={onBack}>
          Back to current
        </Button>
      </header>
      <div className="note-editor-scroll min-h-0 flex-1 overflow-y-auto">
        <article className="note-editor-article">
          <h1 className="note-title">{version.title || "Untitled"}</h1>
          {version.body ? (
            <ChatMarkdown text={version.body} />
          ) : (
            <p>Empty note</p>
          )}
        </article>
      </div>
    </section>
  )
}
