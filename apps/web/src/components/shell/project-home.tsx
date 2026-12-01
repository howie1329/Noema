import { api } from "@convex/_generated/api"
import type { Doc, Id } from "@convex/_generated/dataModel"
import { useMutation, useQuery } from "convex/react"
import { FileText, FolderPlus, MessageSquare, Plus } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"

import { Button } from "@workspace/ui/components/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible"
import { Input } from "@workspace/ui/components/input"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { Textarea } from "@workspace/ui/components/textarea"
import { CONTENT_COLUMN_CLASS } from "@/lib/content-layout"
import { toastConvexError } from "@/lib/toast-convex-error"
import { cn } from "@workspace/ui/lib/utils"

type ProjectHomeProps = {
  projectId: Id<"projects">
  project: Doc<"projects">
  onSelectNote: (noteId: Id<"notes">) => void
  onSelectChat: (chatId: Id<"chats">) => void
  onCreateNote: (projectId: Id<"projects">) => void
  onCreateChat: (projectId: Id<"projects">) => void
  createNotePending: boolean
  createChatPending: boolean
  className?: string
}

function RecentRow({
  title,
  onClick,
}: {
  title: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted/50"
    >
      <span className="min-w-0 flex-1 truncate">{title}</span>
    </button>
  )
}

export function ProjectHome({
  projectId,
  project,
  onSelectNote,
  onSelectChat,
  onCreateNote,
  onCreateChat,
  createNotePending,
  createChatPending,
  className,
}: ProjectHomeProps) {
  const updateProject = useMutation(api.projects.update)
  const assignNote = useMutation(api.notes.update)
  const [nameDraft, setNameDraft] = useState(project.name)
  const [instructionsDraft, setInstructionsDraft] = useState(
    project.instructions ?? "",
  )
  const instructionsTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [addNoteOpen, setAddNoteOpen] = useState(false)

  const recentNotes = useQuery(api.notes.listByProject, { projectId, limit: 8 })
  const recentChats = useQuery(api.chats.listByProject, { projectId, limit: 8 })
  const looseNotes = useQuery(api.notes.listLoose, { limit: 50 })

  useEffect(() => {
    setNameDraft(project.name)
    setInstructionsDraft(project.instructions ?? "")
  }, [project._id, project.instructions, project.name])

  const saveName = useCallback(async () => {
    const trimmed = nameDraft.trim()
    if (!trimmed || trimmed === project.name) {
      setNameDraft(project.name)
      return
    }
    try {
      await updateProject({ projectId, name: trimmed })
    } catch (error) {
      toastConvexError("Couldn't save project name", error)
      setNameDraft(project.name)
    }
  }, [nameDraft, project.name, projectId, updateProject])

  const saveInstructions = useCallback(
    async (value: string) => {
      const trimmed = value.trim()
      const current = project.instructions ?? ""
      if (trimmed === current) return
      try {
        await updateProject({
          projectId,
          instructions: trimmed === "" ? null : trimmed,
        })
      } catch (error) {
        toastConvexError("Couldn't save instructions", error)
        setInstructionsDraft(current)
      }
    },
    [project.instructions, projectId, updateProject],
  )

  const onInstructionsChange = useCallback(
    (value: string) => {
      setInstructionsDraft(value)
      if (instructionsTimer.current) {
        clearTimeout(instructionsTimer.current)
      }
      instructionsTimer.current = setTimeout(() => {
        void saveInstructions(value)
      }, 600)
    },
    [saveInstructions],
  )

  const toggleArchived = useCallback(async () => {
    try {
      await updateProject({ projectId, archived: !project.archived })
    } catch (error) {
      toastConvexError("Couldn't update project", error)
    }
  }, [project.archived, projectId, updateProject])

  const addLooseNote = useCallback(
    async (noteId: Id<"notes">) => {
      try {
        await assignNote({ noteId, projectId })
        setAddNoteOpen(false)
        onSelectNote(noteId)
      } catch (error) {
        toastConvexError("Couldn't assign note", error)
      }
    },
    [assignNote, onSelectNote, projectId],
  )

  return (
    <ScrollArea className={cn("min-h-0 flex-1", className)}>
      <div
        className={cn(
          "space-y-6 pb-8 pt-6 font-sans",
          CONTENT_COLUMN_CLASS,
        )}
      >
        <label className="sr-only" htmlFor="project-name">
          Project name
        </label>
        <Input
          id="project-name"
          value={nameDraft}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={() => void saveName()}
          className="h-9 border-0 bg-transparent px-0 text-lg font-semibold shadow-none focus-visible:ring-0"
        />
        <div className="space-y-1.5">
          <label
            htmlFor="project-instructions"
            className="text-xs font-medium text-muted-foreground"
          >
            Instructions
          </label>
          <Textarea
            id="project-instructions"
            value={instructionsDraft}
            onChange={(e) => onInstructionsChange(e.target.value)}
            onBlur={() => void saveInstructions(instructionsDraft)}
            placeholder="Context for chats in this project…"
            className="min-h-20 resize-y text-xs"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={createNotePending}
            onClick={() => onCreateNote(projectId)}
          >
            <Plus className="size-3.5" />
            New note
          </Button>
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={createChatPending}
            onClick={() => onCreateChat(projectId)}
          >
            <MessageSquare className="size-3.5" />
            New chat
          </Button>
          <Collapsible open={addNoteOpen} onOpenChange={setAddNoteOpen}>
            <CollapsibleTrigger className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium hover:bg-muted/40">
              <FolderPlus className="size-3.5" />
              Add existing note
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-3 rounded-md border border-border/80 bg-muted/15 p-2">
              <ScrollArea className="max-h-48">
                {looseNotes === undefined ? (
                  <p className="text-xs text-muted-foreground">Loading…</p>
                ) : looseNotes.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No notes without a project.
                  </p>
                ) : (
                  <div className="flex flex-col gap-0.5">
                    {looseNotes.map((note) => (
                      <button
                        key={note._id}
                        type="button"
                        className="rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted"
                        onClick={() => void addLooseNote(note._id)}
                      >
                        {note.title.trim() || "Untitled"}
                      </button>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </CollapsibleContent>
          </Collapsible>
          <Button
            type="button"
            size="xs"
            variant="ghost"
            className="text-muted-foreground"
            onClick={() => void toggleArchived()}
          >
            {project.archived ? "Unarchive" : "Archive project"}
          </Button>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <section>
            <h2 className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase">
              <FileText className="size-3.5" />
              Recent notes
            </h2>
            <div className="rounded-md border border-border/80 bg-muted/15 p-1">
              {recentNotes === undefined ? (
                <p className="px-2 py-1.5 text-xs text-muted-foreground">
                  Loading…
                </p>
              ) : recentNotes.length === 0 ? (
                <p className="px-2 py-1.5 text-xs text-muted-foreground">
                  No notes in this project yet.
                </p>
              ) : (
                recentNotes.map((note) => (
                  <RecentRow
                    key={note._id}
                    title={note.title.trim() || "Untitled"}
                    onClick={() => onSelectNote(note._id)}
                  />
                ))
              )}
            </div>
          </section>
          <section>
            <h2 className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase">
              <MessageSquare className="size-3.5" />
              Recent chats
            </h2>
            <div className="rounded-md border border-border/80 bg-muted/15 p-1">
              {recentChats === undefined ? (
                <p className="px-2 py-1.5 text-xs text-muted-foreground">
                  Loading…
                </p>
              ) : recentChats.length === 0 ? (
                <p className="px-2 py-1.5 text-xs text-muted-foreground">
                  No chats in this project yet.
                </p>
              ) : (
                recentChats.map((chat) => (
                  <RecentRow
                    key={chat._id}
                    title={chat.title.trim() || "Untitled chat"}
                    onClick={() => onSelectChat(chat._id)}
                  />
                ))
              )}
            </div>
          </section>
        </div>
      </div>

    </ScrollArea>
  )
}