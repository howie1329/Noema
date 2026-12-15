import { useEffect, useRef, useState } from "react"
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
  Pause,
  Play,
  CornerDownLeft,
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
  {
    name: "Write",
    icon: PenLine,
    caption: "Start a launch plan and organize the next steps.",
  },
  {
    name: "Ask",
    icon: MessageSquare,
    caption: "Ask a question about the open note.",
  },
  {
    name: "Edit",
    icon: Sparkles,
    caption: "See what changed. Try Undo to switch the date back.",
  },
  {
    name: "Find",
    icon: Search,
    caption: "Find related notes and conversations with one search.",
  },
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

function PreviewDocument({
  edited,
  writing,
}: {
  edited: boolean
  writing: boolean
}) {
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
          <p className="mt-3 hidden sm:block">
            Our goal is to help new members publish their first portfolio in
            under ten minutes.
          </p>
          <h4 className="mt-4 mb-2 font-semibold sm:mt-6">
            <span className={writing ? "demo-typing" : undefined}>
              Before launch
            </span>
          </h4>
          <ul
            className={
              "ml-5 list-disc space-y-1 " + (writing ? "demo-reveal" : "")
            }
          >
            {[
              "Finish the onboarding copy",
              "Review the pricing page",
              "Send the launch email",
            ].map((task) => (
              <li key={task}>{task}</li>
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
    <div className="landing-window demo-frame relative flex overflow-hidden text-left">
      <PreviewSidebar />
      <div className="flex min-w-0 flex-1 flex-col md:flex-row">
        <PreviewDocument
          writing={step === "Write"}
          edited={editing && !undone}
        />
        <div className="demo-chat flex shrink-0 flex-col border-t text-[13px] md:w-[300px] md:border-t-0 md:border-l lg:w-[36%] lg:max-w-[340px]">
          <div className="flex h-12 items-center gap-4 border-b border-border/60 px-3 font-medium text-muted-foreground">
            <span className="flex h-full items-center gap-1 border-b-2 border-foreground text-foreground">
              <Sparkles className="size-3.5 text-ai-accent" />
              Ask Noema
            </span>
            Details <span>History</span>
            <X className="ml-auto size-4" />
          </div>
          <div className="hidden h-11 items-center md:flex gap-3 px-4 text-muted-foreground">
            Product launch
            <History className="ml-auto size-4" />
            <Plus className="size-4" />
          </div>
          {step === "Write" || step === "Find" ? (
            <div className="my-auto space-y-2 px-6 py-3 md:space-y-3">
              <Sparkles className="mx-auto size-5 text-ai-accent" />
              <h2 className="text-center">Ask about this note</h2>
              <p>Summarize this note</p>
              <p>Extract action items</p>
              <p>Suggest improvements</p>
            </div>
          ) : (
            <div className="flex-1 space-y-3 p-4 leading-relaxed">
              <p className="ml-auto w-fit rounded-xl bg-foreground/[0.06] px-4 py-2">
                {editing
                  ? "Move the launch to Monday."
                  : "What’s left before launch?"}
              </p>
              {editing ? (
                <>
                  <p role="status" className="demo-reply">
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
                <p className="demo-reply">
                  Before Friday, finish the onboarding copy, review the pricing
                  page, and send the launch email.
                </p>
              )}
            </div>
          )}
          <div
            aria-hidden
            className="m-4 hidden rounded-xl border p-3 text-muted-foreground md:block"
          >
            Ask Noema…
            <div className="mt-3 flex items-center justify-between">
              <Plus className="size-4" />
              <span className="mr-auto ml-3 text-xs">GPT-4.1 Mini ⌄</span>
              <ArrowUp className="size-6 rounded-full bg-muted p-1" />
            </div>
          </div>
        </div>
      </div>
      {step === "Find" && (
        <div className="absolute inset-0 flex items-start justify-center bg-black/30 px-3 pt-16">
          <SearchPreview />
        </div>
      )}
    </div>
  )
}

export function SearchPreview() {
  return (
    <div className="landing-window w-full max-w-[480px] text-left text-[13px]">
      <div className="flex h-12 items-center gap-2 border-b px-4 text-[15px]">
        <Search className="size-4 text-muted-foreground" />
        launch <X className="ml-auto size-4 text-muted-foreground" />
      </div>
      <div className="flex gap-4 border-b px-4 text-muted-foreground">
        <span className="border-b-2 border-foreground py-2 text-foreground">
          All
        </span>
        <span className="py-2">Notes</span>
        <span className="py-2">Chats</span>
        <span className="py-2">Folders</span>
      </div>
      <div className="space-y-1 p-2">
        <p className="px-2 py-1 text-xs text-muted-foreground">Results</p>
        <div className="flex items-center gap-2 rounded-md bg-foreground/10 px-2 py-2">
          <FileText className="size-4" />
          <span>
            Product <strong>launch</strong>
          </span>
          <span className="ml-auto text-xs text-muted-foreground">Studio</span>
          <CornerDownLeft className="size-3" />
        </div>
        <div className="flex items-center gap-2 px-2 py-2">
          <MessageSquare className="size-4" />
          <span>
            <strong>Launch</strong> ideas
          </span>
          <span className="ml-auto text-xs text-muted-foreground">Studio</span>
        </div>
        <div className="flex items-center gap-2 px-2 py-2">
          <FileText className="size-4" />
          <div className="min-w-0">
            Design brief
            <p className="truncate text-xs text-muted-foreground">
              Prepare the homepage for the studio <strong>launch</strong>.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export function WorkspacePreview() {
  const [step, setStep] = useState<Step>("Edit")
  const [paused, setPaused] = useState(false)
  const [visible, setVisible] = useState(false)
  const [reduce, setReduce] = useState(false)
  const demo = useRef<HTMLElement>(null)
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)")
    const sync = () => setReduce(preference.matches)
    sync()
    preference.addEventListener("change", sync)
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.intersectionRatio >= 0.45),
      { threshold: 0.45 },
    )
    if (demo.current) observer.observe(demo.current)
    return () => {
      observer.disconnect()
      preference.removeEventListener("change", sync)
    }
  }, [])
  useEffect(() => {
    if (!visible || paused || reduce) return
    const timer = window.setTimeout(
      () =>
        setStep(
          steps[
            (steps.findIndex((item) => item.name === step) + 1) % steps.length
          ].name,
        ),
      7000,
    )
    return () => window.clearTimeout(timer)
  }, [visible, step, paused, reduce])
  return (
    <section
      id="demo"
      aria-label="Interactive product demo"
      ref={demo}
      className="scroll-mt-24"
    >
      <Tabs
        value={step}
        onValueChange={(value) => {
          setPaused(true)
          setStep(value as Step)
        }}
        className="gap-0"
      >
        <div className="flex items-center justify-center gap-2">
          <TabsList
            aria-label="Workspace preview"
            className="h-10! rounded-xl bg-foreground/5"
          >
            {steps.map(({ name, icon: Icon }) => (
              <TabsTrigger
                onFocus={() => setPaused(true)}
                key={name}
                value={name}
                onClick={() => setPaused(true)}
                className="gap-1.5 rounded-lg px-2.5 text-[13px] sm:px-5"
              >
                <Icon className="hidden sm:block" aria-hidden />
                {name}
              </TabsTrigger>
            ))}
          </TabsList>
          {!reduce && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={paused ? "Play demo" : "Pause demo"}
              onClick={() => setPaused(!paused)}
            >
              {paused ? <Play /> : <Pause />}
            </Button>
          )}
        </div>
        {steps.map(({ name, caption }) => (
          <TabsContent
            value={name}
            key={name}
            onFocusCapture={() => setPaused(true)}
            onPointerDown={() => setPaused(true)}
          >
            <p className="mx-auto flex min-h-14 items-center justify-center px-2 text-center text-[13px] text-muted-foreground">
              {caption}
            </p>
            <PreviewStep step={name} />
          </TabsContent>
        ))}
      </Tabs>
    </section>
  )
}
