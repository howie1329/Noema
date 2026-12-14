import { MarkdownManager } from "@tiptap/markdown"
import { memo, type ReactNode } from "react"
import { HighlightedCodeBlock } from "./highlighted-code-block"

const markdown = new MarkdownManager({ extensions: [] }).instance
type Token = ReturnType<typeof markdown.lexer>[number]

// Marked also declares an open-ended extension token. We use its built-in lexer.
type Builtin<T extends Token> = T extends Token
  ? string extends T["type"]
    ? never
    : T
  : never

// Render only known elements. Raw HTML and unknown extensions stay inert text.
function render(tokens: Token[]): ReactNode {
  return tokens.map((value, i) => {
    const token = value as Builtin<Token>
    switch (token.type) {
      case "space":
      case "def":
        return null
      case "heading": {
        const Heading =
          token.depth === 1 ? "h2" : token.depth === 2 ? "h3" : "h4"
        return <Heading key={i}>{render(token.tokens)}</Heading>
      }
      case "paragraph":
        return <p key={i}>{render(token.tokens)}</p>
      case "strong":
        return <strong key={i}>{render(token.tokens)}</strong>
      case "em":
        return <em key={i}>{render(token.tokens)}</em>
      case "del":
        return <del key={i}>{render(token.tokens)}</del>
      case "br":
        return <br key={i} />
      case "hr":
        return <hr key={i} />
      case "codespan":
        return <code key={i}>{token.text}</code>
      case "code":
        return (
          <HighlightedCodeBlock
            key={i}
            language={token.lang || "text"}
            code={token.text}
          />
        )
      case "blockquote":
        return <blockquote key={i}>{render(token.tokens)}</blockquote>
      case "link":
        return /^(https?:\/\/|mailto:)/i.test(token.href) ? (
          <a
            key={i}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            {render(token.tokens)}
          </a>
        ) : (
          render(token.tokens)
        )
      case "list": {
        const List = token.ordered ? "ol" : "ul"
        return (
          <List key={i} start={token.start || undefined}>
            {token.items.map((item, index) => (
              <li key={index}>{render(item.tokens)}</li>
            ))}
          </List>
        )
      }
      case "checkbox":
        return token.checked ? "☑ " : "☐ "
      case "table":
        return (
          <div className="overflow-x-auto" key={i}>
            <table>
              <thead>
                <tr>
                  {token.header.map((cell, index) => (
                    <th key={index}>{render(cell.tokens)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {token.rows.map((row, index) => (
                  <tr key={index}>
                    {row.map((cell, k) => (
                      <td key={k}>{render(cell.tokens)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      case "escape":
        return token.text
      case "text":
        return token.tokens ? render(token.tokens) : token.text
      default:
        return token.raw
    }
  })
}

export const ChatMarkdown = memo(function MarkdownBody({
  text,
}: {
  text: string
}) {
  return (
    <div className="chat-markdown font-sans text-base leading-[26px]">
      {render(markdown.lexer(text))}
    </div>
  )
})
