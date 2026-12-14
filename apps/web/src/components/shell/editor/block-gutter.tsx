import type { Editor } from "@tiptap/react"
import { offset } from "@floating-ui/dom"
import { DragHandle } from "@tiptap/extension-drag-handle-react"
import { GripVertical, Plus } from "lucide-react"
import { useRef } from "react"

import {
  DropdownMenu,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"

import {
  blockShowsGutter,
  deleteBlock,
  duplicateBlock,
  insertSlashForBlock,
  turnBlockInto,
  type BlockTurnTarget,
} from "@/components/shell/editor/block-gutter-commands"
import { slashCommandItems } from "@/components/shell/editor/slash-command-items"
import {
  ShellDropdownMenuContent,
  ShellDropdownMenuItem,
  shellMenuContentClassName,
  shellMenuItemClassName,
} from "@/components/shell/shell-dropdown-menu"

const gutterPosition = {
  placement: "left-start" as const,
  strategy: "absolute" as const,
  middleware: [offset(5)],
}

const turnTargetByTitle: Record<string, BlockTurnTarget> = {
  Text: "paragraph",
  "Heading 1": "heading1",
  "Heading 2": "heading2",
  "Heading 3": "heading3",
  "Bullet list": "bulletList",
  "Numbered list": "orderedList",
  Quote: "blockquote",
  "Code block": "codeBlock",
  Divider: "horizontalRule",
}

function gutterElement(editor: Editor): HTMLElement | null {
  const handle =
    editor.view.dom.parentElement?.querySelector(".note-block-gutter")
  return handle instanceof HTMLElement ? handle : null
}

function setGutterSuppressed(editor: Editor, suppressed: boolean) {
  const handle = gutterElement(editor)
  if (!handle) return
  handle.classList.toggle("is-suppressed", suppressed)
  handle.draggable = !suppressed
}

type BlockGutterProps = {
  editor: Editor
}

export function BlockGutter({ editor }: BlockGutterProps) {
  const posRef = useRef<number | null>(null)

  return (
    <DragHandle
      editor={editor}
      className="note-block-gutter"
      computePositionConfig={gutterPosition}
      nested={false}
      onNodeChange={({ node, pos }) => {
        const show = blockShowsGutter(node)
        posRef.current = show ? pos : null
        setGutterSuppressed(editor, !show)
      }}
      onElementDragEnd={() => {
        editor.commands.setMeta("lockDragHandle", false)
      }}
    >
      <button
        type="button"
        className="note-block-gutter-button"
        aria-label="Add a block below"
        onPointerDown={(event) => {
          const gutter = event.currentTarget.closest(".note-block-gutter")
          if (gutter instanceof HTMLElement) gutter.draggable = false
          event.preventDefault()
        }}
        onPointerUp={(event) => {
          const gutter = event.currentTarget.closest(".note-block-gutter")
          if (gutter instanceof HTMLElement) gutter.draggable = true
        }}
        onClick={() => {
          const pos = posRef.current
          if (pos === null) return
          insertSlashForBlock(editor, pos)
        }}
      >
        <Plus aria-hidden />
      </button>
      <BlockMenu editor={editor} position={() => posRef.current} />
    </DragHandle>
  )
}

export function CurrentBlockMenu({ editor }: BlockGutterProps) {
  return (
    <div className="note-current-block">
      <BlockMenu
        editor={editor}
        compact
        position={() => {
          const { $from } = editor.state.selection
          return $from.depth ? $from.before(1) : null
        }}
      />
    </div>
  )
}

function BlockMenu({
  editor,
  position,
  compact = false,
}: {
  editor: Editor
  position: () => number | null
  compact?: boolean
}) {
  return (
    <DropdownMenu
      onOpenChange={(open) => {
        editor.commands.setMeta("lockDragHandle", open)
      }}
    >
      <DropdownMenuTrigger
        className="note-block-gutter-button note-block-gutter-grip"
        aria-label={compact ? "Current block actions" : "Block actions"}
      >
        <GripVertical aria-hidden />
      </DropdownMenuTrigger>
      <ShellDropdownMenuContent align="start" side="bottom">
        {compact && (
          <ShellDropdownMenuItem
            onClick={() => {
              const pos = position()
              if (pos !== null) insertSlashForBlock(editor, pos)
            }}
          >
            Add a block below
          </ShellDropdownMenuItem>
        )}
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className={shellMenuItemClassName}>
            Turn into
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent
            className={shellMenuContentClassName}
            side="right"
          >
            {slashCommandItems.map((item) => {
              const target = turnTargetByTitle[item.title]
              const Icon = item.icon
              return (
                <ShellDropdownMenuItem
                  key={item.title}
                  onClick={() => {
                    const pos = position()
                    if (pos === null) return
                    turnBlockInto(editor, pos, target)
                  }}
                >
                  <Icon aria-hidden />
                  {item.title}
                </ShellDropdownMenuItem>
              )
            })}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <ShellDropdownMenuItem
          onClick={() => {
            const pos = position()
            if (pos === null) return
            duplicateBlock(editor, pos)
          }}
        >
          Duplicate
        </ShellDropdownMenuItem>
        <ShellDropdownMenuItem
          variant="destructive"
          onClick={() => {
            const pos = position()
            if (pos === null) return
            deleteBlock(editor, pos)
          }}
        >
          Delete
        </ShellDropdownMenuItem>
      </ShellDropdownMenuContent>
    </DropdownMenu>
  )
}
