import type { Id } from "@convex/_generated/dataModel"

export function isProjectId(
  itemId: string,
  projectNameById: Record<string, string>,
  projects: { _id: Id<"projects"> }[],
): itemId is Id<"projects"> {
  return (
    itemId in projectNameById ||
    projects.some((project) => project._id === itemId)
  )
}