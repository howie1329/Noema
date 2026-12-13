import {
  createChange,
  createRovingFocus,
  createTreeReorder,
  definePrimitive,
  type ChangeDetails,
  type TreePlace,
  type TreeReorderDraft,
  type TreeReorderReason,
  type TreeReorderRow,
} from "@ui-sdk/core"

import {
  isTreePickupDisabled,
  parseTreeKey,
  type TreeRow,
} from "@/lib/sidebar-project-tree"

export type ProjectsTreeRowsChangeDetails = ChangeDetails<TreeReorderReason> &
  TreePlace & { key: string }

type ProjectsTreeOptions = {
  rows?: TreeRow[]
  defaultRows?: TreeRow[]
  onRowsChange?: (
    rows: TreeRow[],
    details: ProjectsTreeRowsChangeDetails,
  ) => void
  expandedKeys?: string[]
  defaultExpandedKeys?: string[]
  onExpandedKeysChange?: (
    expandedKeys: string[],
    details: ChangeDetails<"press" | "list-navigation">,
  ) => void
  selectedKey?: string | null
  labels?: Record<string, string>
  onActivate?: (key: string, event?: Event) => void
}

type ProjectsTreeState = {
  rows: TreeReorderRow[]
  moving: TreeReorderDraft | null
  focused: string | null
  expandedKeys: string[]
  selectedKey: string | null
}

export const projectsTree = definePrimitive({
  name: "projects-tree",
  options: {
    rows: "value",
    defaultRows: "value",
    onRowsChange: "callback",
    expandedKeys: "list",
    defaultExpandedKeys: "list",
    onExpandedKeysChange: "callback",
    selectedKey: "string",
    labels: "value",
    onActivate: "callback",
  },
  controlled: ["rows", "expandedKeys"],
  state: (options: ProjectsTreeOptions): ProjectsTreeState => ({
    rows: options.rows ?? options.defaultRows ?? [],
    moving: null,
    focused: null,
    expandedKeys: options.expandedKeys ?? options.defaultExpandedKeys ?? [],
    selectedKey: options.selectedKey ?? null,
  }),
  sync: (options: ProjectsTreeOptions) => ({
    ...(options.rows === undefined ? {} : { rows: options.rows }),
    ...(options.expandedKeys === undefined
      ? {}
      : { expandedKeys: options.expandedKeys }),
    ...(options.selectedKey === undefined
      ? {}
      : { selectedKey: options.selectedKey }),
  }),
  api: (context) => {
    const change = createChange(context)
    const tree = createTreeReorder(context, {
      key: "rows",
      draft: "moving",
      set: (value, details) => change("rows", value, details),
      indent: () => 20,
      maxDepth: () => 1,
      disabled: isTreePickupDisabled,
      label: (key) => context.options().labels?.[key],
      preview: true,
    })
    const roving = createRovingFocus(context, {
      slot: "row",
      key: "focused",
      orientation: () => "vertical",
      remember: true,
    })

    function toggleExpand(key: string, event?: Event) {
      const parsed = parseTreeKey(key)
      if (parsed?.kind !== "project") return
      const current = context.store.get().expandedKeys
      const next = current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key]
      change("expandedKeys", next, {
        reason: event instanceof KeyboardEvent ? "list-navigation" : "press",
        event,
      })
    }

    function handleBranchKey(event: KeyboardEvent, key: string): boolean {
      const parsed = parseTreeKey(key)
      const expanded = context.store.get().expandedKeys
      if (event.key === "ArrowRight" && parsed?.kind === "project") {
        if (!expanded.includes(key)) {
          event.preventDefault()
          toggleExpand(key, event)
          return true
        }
      }
      if (event.key === "ArrowLeft") {
        if (parsed?.kind === "project" && expanded.includes(key)) {
          event.preventDefault()
          toggleExpand(key, event)
          return true
        }
        if (
          parsed?.kind === "note" ||
          parsed?.kind === "chat" ||
          parsed?.kind === "anchored-chat" ||
          parsed?.kind === "show-all"
        ) {
          const rows = tree.rows(context.store.get())
          const index = rows.findIndex((row) => row.key === key)
          for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
            const parent = rows[cursor]
            if (parent.depth === 0) {
              event.preventDefault()
              roving.focus(parent.key)
              return true
            }
          }
        }
      }
      return false
    }

    return {
      tree,
      roving,
      toggleExpand,
      handleBranchKey,
      activate(key: string, event?: Event) {
        context.options().onActivate?.(key, event)
      },
    }
  },
  slots: (slot) => ({
    root: slot({
      attrs: () => ({
        role: "tree",
      }),
    }),
    row: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, part) => {
        const row = part.api.tree
          .rows(state)
          .find((item: TreeReorderRow) => item.key === part.key)
        const depth = row?.depth ?? 0
        const parsed = parseTreeKey(part.key)
        const expanded =
          parsed?.kind === "project"
            ? state.expandedKeys.includes(part.key)
            : undefined
        return {
          role: "treeitem",
          "aria-level": String(depth + 1),
          "aria-selected": state.selectedKey === part.key ? "true" : "false",
          ...(expanded === undefined
            ? {}
            : { "aria-expanded": expanded ? "true" : "false" }),
          tabindex: part.api.roving.tabIndex(state, part),
          "data-depth": String(depth),
          "data-active": state.selectedKey === part.key ? "" : undefined,
          "data-moving": part.api.tree.moving(state, part.key) ? "" : undefined,
          "data-dragging": part.api.tree.dragging(state, part.key)
            ? ""
            : undefined,
          "data-pickup-disabled": isTreePickupDisabled(part.key)
            ? ""
            : undefined,
        }
      },
      press: ({ api, key }, event) => {
        if (event?.target instanceof Element && event.target.closest("button"))
          return
        api.activate(key, event)
      },
      on: {
        keydown: (event, { el, api, key }) => {
          if (event.target !== el) return
          if (api.tree.keydown(event, key)) return
          if (event.key === "Enter") {
            event.preventDefault()
            api.activate(key, event)
            return
          }
          if (api.handleBranchKey(event, key)) return
          api.roving.keydown(event, el)
        },
        pointerdown: (event, { api, key }) => {
          if (event.target instanceof Element && event.target.closest("button"))
            return
          api.tree.pointerdown(event, key)
        },
      },
      bind: (el, part) => {
        const unbindTree = part.api.tree.bind(el, part.key)
        const unbindRoving = part.api.roving.bind(el, part)
        return () => {
          unbindTree()
          unbindRoving()
        }
      },
    }),
    indicator: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, part) => ({
        type: "button",
        tabindex: "-1",
        "aria-label": state.expandedKeys.includes(part.key)
          ? "Collapse folder"
          : "Expand folder",
      }),
      on: {
        pointerdown: (event) => {
          event.stopPropagation()
        },
        click: (event, { api, key }) => {
          event.stopPropagation()
          api.toggleExpand(key, event)
        },
      },
    }),
  }),
  agent: { actions: ["activate", "toggleExpand"] },
})

export type { ProjectsTreeOptions }
