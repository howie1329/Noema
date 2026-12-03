export const TREE_CHILD_CAP = 24

export function sortSidebarNotes<T extends { sidebarOrder?: number; updatedAt: number }>(
  notes: T[],
): T[] {
  return [...notes].sort((a, b) => {
    const aOrdered = a.sidebarOrder !== undefined
    const bOrdered = b.sidebarOrder !== undefined
    if (aOrdered && bOrdered) {
      if (a.sidebarOrder !== b.sidebarOrder) {
        return (a.sidebarOrder as number) - (b.sidebarOrder as number)
      }
      return b.updatedAt - a.updatedAt
    }
    if (aOrdered) return -1
    if (bOrdered) return 1
    return b.updatedAt - a.updatedAt
  })
}
