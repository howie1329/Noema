import type { Doc, Id } from "@convex/_generated/dataModel"

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { cn } from "@workspace/ui/lib/utils"

const PROJECT_NONE = "__none__" as const

type ProjectSelectProps = {
  id?: string
  value: Id<"projects"> | undefined
  projects: Doc<"projects">[]
  onValueChange: (projectId: Id<"projects"> | null) => void
  className?: string
  disabled?: boolean
}

export function ProjectSelect({
  id,
  value,
  projects,
  onValueChange,
  className,
  disabled,
}: ProjectSelectProps) {
  const selectValue = value ?? PROJECT_NONE

  return (
    <Select
      value={selectValue}
      disabled={disabled}
      onValueChange={(next: string | null) => {
        if (!next) return
        onValueChange(next === PROJECT_NONE ? null : (next as Id<"projects">))
      }}
    >
      <SelectTrigger id={id} size="sm" className={cn("w-full", className)}>
        <SelectValue>
          {projects.find((project) => project._id === value)?.name ?? "None"}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectItem value={PROJECT_NONE}>None</SelectItem>
          {projects.map((project) => (
            <SelectItem key={project._id} value={project._id}>
              {project.name}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
