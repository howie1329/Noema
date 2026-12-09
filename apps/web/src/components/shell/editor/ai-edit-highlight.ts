import { Extension } from "@tiptap/core"
import type { Editor } from "@tiptap/core"
import { Plugin, PluginKey } from "@tiptap/pm/state"
import { Decoration, DecorationSet } from "@tiptap/pm/view"

import type { SpliceRange } from "@/lib/ai-edit-splice"

const highlightKey = new PluginKey<DecorationSet>("aiEditHighlight")
const timers = new WeakMap<Editor, ReturnType<typeof setTimeout>>()

export const AiEditHighlight = Extension.create({
  name: "aiEditHighlight",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: highlightKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, previous) {
            const meta = tr.getMeta(highlightKey) as
              { decorations: DecorationSet } | undefined
            if (meta) return meta.decorations
            return previous.map(tr.mapping, tr.doc)
          },
        },
        props: {
          decorations(state) {
            return highlightKey.getState(state) ?? DecorationSet.empty
          },
        },
      }),
    ]
  },
})

export function flashAiEditHighlight(editor: Editor, ranges: SpliceRange[]) {
  if (editor.isDestroyed) return
  const decorations = ranges.flatMap((range) => {
    const marks: Decoration[] = []
    editor.state.doc.forEach((node, offset) => {
      const from = offset
      const to = offset + node.nodeSize
      if (from >= range.from && to <= range.to && to > from) {
        marks.push(Decoration.node(from, to, { class: "ai-edit-highlight" }))
      }
    })
    return marks
  })
  editor.view.dispatch(
    editor.state.tr
      .setMeta(highlightKey, {
        decorations: DecorationSet.create(editor.state.doc, decorations),
      })
      .setMeta("addToHistory", false),
  )
  const previous = timers.get(editor)
  if (previous) clearTimeout(previous)
  timers.set(
    editor,
    setTimeout(() => {
      if (editor.isDestroyed) return
      editor.view.dispatch(
        editor.state.tr
          .setMeta(highlightKey, { decorations: DecorationSet.empty })
          .setMeta("addToHistory", false),
      )
    }, 3_000),
  )
  requestAnimationFrame(() => {
    const target = editor.view.dom.querySelector(".ai-edit-highlight")
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ block: "center" })
    }
  })
}
