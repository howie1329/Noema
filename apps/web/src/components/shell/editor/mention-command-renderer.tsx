import { ReactRenderer } from "@tiptap/react"
import type { SuggestionKeyDownProps, SuggestionProps } from "@tiptap/suggestion"

import { MentionCommandList } from "@/components/shell/editor/mention-command-list"
import type { MentionMenuItem } from "@/components/shell/editor/mention-items"

type MenuProps = {
  items: MentionMenuItem[]
  selectedIndex: number
  command: (item: MentionMenuItem) => void
  onHoverIndex: (index: number) => void
}

function MentionCommandListView(props: MenuProps) {
  return (
    <MentionCommandList
      items={props.items}
      selectedIndex={props.selectedIndex}
      onSelect={(item) => props.command(item)}
      onHoverIndex={props.onHoverIndex}
    />
  )
}

export function createMentionRenderer() {
  let component: ReactRenderer<unknown, MenuProps> | null = null
  let unmount: (() => void) | null = null
  let selectedIndex = 0
  let latestProps: SuggestionProps<MentionMenuItem, MentionMenuItem> | null =
    null

  const syncProps = () => {
    if (!component || !latestProps) return
    component.updateProps({
      items: latestProps.items,
      selectedIndex,
      command: latestProps.command,
      onHoverIndex: (index: number) => {
        selectedIndex = index
        syncProps()
      },
    })
  }

  return {
    onStart(props: SuggestionProps<MentionMenuItem, MentionMenuItem>) {
      selectedIndex = 0
      latestProps = props
      component = new ReactRenderer(MentionCommandListView, {
        props: {
          items: props.items,
          selectedIndex,
          command: props.command,
          onHoverIndex: (index: number) => {
            selectedIndex = index
            syncProps()
          },
        },
        editor: props.editor,
      })
      unmount = props.mount(component.element)
    },
    onUpdate(props: SuggestionProps<MentionMenuItem, MentionMenuItem>) {
      latestProps = props
      selectedIndex = Math.min(selectedIndex, Math.max(0, props.items.length - 1))
      syncProps()
    },
    onExit() {
      unmount?.()
      component?.destroy()
      component = null
      unmount = null
      latestProps = null
      selectedIndex = 0
    },
    onKeyDown(props: SuggestionKeyDownProps) {
      if (!latestProps || latestProps.items.length === 0) return false
      const items = latestProps.items
      if (props.event.key === "ArrowUp") {
        selectedIndex = (selectedIndex + items.length - 1) % items.length
        syncProps()
        return true
      }
      if (props.event.key === "ArrowDown") {
        selectedIndex = (selectedIndex + 1) % items.length
        syncProps()
        return true
      }
      if (props.event.key === "Enter") {
        const item = items.at(selectedIndex)
        if (!item) return false
        latestProps.command(item)
        return true
      }
      return false
    },
  }
}
