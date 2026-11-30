import { Extension } from "@tiptap/core"
import { PluginKey } from "@tiptap/pm/state"
import Suggestion from "@tiptap/suggestion"

import {
  filterSlashItems,
  slashCommandItems,
} from "@/components/shell/editor/slash-command-items"
import { createSlashCommandRenderer } from "@/components/shell/editor/slash-command-renderer"

export const SlashCommand = Extension.create({
  name: "slashCommand",

  addProseMirrorPlugins() {
    return [
      Suggestion({
        editor: this.editor,
        char: "/",
        allowedPrefixes: null,
        pluginKey: new PluginKey("slashCommand"),
        items: ({ query }) => filterSlashItems(query, slashCommandItems),
        command: ({ editor, range, props }) => {
          props.run({ editor, range })
        },
        render: createSlashCommandRenderer,
        placement: "bottom-start",
        offset: { mainAxis: 6, crossAxis: 0 },
      }),
    ]
  },
})