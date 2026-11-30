import type { ComponentProps } from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import { cn } from "@workspace/ui/lib/utils"

export { DropdownMenu, DropdownMenuPortal, DropdownMenuTrigger }

export const shellMenuContentClassName =
  "min-w-[9.5rem] rounded-lg border border-border/70 bg-popover p-1 text-xs text-popover-foreground shadow-lg ring-1 ring-foreground/5 dark:ring-foreground/10"

export const shellMenuItemClassName =
  "gap-2 rounded-md px-2 py-1.5 text-xs font-normal text-popover-foreground [&_svg:not([class*='size-'])]:size-3.5"

type ShellDropdownMenuContentProps = ComponentProps<typeof DropdownMenuContent>

export function ShellDropdownMenuContent({
  className,
  ...props
}: ShellDropdownMenuContentProps) {
  return (
    <DropdownMenuContent
      className={cn(shellMenuContentClassName, className)}
      {...props}
    />
  )
}

type ShellDropdownMenuItemProps = ComponentProps<typeof DropdownMenuItem>

export function ShellDropdownMenuItem({
  className,
  ...props
}: ShellDropdownMenuItemProps) {
  return (
    <DropdownMenuItem className={cn(shellMenuItemClassName, className)} {...props} />
  )
}