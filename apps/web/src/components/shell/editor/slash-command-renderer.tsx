import { ReactRenderer } from "@tiptap/react"
import type { SuggestionKeyDownProps, SuggestionProps } from "@tiptap/suggestion"

import { SlashCommandList } from "@/components/shell/editor/slash-command-list"
import type { SlashCommandItem } from "@/components/shell/editor/slash-command-items"

type SlashMenuProps = {
  items: SlashCommandItem[]
  selectedIndex: number
  command: (item: SlashCommandItem) => void
  onHoverIndex: (index: number) => void
}

function SlashCommandListView({
  items,
  selectedIndex,
  command,
  onHoverIndex,
}: SlashMenuProps) {
  return (
    <SlashCommandList
      items={items}
      selectedIndex={selectedIndex}
      onSelect={(item) => command(item)}
      onHoverIndex={onHoverIndex}
    />
  )
}

export function createSlashCommandRenderer() {
  let component: ReactRenderer<unknown, SlashMenuProps> | null = null
  let unmount: (() => void) | null = null
  let selectedIndex = 0
  let latestProps: SuggestionProps<SlashCommandItem, SlashCommandItem> | null =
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
    onStart(props: SuggestionProps<SlashCommandItem, SlashCommandItem>) {
      selectedIndex = 0
      latestProps = props
      component = new ReactRenderer(SlashCommandListView, {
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

    onUpdate(props: SuggestionProps<SlashCommandItem, SlashCommandItem>) {
      latestProps = props
      selectedIndex = Math.min(
        selectedIndex,
        Math.max(0, props.items.length - 1),
      )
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
      if (!latestProps) {
        return false
      }

      const items = latestProps.items
      if (items.length === 0) {
        return false
      }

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
        if (!item) {
          return false
        }
        latestProps.command(item)
        return true
      }

      return false
    },
  }
}