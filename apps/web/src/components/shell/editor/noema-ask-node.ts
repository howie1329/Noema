import {
  mergeAttributes,
  Node,
  type JSONContent,
  type MarkdownRendererHelpers,
} from "@tiptap/core"

export const NOEMA_ASK_NODE = "noemaAsk"

export const NoteDocument = Node.create({
  name: "doc",
  topNode: true,
  content: "block+",

  renderMarkdown(node: JSONContent, helpers: MarkdownRendererHelpers) {
    const content = (node.content ?? []).filter(
      (child) => child.type !== NOEMA_ASK_NODE,
    )
    if (content.length === 0) return ""
    return helpers.renderChildren(content, "\n\n")
  },
})

export const NoemaAskNode = Node.create({
  name: NOEMA_ASK_NODE,
  group: "block",
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      proposalId: {
        default: null,
      },
      lineText: {
        default: "",
      },
    }
  },

  parseHTML() {
    return [{ tag: "div[data-noema-ask]" }]
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-noema-ask": "" })]
  },

  renderMarkdown() {
    return ""
  },
})
