import { api } from "@convex/_generated/api"
import type { Doc, Id } from "@convex/_generated/dataModel"
import { useConvexAuth, useQuery } from "convex/react"
import { useMemo } from "react"

export type WorkspaceProjectsValue = ReturnType<typeof useWorkspaceProjects>

export function useWorkspaceProjects() {
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth()

  const active = useQuery(
    api.projects.list,
    isAuthenticated ? {} : "skip",
  )
  const archived = useQuery(
    api.projects.listArchived,
    isAuthenticated ? {} : "skip",
  )

  const projects = active ?? []
  const archivedProjects = archived ?? []
  const isLoading =
    authLoading ||
    (isAuthenticated && (active === undefined || archived === undefined))

  const projectsById = useMemo(() => {
    const map: Record<Id<"projects">, Doc<"projects">> = {}
    for (const project of [...projects, ...archivedProjects]) {
      map[project._id] = project
    }
    return map
  }, [archivedProjects, projects])

  const projectNameById = useMemo(() => {
    const map: Record<string, string> = {}
    for (const project of [...projects, ...archivedProjects]) {
      map[project._id] = project.name.trim() || "Untitled project"
    }
    return map
  }, [archivedProjects, projects])

  return {
    projects,
    archivedProjects,
    projectsById,
    projectNameById,
    isLoading,
    isEmpty: isAuthenticated && !isLoading && projects.length === 0,
  }
}