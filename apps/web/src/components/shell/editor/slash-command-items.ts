import type { Editor, Range } from "@tiptap/core"
import type { LucideIcon } from "lucide-react"
import {
  Code2,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
} from "lucide-react"

export type SlashCommandRun = (ctx: { editor: Editor; range: Range }) => void

export type SlashCommandItem = {
  title: string
  description: string
  keywords: string[]
  icon: LucideIcon
  run: SlashCommandRun
}

function deleteSlashQuery(editor: Editor, range: Range) {
  return editor.chain().focus().deleteRange(range)
}

export const slashCommandItems: SlashCommandItem[] = [
  {
    title: "Text",
    description: "Plain paragraph",
    keywords: ["paragraph", "text", "p"],
    icon: Pilcrow,
    run: ({ editor, range }) => {
      deleteSlashQuery(editor, range).setParagraph().run()
    },
  },
  {
    title: "Heading 1",
    description: "Large section title",
    keywords: ["h1", "heading", "title", "large"],
    icon: Heading1,
    run: ({ editor, range }) => {
      deleteSlashQuery(editor, range).setHeading({ level: 1 }).run()
    },
  },
  {
    title: "Heading 2",
    description: "Medium section title",
    keywords: ["h2", "heading", "subtitle"],
    icon: Heading2,
    run: ({ editor, range }) => {
      deleteSlashQuery(editor, range).setHeading({ level: 2 }).run()
    },
  },
  {
    title: "Heading 3",
    description: "Small section title",
    keywords: ["h3", "heading"],
    icon: Heading3,
    run: ({ editor, range }) => {
      deleteSlashQuery(editor, range).setHeading({ level: 3 }).run()
    },
  },
  {
    title: "Bullet list",
    description: "Unordered list",
    keywords: ["ul", "list", "bullet", "unordered"],
    icon: List,
    run: ({ editor, range }) => {
      deleteSlashQuery(editor, range).toggleBulletList().run()
    },
  },
  {
    title: "Numbered list",
    description: "Ordered list",
    keywords: ["ol", "list", "numbered", "ordered"],
    icon: ListOrdered,
    run: ({ editor, range }) => {
      deleteSlashQuery(editor, range).toggleOrderedList().run()
    },
  },
  {
    title: "Quote",
    description: "Block quotation",
    keywords: ["blockquote", "quote", "callout"],
    icon: Quote,
    run: ({ editor, range }) => {
      deleteSlashQuery(editor, range).setBlockquote().run()
    },
  },
  {
    title: "Code block",
    description: "Monospace code snippet",
    keywords: ["code", "pre", "snippet", "fence"],
    icon: Code2,
    run: ({ editor, range }) => {
      deleteSlashQuery(editor, range).setCodeBlock().run()
    },
  },
  {
    title: "Divider",
    description: "Horizontal rule",
    keywords: ["divider", "hr", "line", "rule", "separator"],
    icon: Minus,
    run: ({ editor, range }) => {
      deleteSlashQuery(editor, range).setHorizontalRule().run()
    },
  },
]

export function filterSlashItems(
  query: string,
  items: SlashCommandItem[],
): SlashCommandItem[] {
  const q = query.trim().toLowerCase()
  if (!q) return items

  return items
    .map((item) => {
      const haystack = [
        item.title,
        item.description,
        ...item.keywords,
      ].join(" ").toLowerCase()

      const title = item.title.toLowerCase()
      let rank = 0
      if (title === q) rank = 4
      else if (title.startsWith(q)) rank = 3
      else if (haystack.includes(q)) rank = 2
      else if (q.split(/\s+/).every((part) => haystack.includes(part))) rank = 1

      return { item, rank }
    })
    .filter((entry) => entry.rank > 0)
    .sort((a, b) => b.rank - a.rank || a.item.title.localeCompare(b.item.title))
    .map((entry) => entry.item)
}