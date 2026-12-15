import { GetStarted } from "@/components/landing/get-started"
import { WorkspacePreview } from "@/components/landing/workspace-preview"

export function Hero() {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-4 pb-8 text-center sm:px-8">
      <section className="py-[clamp(2rem,5vh,4rem)]">
        <h1 className="prose-noema-heading text-[clamp(2.25rem,6vw,3.5rem)] leading-tight tracking-[-0.04em]">
          A place to think.
        </h1>
        <p className="mx-auto mt-3 mb-6 max-w-md text-base text-balance text-muted-foreground">
          Bring your notes, conversations, and research together in one
          workspace.
        </p>
        <GetStarted />
      </section>
      <WorkspacePreview />
    </main>
  )
}
