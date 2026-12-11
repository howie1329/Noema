const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  active: "Active",
  blocked: "Blocked",
  done: "Done",
  archived: "Archived",
}

export function notePropertySummary(args: {
  projectName?: string | null
  type?: string | null
  status?: string | null
  tags?: readonly string[] | null
}): string | null {
  const parts: string[] = []
  const projectName = args.projectName?.trim()
  if (projectName) parts.push(projectName)
  const type = args.type?.trim()
  if (type) parts.push(type)
  if (args.status && STATUS_LABELS[args.status]) {
    parts.push(STATUS_LABELS[args.status])
  }
  const tags = (args.tags ?? []).map((tag) => tag.trim()).filter(Boolean)
  if (tags.length === 1) parts.push(tags[0] ?? "")
  else if (tags.length > 1) parts.push(`${tags.length} tags`)
  const line = parts.filter(Boolean).join(" · ")
  return line.length > 0 ? line : null
}
