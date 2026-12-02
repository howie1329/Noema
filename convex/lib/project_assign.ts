import type { Doc, Id } from "../_generated/dataModel"
import type { MutationCtx, QueryCtx } from "../_generated/server"

export class ProjectAssignError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "ProjectAssignError"
  }
}

export function normalizeProjectName(input: string): string {
  const trimmed = input.trim()
  if (!trimmed) {
    throw new ProjectAssignError("Project name is required")
  }
  return trimmed
}

export async function requireOwnedProject(
  ctx: QueryCtx | MutationCtx,
  projectId: Id<"projects">,
  userId: Id<"users">,
): Promise<Doc<"projects">> {
  const project = await ctx.db.get("projects", projectId)
  if (!project || project.userId !== userId) {
    throw new ProjectAssignError("Project not found")
  }
  return project
}

export async function requireAssignableProject(
  ctx: QueryCtx | MutationCtx,
  projectId: Id<"projects">,
  userId: Id<"users">,
): Promise<Doc<"projects">> {
  const project = await requireOwnedProject(ctx, projectId, userId)
  if (project.archived) {
    throw new ProjectAssignError("Cannot assign to an archived project")
  }
  return project
}