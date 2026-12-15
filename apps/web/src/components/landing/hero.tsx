import { ArrowDown, ArrowUp, Sparkles } from "lucide-react"
import { Kbd } from "@workspace/ui/components/kbd"
import { GetStarted } from "./get-started"
import { Wordmark } from "./landing-nav"
import { SearchPreview, WorkspacePreview } from "./workspace-preview"
import { ModeToggle } from "../mode-toggle"

const features = [
  [
    "Write",
    "Start with a blank page. Use Markdown or type / to add a heading, list, or quote.",
  ],
  [
    "Ask",
    "Select a passage and ask a question. The conversation stays with the note.",
  ],
  [
    "Edit",
    "Ask Noema to revise a sentence or update a date. Review the change and undo it in one click.",
  ],
]

export function Hero() {
  return (
    <>
      <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-8">
        <section className="pt-12 pb-10 text-center md:pt-[clamp(3rem,7vh,6rem)] md:pb-12">
          <h1 className="prose-noema-heading text-[clamp(2.75rem,7vw,4.5rem)] leading-[1.1] tracking-[-0.045em]">
            A place to think.
          </h1>
          <p className="mx-auto mt-5 max-w-[34rem] text-base leading-7 text-balance text-muted-foreground sm:text-lg">
            Write notes, ask questions, and let AI work alongside you.
            Everything stays connected in one workspace.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-5">
            <GetStarted />
            <a
              href="#demo"
              className="inline-flex items-center gap-1.5 py-2 text-sm font-medium hover:underline underline-offset-4"
            >
              See how it works <ArrowDown className="size-4" aria-hidden />
            </a>
          </div>
        </section>
        <WorkspacePreview />
        <section id="product" className="scroll-mt-20 py-20 sm:py-28">
          <h2 className="landing-heading text-center">
            Everything belongs together.
          </h2>
          <div className="mt-10 grid border-y sm:grid-cols-3 sm:divide-x max-sm:divide-y">
            {features.map(([name, description], i) => (
              <div key={name} className="px-2 py-7 sm:px-6 sm:py-10 lg:px-10">
                <span className="text-xs text-muted-foreground tabular-nums">
                  0{i + 1}
                </span>
                <h3 className="mt-3 font-heading text-3xl tracking-tight">
                  {name}
                </h3>
                <p className="mt-2 leading-6 text-muted-foreground">
                  {description}
                </p>
              </div>
            ))}
          </div>
        </section>
        <div className="mx-auto max-w-[1040px] space-y-20 pb-20 md:space-y-28 md:pb-28">
          <section className="landing-feature">
            <div>
              <h2 className="landing-heading">
                Ask about the passage you’re reading.
              </h2>
              <p>
                Highlight a few lines and ask Noema what they mean. The answer
                opens beside your draft, so you can keep your place.
              </p>
            </div>
            <figure
              className="landing-sample"
              aria-label="Example of a question about selected text"
            >
              <div className="landing-window max-w-sm space-y-5 p-5 text-[13px] leading-[21px]">
                <div className="flex items-center gap-2 font-medium">
                  <Sparkles className="size-4 text-ai-accent" /> Ask Noema
                </div>
                <blockquote className="border-l-2 border-ai-accent pl-3 text-muted-foreground">
                  “I spent more time choosing a template than putting my
                  portfolio together.”
                </blockquote>
                <p className="ml-auto w-fit rounded-xl bg-foreground/[0.06] px-3 py-2">
                  What should we change?
                </p>
                <p>
                  Start with one template already selected. Let people add their
                  work first and change the layout later.
                </p>
              </div>
            </figure>
          </section>
          <section className="landing-feature">
            <div className="md:order-last">
              <h2 className="landing-heading">Find what you were thinking.</h2>
              <p>
                Search notes, chats, and folders together. Type a few words you
                remember, even if you’ve forgotten the title.
              </p>
              <div className="mt-5 flex items-center gap-1.5 text-sm text-muted-foreground">
                <Kbd>⌘</Kbd>
                <Kbd>K</Kbd>
                <span className="mx-1">or</span>
                <Kbd>Ctrl</Kbd>
                <Kbd>K</Kbd>
              </div>
            </div>
            <figure
              className="landing-sample"
              aria-label="Example search across the workspace"
            >
              <SearchPreview />
            </figure>
          </section>
        </div>
        <section className="border-t py-20 text-center md:py-28">
          <h2 className="landing-heading mb-7">Make room for thought.</h2>
          <GetStarted />
        </section>
      </main>
      <footer className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-3 border-t px-4 py-7 sm:px-8">
        <Wordmark />
        <div className="flex items-center gap-4 text-[13px] text-muted-foreground">
          <span>© {new Date().getFullYear()} Noema</span>
          <a
            href="#top"
            aria-label="Back to top"
            className="p-2 hover:text-foreground"
          >
            <ArrowUp className="size-4" />
          </a>
          <ModeToggle />
        </div>
      </footer>
    </>
  )
}
