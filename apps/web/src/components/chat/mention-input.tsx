import { EditorContent, useEditor } from "@tiptap/react"
import { Node, Extension, type Editor, type JSONContent } from "@tiptap/core"
import { history, undo, redo } from "@tiptap/pm/history"
import { mentionMarkdown } from "@convex/lib/mentions"
import {
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import type { MentionSearchHit } from "../shell/editor/mention-items"
import { icons, MentionWorkspace, segments } from "./chat-mentions"

const extensions = [
  Node.create({ name: "doc", topNode: true, content: "paragraph+" }),
  Node.create({
    name: "paragraph",
    group: "block",
    content: "inline*",
    renderHTML: () => ["p", 0],
  }),
  Node.create({ name: "text", group: "inline" }),
  Node.create({
    name: "reference",
    group: "inline",
    inline: true,
    atom: true,
    selectable: false,
    addAttributes: () => ({
      id: { default: "" },
      kind: { default: "" },
      title: { default: "" },
    }),
    renderHTML: ({ node }) => [
      "span",
      { class: "chat-reference", "data-kind": node.attrs.kind },
      ["span", {}, "@" + node.attrs.title],
      [
        "button",
        {
          type: "button",
          "aria-label": "Remove " + node.attrs.title,
          "data-remove-reference": "",
        },
        "×",
      ],
    ],
    renderText: ({ node }) =>
      mentionMarkdown(node.attrs.kind, node.attrs.id, node.attrs.title),
  }),
  Extension.create({
    name: "composerHistory",
    addProseMirrorPlugins: () => [history()],
    addKeyboardShortcuts() {
      return {
        "Mod-z": () => undo(this.editor.state, this.editor.view.dispatch),
        "Mod-Shift-z": () => redo(this.editor.state, this.editor.view.dispatch),
      }
    },
  }),
]
function content(value: string): JSONContent {
  return {
    type: "doc",
    content: value
      .split("\n")
      .map((line) => ({
        type: "paragraph",
        content: segments(line).map((part) =>
          typeof part === "string"
            ? { type: "text", text: part }
            : { type: "reference", attrs: part },
        ),
      })),
  }
}
function serialize(editor: Editor) {
  return editor.getText({
    blockSeparator: "\n",
    textSerializers: {
      text: ({ node }) =>
        (node.text ?? "").replace(/\]\(noema:\/\//g, "] (noema://"),
    },
  })
}
type Trigger = { from: number; to: number; query: string }
function trigger(editor: Editor): Trigger | null {
  const { empty, $from } = editor.state.selection
  if (!empty) return null
  const prefix = $from.parent.textBetween(0, $from.parentOffset, "", "\uFFFC")
  const match = prefix.match(/(?:^|\s)@([^@\n\uFFFC]{0,80})$/)
  return match
    ? {
        from: $from.pos - match[1]!.length - 1,
        to: $from.pos,
        query: match[1]!,
      }
    : null
}

export function MentionInput({
  input,
  onChange,
  placeholder,
  compact,
  busy,
  sendOnEnter,
  chatId,
}: {
  input: string
  onChange: (s: string) => void
  placeholder: string
  compact: boolean
  busy: boolean
  sendOnEnter: boolean
  chatId?: string
}) {
  const workspace = useContext(MentionWorkspace)
  const list = useId()
  const [menu, setMenu] = useState<Trigger | null>(null)
  const [hits, setHits] = useState<MentionSearchHit[]>([])
  const [status, setStatus] = useState("")
  const [index, setIndex] = useState(0)
  const keys = useRef<(e: KeyboardEvent) => boolean>(() => false)
  const search = useRef(workspace?.search)
  search.current = workspace?.search
  function refresh(editor: Editor) {
    const next = search.current ? trigger(editor) : null
    setMenu((prev) =>
      next && prev?.from === next.from && prev.query === next.query
        ? prev
        : next,
    )
  }
  const editor = useEditor({
    extensions,
    immediatelyRender: false,
    content: content(input),
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-haspopup": "listbox",
        "aria-multiline": "true",
        "aria-label": "Message",
        "data-slot": "input-group-control",
        class: "chat-entry",
      },
      handleKeyDown: (_, event) => keys.current(event),
      handleClickOn(view, _pos, node, nodePos, event) {
        if (
          node.type.name !== "reference" ||
          !(event.target as HTMLElement).closest("[data-remove-reference]")
        )
          return false
        view.dispatch(view.state.tr.delete(nodePos, nodePos + node.nodeSize))
        view.focus()
        return true
      },
      handlePaste(view, event) {
        const raw = event.clipboardData?.getData("text/plain")
        if (!raw) return false
        // Only a picker selection creates an active source.
        const text = raw.replace(/\]\(noema:\/\//g, "] (noema://")
        const doc = view.state.schema.nodeFromJSON(content(text))
        const slice = doc.slice(1, doc.content.size - 1, true)
        view.dispatch(view.state.tr.replaceSelection(slice))
        return true
      },
    },
    onUpdate: ({ editor }) => {
      onChange(serialize(editor))
      refresh(editor)
    },
    onSelectionUpdate: ({ editor }) => refresh(editor),
    onBlur: () => setMenu(null),
  })
  useLayoutEffect(() => {
    if (!editor) return
    const el = editor.view.dom
    el.tabIndex = busy ? -1 : 0
    el.dataset.placeholder = placeholder
    el.dataset.empty = String(!input)
    el.setAttribute("aria-autocomplete", "list")
    if (menu) {
      el.setAttribute("aria-controls", list)
      if (hits[index])
        el.setAttribute("aria-activedescendant", list + "-" + index)
      else el.removeAttribute("aria-activedescendant")
    } else {
      el.removeAttribute("aria-controls")
      el.removeAttribute("aria-activedescendant")
    }
    if (editor.isEditable === busy) editor.setEditable(!busy, false)
    if (serialize(editor) !== input) {
      editor.commands.setContent(content(input), { emitUpdate: false })
      editor.commands.setTextSelection(editor.state.doc.content.size - 1)
      setMenu(null)
    }
  }, [editor, input, placeholder, busy, menu, hits, index, list])
  useEffect(() => {
    if (!menu) return
    let alive = true
    setIndex(0)
    setHits([])
    setStatus("Searching…")
    const timer = setTimeout(
      () => {
        search
          .current?.(menu.query, chatId)
          .then((items) => {
            if (!alive) return
            setHits(items)
            setStatus(items.length ? "" : "No matching sources")
          })
          .catch(() => {
            if (alive) setStatus("Couldn’t load sources")
          })
      },
      menu.query ? 100 : 0,
    )
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [menu, chatId])
  useEffect(() => {
    if (menu)
      document
        .getElementById(list + "-" + index)
        ?.scrollIntoView?.({ block: "nearest" })
  }, [index, menu, list])
  function choose(hit: MentionSearchHit) {
    if (!editor || !menu) return
    const selected = new Set(
      segments(serialize(editor)).flatMap((s) =>
        typeof s === "string" ? [] : [s.id],
      ),
    )
    if (!selected.has(hit.id) && selected.size >= 12) {
      setStatus("Remove a source to add another. You can use 12 per message.")
      setHits([])
      return
    }
    editor
      .chain()
      .focus()
      .insertContentAt({ from: menu.from, to: menu.to }, [
        { type: "reference", attrs: hit },
        { type: "text", text: " " },
      ])
      .run()
    setMenu(null)
  }
  keys.current = (event) => {
    if (event.isComposing || !editor) return false
    if (menu) {
      if (event.key === "Escape") {
        setMenu(null)
        event.stopPropagation()
        return true
      }
      if (
        hits.length &&
        (event.key === "ArrowUp" || event.key === "ArrowDown")
      ) {
        setIndex(
          (i) =>
            (i + (event.key === "ArrowDown" ? 1 : -1) + hits.length) %
            hits.length,
        )
        return true
      }
      if (
        (event.key === "Enter" || event.key === "Tab") &&
        !event.shiftKey &&
        hits[index]
      ) {
        choose(hits[index]!)
        return true
      }
      if (event.key === "Enter" && status === "Searching…" && !event.shiftKey)
        return true
    }
    if (
      event.key === "Backspace" &&
      editor.state.selection.empty &&
      editor.state.selection.$from.nodeBefore?.type.name === "reference"
    ) {
      const pos = editor.state.selection.from
      return editor.commands.deleteRange({ from: pos - 1, to: pos })
    }
    if (event.key !== "Enter") return false
    if (event.shiftKey || !(sendOnEnter || event.ctrlKey || event.metaKey))
      return editor.commands.splitBlock()
    editor.view.dom.closest("form")?.requestSubmit()
    return true
  }
  return (
    <div className="relative w-full min-w-0" data-compact={compact}>
      {menu && (
        <div
          id={list}
          role="listbox"
          aria-label="Mention a source"
          className="absolute inset-x-0 bottom-full z-50 mb-1 max-h-[min(40dvh,16rem)] overflow-y-auto rounded-xl border bg-popover p-1 text-sm text-popover-foreground shadow-lg"
        >
          {status && (
            <div role="status" className="p-2 text-muted-foreground">
              {status}
            </div>
          )}
          {hits.map((hit, i) => {
            const Icon = icons[hit.kind]
            return (
              <button
                type="button"
                role="option"
                aria-selected={i === index}
                id={list + "-" + i}
                key={hit.id}
                onMouseDown={(e) => e.preventDefault()}
                onMouseMove={() => setIndex(i)}
                onClick={() => choose(hit)}
                className="flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-left aria-selected:bg-accent"
              >
                <Icon className="size-4 shrink-0" aria-label={hit.kind} />
                <span className="truncate">{hit.title}</span>
                <span className="ml-auto max-w-[40%] truncate text-xs text-muted-foreground">
                  {hit.folder}
                </span>
              </button>
            )
          })}
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  )
}
