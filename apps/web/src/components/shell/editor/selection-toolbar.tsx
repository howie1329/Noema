import { useEditorState, type Editor } from "@tiptap/react"
import { BubbleMenu } from "@tiptap/react/menus"
import { TextSelection } from "@tiptap/pm/state"
import { Bold, Italic, Strikethrough, Code, Link, Sparkles } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { slashKey } from "./slash-command-extension"

const marks = [
  ["bold", Bold, "Bold"],
  ["italic", Italic, "Italic"],
  ["strike", Strikethrough, "Strikethrough"],
  ["code", Code, "Inline code"],
] as const

export function SelectionToolbar({
  editor,
  onAsk,
}: {
  editor: Editor
  onAsk?: (text: string) => void
}) {
  const [link, setLink] = useState<string | null>(null)
  const toolbar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = editor.view.dom
    function focusToolbar(event: KeyboardEvent) {
      if (event.altKey && event.key === "F10" && toolbar.current?.isConnected) {
        event.preventDefault()
        toolbar.current.querySelector("select")?.focus()
      }
    }
    root.addEventListener("keydown", focusToolbar)
    return () => root.removeEventListener("keydown", focusToolbar)
  }, [editor])
  const active = useEditorState({
    editor,
    selector: () => ({
      heading: editor.getAttributes("heading").level ?? 0,
      marks: marks.map(([mark]) => editor.isActive(mark)),
      link: editor.isActive("link"),
    }),
  })
  return (
    <BubbleMenu
      editor={editor}
      updateDelay={80}
      options={{
        placement: "top",
        offset: 8,
        flip: true,
        shift: { padding: 8 },
        onHide: () => setLink(null),
      }}
      shouldShow={({ state, view, from, to }) =>
        !view.dragging &&
        editor.isEditable &&
        state.selection instanceof TextSelection &&
        (view.hasFocus() ||
          !!toolbar.current?.contains(document.activeElement)) &&
        !slashKey.getState(state)?.active &&
        !editor.isActive("codeBlock") &&
        !state.selection.empty &&
        !!state.doc.textBetween(from, to).trim()
      }
    >
      <div
        role="group"
        aria-label="Format selection"
        aria-keyshortcuts="Alt+F10"
        ref={toolbar}
        className="note-selection"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault()
            setLink(null)
            editor.commands.focus()
            editor.commands.setTextSelection(editor.state.selection.to)
          }
        }}
        onMouseDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) e.preventDefault()
        }}
      >
        {link !== null ? (
          <form
            className="flex items-center"
            onSubmit={(event) => {
              event.preventDefault()
              const url = link.trim()
              const chain = editor.chain().focus().extendMarkRange("link")
              if (url)
                chain
                  .setLink({
                    href: /^(https?:|mailto:)/i.test(url)
                      ? url
                      : "https://" + url,
                  })
                  .run()
              else chain.unsetLink().run()
              setLink(null)
            }}
          >
            <input
              autoFocus
              aria-label="Link URL"
              placeholder="https://"
              className="w-44 px-2"
              value={link}
              onChange={(e) => setLink(e.target.value)}
            />
            <button type="submit">{link.trim() ? "Apply" : "Remove"}</button>
          </form>
        ) : (
          <>
            <select
              aria-label="Text style"
              value={active.heading}
              onChange={(e) => {
                const level = Number(e.target.value) as 0 | 1 | 2 | 3
                const chain = editor.chain().focus()
                if (level) chain.setHeading({ level }).run()
                else chain.setParagraph().run()
              }}
            >
              <option value={0}>Text</option>
              <option value={1}>H1</option>
              <option value={2}>H2</option>
              <option value={3}>H3</option>
            </select>
            {marks.map(([mark, Icon, label], i) => (
              <button
                type="button"
                key={mark}
                aria-label={label}
                aria-pressed={active.marks[i]}
                onClick={() => editor.chain().focus().toggleMark(mark).run()}
              >
                <Icon />
              </button>
            ))}
            <button
              type="button"
              aria-label="Link"
              aria-pressed={active.link}
              onClick={() => setLink(editor.getAttributes("link").href ?? "")}
            >
              <Link />
            </button>
            {onAsk && (
              <button
                type="button"
                onClick={() => {
                  const { from, to } = editor.state.selection
                  const text = editor.state.doc.textBetween(from, to, "\n")
                  editor.commands.setTextSelection(to)
                  onAsk(text)
                }}
              >
                <Sparkles className="text-ai-accent" />
                Ask Noema
              </button>
            )}
          </>
        )}
      </div>
    </BubbleMenu>
  )
}
