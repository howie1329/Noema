import { useEffect, useState, type ReactNode } from "react"
import { ChevronRight } from "lucide-react"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible"

export function sidebarSectionKey(account: string, label: string) {
  return `noema:sidebar:${account}:${label}`
}

export function SidebarSection({
  account,
  label,
  expand,
  action,
  children,
}: {
  account: string
  label: string
  expand?: boolean
  action?: ReactNode
  children: ReactNode
}) {
  const key = sidebarSectionKey(account, label)
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(key) !== "closed"
    } catch {
      return true
    }
  })
  useEffect(() => {
    if (expand) setOpen(true)
  }, [expand])
  useEffect(() => {
    try {
      localStorage.setItem(key, open ? "open" : "closed")
    } catch {
      /* Storage may be unavailable. */
    }
  }, [key, open])
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="shrink-0">
      <div className="mb-1 flex items-center text-muted-foreground">
        <CollapsibleTrigger className="nav-section flex h-6 flex-1 items-center gap-1.5 rounded-md px-2 text-xs font-medium hover:text-foreground">
          <ChevronRight className={open ? "size-3.5 rotate-90" : "size-3.5"} />
          {label}
        </CollapsibleTrigger>
        {action}
      </div>
      <CollapsibleContent>{children}</CollapsibleContent>
    </Collapsible>
  )
}
