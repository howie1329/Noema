import { Sparkles } from "lucide-react"
import { Extension } from "@tiptap/core"
import { PluginKey } from "@tiptap/pm/state"
import Suggestion from "@tiptap/suggestion"

import {
  filterSlashItems,
  slashCommandItems,
} from "@/components/shell/editor/slash-command-items"
import { createSlashCommandRenderer } from "@/components/shell/editor/slash-command-renderer"

export const slashKey = new PluginKey("slashCommand")
export const SlashCommand = Extension.create({
  name: "slashCommand",

  addProseMirrorPlugins() {
    return [
      Suggestion({
        editor: this.editor,
        char: "/",
        allowedPrefixes: null,
        pluginKey: slashKey,
        items: ({ query, editor }) => {
          const { $from } = editor.state.selection
          const canAsk =
            "noemaAsk" in editor.schema.nodes &&
            $from.depth === 1 &&
            $from.parent.type.name === "paragraph" &&
            $from.parent.textContent.startsWith("/")
          return filterSlashItems(
            query,
            canAsk
              ? [
                  ...slashCommandItems,
                  {
                    title: "Ask Noema",
                    description: "Edit this note",
                    keywords: ["ai", "edit"],
                    icon: Sparkles,
                    run: ({ range }) => {
                      editor
                        .chain()
                        .focus()
                        .insertContentAt(range, "@noema ")
                        .run()
                    },
                  },
                ]
              : slashCommandItems,
          )
        },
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
