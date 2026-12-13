import { useState } from "react"
import {
  ChevronDown,
  FileText,
  FolderClosed,
  MessageSquare,
  PanelLeft,
  PenLine,
  RotateCcw,
  Sparkles,
  Square,
} from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs"
import { BrandMark } from "@/components/landing/brand-mark"

const steps = [
  { name: "Write", icon: PenLine, caption: "A quiet place to write." },
  {
    name: "Ask",
    icon: MessageSquare,
    caption: "Start with what you’ve already written.",
  },
  { name: "Edit", icon: Sparkles, caption: "Make changes in place." },
] as const

type Step = (typeof steps)[number]["name"]

function PreviewSidebar() {
  return (
    <div
      aria-hidden
      className="hidden w-52 shrink-0 border-r bg-sidebar p-4 text-sm text-muted-foreground lg:block"
    >
      <div className="mb-8 flex items-center gap-2 font-semibold text-foreground">
        <BrandMark className="size-6" /> Noema
        <PanelLeft className="ml-auto size-4 text-muted-foreground" />
      </div>
      <div className="flex items-center gap-2 px-2 py-2 font-medium text-foreground">
        <ChevronDown className="size-4" /> Studio
      </div>
      <div className="flex items-center gap-2 rounded-md bg-sidebar-accent py-2 pl-6 text-foreground">
        <FileText className="size-4" />
        Product launch
      </div>
      <div className="flex items-center gap-2 py-2 pl-6">
        <FileText className="size-4" />
        Design brief
      </div>
      <div className="flex items-center gap-2 py-2 pl-6">
        <MessageSquare className="size-4" />
        Launch ideas
      </div>
      <div className="flex items-center gap-2 p-2">
        <FolderClosed className="size-4" />
        Research
      </div>
      <div className="flex items-center gap-2 p-2">
        <FolderClosed className="size-4" />
        Personal
      </div>
    </div>
  )
}

function PreviewDocument({ edited }: { edited: boolean }) {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex h-14 items-center gap-2 border-b px-5 text-xs text-muted-foreground sm:px-7">
        Studio <span aria-hidden>/</span> <FileText className="size-3.5" />
        Product launch
      </div>
      <div className="mx-auto max-w-2xl px-5 py-8 font-prose text-[17px] leading-relaxed sm:px-10 sm:py-12 sm:text-lg">
        <h3 className="prose-noema-heading mb-5 text-3xl sm:text-4xl">
          Product launch
        </h3>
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
          Our goal is to help new members publish their first portfolio in under
          ten minutes.
        </p>
        <h4 className="mt-7 mb-2 font-semibold">Before launch</h4>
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
      </div>
    </div>
  )
}

function PreviewStep({ step }: { step: Step }) {
  const [undone, setUndone] = useState(false)
  const editing = step === "Edit"
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <PreviewDocument edited={editing && !undone} />
      {step !== "Write" && (
        <div className="border-t bg-card p-5 leading-relaxed md:w-[32%] md:min-w-60 md:border-t-0 md:border-l md:p-6">
          <p className="ml-4 rounded-2xl rounded-br-sm bg-muted px-4 py-3">
            {editing
              ? "Move the launch to next Monday."
              : "What do we still need to do before launch?"}
          </p>
          <div className="mt-6 mb-2 flex items-center gap-2 font-medium text-ai-accent">
            <Sparkles className="size-4" />
            Noema
          </div>
          {editing ? (
            <>
              <p role="status">
                {undone
                  ? "Edit undone. The launch is back on Friday."
                  : "Moved the launch from Friday to Monday."}
              </p>
              <Button
                variant="outline"
                className="mt-4 rounded-lg"
                onClick={() => setUndone(!undone)}
              >
                <RotateCcw />
                {undone ? "Replay edit" : "Undo"}
              </Button>
            </>
          ) : (
            <p>
              Finish the onboarding copy, review the pricing page, and send the
              launch email.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export function WorkspacePreview() {
  return (
    <Tabs defaultValue="Write" className="gap-6">
      <TabsList
        aria-label="Workspace preview"
        className="mx-auto h-12! max-w-full bg-muted"
      >
        {steps.map(({ name, icon: Icon }) => (
          <TabsTrigger
            key={name}
            value={name}
            className="gap-1.5 px-3 text-muted-foreground data-active:bg-card data-active:shadow-sm sm:px-6 dark:data-active:bg-card motion-reduce:transition-none"
          >
            <Icon aria-hidden />
            {name}
          </TabsTrigger>
        ))}
      </TabsList>
      {steps.map(({ name, caption }) => (
        <TabsContent
          key={name}
          value={name}
          className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200"
        >
          <div className="flex overflow-hidden rounded-2xl border bg-editor text-left shadow-[0_20px_60px_-22px_rgb(0_0_0/0.18)] md:min-h-[510px] dark:shadow-black/30">
            <PreviewSidebar />
            <PreviewStep step={name} />
          </div>
          <p className="mt-6 text-base text-muted-foreground">{caption}</p>
        </TabsContent>
      ))}
    </Tabs>
  )
}
