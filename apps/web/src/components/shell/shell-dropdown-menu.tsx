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

const shellMenuContentClassName =
  "min-w-[9.5rem] rounded-lg p-1 text-xs shadow-md"

const shellMenuItemClassName =
  "gap-2 rounded-md px-2 py-1.5 text-xs font-normal [&_svg:not([class*='size-'])]:size-3.5"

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