import { GetStarted } from "@/components/landing/get-started"
import { WorkspacePreview } from "@/components/landing/workspace-preview"

export function Hero() {
  return (
    <main className="mx-auto w-full max-w-[1184px] px-5 text-center sm:px-8">
      <section className="pt-16 pb-14 sm:pt-20 sm:pb-16 lg:pt-24">
        <h1 className="prose-noema-heading text-[clamp(2.75rem,6.4vw,5rem)] leading-[1.02] tracking-[-0.045em]">
          Your notes,
          <br />
          in conversation.
        </h1>
        <p className="mx-auto mt-6 mb-8 max-w-[29rem] text-[17px] leading-relaxed text-balance text-muted-foreground sm:text-xl sm:leading-[1.5]">
          Write, ask questions, and think through your work in one connected
          workspace.
        </p>
        <GetStarted />
      </section>
      <WorkspacePreview />
      <section className="py-24 sm:py-36">
        <h2 className="prose-noema-heading mb-7 text-4xl tracking-tight sm:text-5xl">
          Make room for thought.
        </h2>
        <GetStarted />
      </section>
    </main>
  )
}
