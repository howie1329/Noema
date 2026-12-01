import { MessageSquare } from "lucide-react"

import { ScrollArea } from "@workspace/ui/components/scroll-area"

type ChatStubProps = {
  title: string
  preview?: string
}

export function ChatStub({ title, preview }: ChatStubProps) {
  return (
    <ScrollArea className="h-full min-h-0 flex-1">
      <div className="mx-auto flex w-full max-w-[720px] flex-col gap-3 px-5 py-5">
        <div className="flex items-center gap-1.5">
          <MessageSquare className="size-3.5 text-muted-foreground" />
          <h1 className="prose-noema-heading text-[1.875rem] leading-[1.2] text-foreground">
            {title}
          </h1>
        </div>
        {preview ? (
          <p className="text-sm leading-relaxed text-foreground/90">{preview}</p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          This chat is open in Ask Noema on the right. Use the sidebar + menu to
          start another.
        </p>
      </div>
    </ScrollArea>
  )
}
