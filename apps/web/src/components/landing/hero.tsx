import {
  Brain,
  Download,
  Link2,
  MessageSquare,
  PenLine,
  Undo2,
} from "lucide-react"

import { cn } from "@workspace/ui/lib/utils"

import { AccountCard } from "@/components/landing/account-card"
import { BrandMark } from "@/components/landing/brand-mark"

const TODAY = [
  { icon: PenLine, label: "Write a note", ai: false },
  {
    icon: MessageSquare,
    label: "Ask from that note or its project",
    ai: true,
  },
  {
    icon: Undo2,
    label: "Requested edits written in, with undo",
    ai: true,
  },
] as const

const NEXT = [
  {
    icon: Link2,
    label: "Links you accept in a review queue",
    ai: true,
  },
  { icon: Brain, label: "Memory you can correct", ai: true },
  { icon: Download, label: "Export", ai: false },
] as const

export function Hero() {
  return (
    <section className="flex flex-1 items-center px-4 py-10 sm:px-6 sm:py-12 lg:px-8 lg:py-14">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-14">
        <div className="max-w-xl">
          <div className="flex items-center gap-2">
            <BrandMark className="h-6 w-6" />
            <span className="text-sm font-semibold tracking-tight">Noema</span>
            <span className="text-xs text-muted-foreground">no-EE-muh</span>
          </div>
          <h2 className="prose-noema-heading mt-4 text-3xl text-foreground sm:text-4xl sm:leading-[1.12]">
            An assistant that knows your notes, and notes that can think.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-pretty text-muted-foreground">
            Write and ask in one place. The assistant starts from your notes
            instead of a blank page. A requested edit is written when you ask,
            and you can undo it.
          </p>
          <EditExample />
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <PointGroup title="Today" points={TODAY} />
            <PointGroup title="Next" points={NEXT} />
          </div>
        </div>
        <AccountCard />
      </div>
    </section>
  )
}

function EditExample() {
  return (
    <figure
      aria-label="Example of a requested edit"
      className="mt-5 max-w-md rounded-xl border border-border/80 bg-editor px-3.5 py-3 shadow-sm"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-foreground">Weekly review</p>
        <span className="inline-flex h-6 items-center rounded-md border border-border px-2 text-xs text-foreground">
          Undo
        </span>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground line-through decoration-muted-foreground/60">
        Ship memory before the editor.
      </p>
      <p className="font-serif mt-1 w-fit rounded-sm bg-violet-400/25 px-1 py-0.5 text-sm leading-relaxed text-foreground">
        Ship the editor before memory.
      </p>
      <p className="mt-2 text-xs leading-relaxed text-foreground">
        <span className="font-semibold text-violet-700 dark:text-violet-200">
          @noema
        </span>{" "}
        Put the editor first.
      </p>
      <figcaption className="sr-only">
        Example. The ask &quot;Put the editor first&quot; rewrote the sentence,
        and Undo is available.
      </figcaption>
    </figure>
  )
}

function PointGroup({
  title,
  points,
}: {
  title: string
  points: ReadonlyArray<{
    icon: typeof PenLine
    label: string
    ai: boolean
  }>
}) {
  return (
    <div>
      <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      <ul className="mt-2 space-y-2">
        {points.map((point) => (
          <li
            key={point.label}
            className="flex items-center gap-2.5 text-xs text-foreground"
          >
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full",
                point.ai
                  ? "bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300"
                  : "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
              )}
            >
              <point.icon className="size-3" aria-hidden />
            </span>
            {point.label}
          </li>
        ))}
      </ul>
    </div>
  )
}
