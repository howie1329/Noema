import { useState } from "react"
import {
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  Folder,
  History,
  MessageSquare,
  PanelLeftClose,
  PanelRight,
  PenLine,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  X,
} from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs"
import "../shell/workspace-sidebar.css"
import "../shell/note-editor.css"

const steps = [
  { name: "Write", icon: PenLine },
  { name: "Ask", icon: MessageSquare },
  { name: "Edit", icon: Sparkles },
] as const

type Step = (typeof steps)[number]["name"]

function PreviewSidebar() {
  return (
    <div
      aria-hidden
      className="workspace-sidebar hidden w-52 shrink-0 flex-col border-r bg-sidebar px-2 text-sidebar-foreground lg:flex"
    >
      <div className="flex h-12 items-center gap-3 px-2 [&_svg]:size-4">
        <PanelLeftClose className="mr-auto" />
        <ChevronLeft />
        <ChevronRight />
      </div>
      <div className="sidebar-action">
        <Search />
        Search
      </div>
      <div className="sidebar-action">
        <MessageSquare />
        New chat
      </div>
      <div className="sidebar-action">
        <FileText />
        New note
      </div>
      <div className="mt-5 px-2 text-xs font-medium text-muted-foreground">
        Pinned
      </div>
      <div className="sidebar-action mt-1">
        <FileText />
        Design brief
      </div>
      <div className="mt-5 flex items-center justify-between px-2 text-xs font-medium text-muted-foreground">
        Workspace
        <Plus className="size-4" />
      </div>
      <div className="sidebar-action mt-1">
        <ChevronDown />
        <Folder />
        Studio
      </div>
      <div className="sidebar-action nav-row pl-8!" data-active>
        <FileText />
        Product launch
      </div>
      <div className="sidebar-action pl-8!">
        <MessageSquare />
        Launch ideas
      </div>
      <div className="sidebar-action">
        <ChevronRight />
        <Folder />
        Research
      </div>
      <div className="mt-5 px-2 text-xs font-medium text-muted-foreground">
        Recent
      </div>
      <div className="sidebar-action mt-1">
        <FileText />
        Interview notes
      </div>
      <span className="mt-auto mb-2 grid size-7 place-items-center self-end rounded-full bg-sidebar-accent text-xs">
        JD
      </span>
    </div>
  )
}

function PreviewDocument({ edited }: { edited: boolean }) {
  return (
    <div className="min-w-0 flex-1">
      <div
        aria-hidden
        className="flex h-12 items-center gap-3 border-b border-border/60 px-2 text-xs"
      >
        <span className="flex items-center gap-3 rounded-md bg-muted px-3 py-1.5">
          Product launch
          <X className="size-3" />
        </span>
        <Plus className="size-4" />
        <PanelRight className="mr-2 ml-auto size-4" />
      </div>
      <div className="note-editor-scroll bg-editor">
        <article className="note-editor-article pb-8! text-base leading-relaxed">
          <h3 className="note-title">Product launch</h3>
          <p>
            We’re opening the studio to everyone on{" "}
            {edited ? (
              <mark className="rounded bg-ai-subtle px-1 text-foreground">
                Monday
              </mark>
            ) : (
              "Friday"
            )}
            .
          </p>
          <p className="mt-3">
            Our goal is to help new members publish their first portfolio in
            under ten minutes.
          </p>
          <h4 className="mt-6 mb-2 font-semibold">Before launch</h4>
          <ul className="space-y-1">
            {[
              "Finish the onboarding copy",
              "Review the pricing page",
              "Send the launch email",
            ].map((task) => (
              <li key={task} className="flex items-baseline gap-3">
                <Square
                  aria-hidden
                  className="relative top-0.5 size-4 shrink-0 text-muted-foreground"
                />
                {task}
              </li>
            ))}
          </ul>
        </article>
      </div>
    </div>
  )
}

function PreviewStep({ step }: { step: Step }) {
  const [undone, setUndone] = useState(false)
  const editing = step === "Edit"
  return (
    <div className="shell-unified-window flex rounded-xl border text-left shadow-[0_12px_40px_-18px_rgb(0_0_0/0.2)] md:min-h-[440px]">
      <PreviewSidebar />
      <div className="flex min-w-0 flex-1 flex-col md:flex-row">
        <PreviewDocument edited={editing && !undone} />
        <div className="note-side-panel flex flex-col border-t border-l-0! text-[13px] md:w-80 md:border-t-0 md:border-l!">
          <div className="flex h-12 items-center gap-4 border-b border-border/60 px-3 font-medium text-muted-foreground">
            <span className="flex h-full items-center gap-1 border-b-2 border-foreground text-foreground">
              <Sparkles className="size-3.5 text-ai-accent" />
              Ask Noema
            </span>
            Details <span>History</span>
            <X className="ml-auto size-4" />
          </div>
          <div className="flex h-11 items-center gap-3 px-4 text-muted-foreground">
            Product launch
            <History className="ml-auto size-4" />
            <Plus className="size-4" />
          </div>
          {step === "Write" ? (
            <div className="my-auto space-y-3 px-6 py-4">
              <Sparkles className="mx-auto size-5 text-ai-accent" />
              <h2 className="text-center">Ask about this note</h2>
              <p>Summarize this note</p>
              <p>Extract action items</p>
              <p>Suggest improvements</p>
            </div>
          ) : (
            <div className="flex-1 space-y-4 p-4 leading-relaxed">
              <p className="ml-auto w-fit rounded-2xl bg-muted px-4 py-2">
                {editing
                  ? "Move the launch to Monday."
                  : "What’s left before launch?"}
              </p>
              {editing ? (
                <>
                  <p role="status">
                    {undone
                      ? "Edit undone. The launch is back on Friday."
                      : "Moved the launch from Friday to Monday."}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setUndone(!undone)}
                  >
                    <RotateCcw />
                    {undone ? "Replay edit" : "Undo"}
                  </Button>
                </>
              ) : (
                <p>
                  Before Friday, finish the onboarding copy, review the pricing
                  page, and send the launch email.
                </p>
              )}
            </div>
          )}
          <div
            aria-hidden
            className="m-4 rounded-2xl border p-3 text-muted-foreground shadow-xs"
          >
            Ask Noema…
            <div className="mt-3 flex items-center justify-between">
              <Plus className="size-4" />
              <ArrowUp className="size-6 rounded-full bg-muted p-1" />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function WorkspacePreview() {
  return (
    <Tabs defaultValue="Write" className="gap-5">
      <TabsList
        aria-label="Workspace preview"
        className="mx-auto h-10! md:order-last"
      >
        {steps.map(({ name, icon: Icon }) => (
          <TabsTrigger key={name} value={name} className="gap-2 px-3 sm:px-5">
            <Icon aria-hidden />
            {name}
          </TabsTrigger>
        ))}
      </TabsList>
      {steps.map(({ name }) => (
        <TabsContent
          key={name}
          value={name}
          className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150"
        >
          <PreviewStep step={name} />
        </TabsContent>
      ))}
    </Tabs>
  )
}
