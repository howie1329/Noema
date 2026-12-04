import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
} from "@workspace/ui/components/code-block"

import { useHighlightedCode } from "@/hooks/use-highlighted-code"

type HighlightedCodeBlockProps = {
  code: string
  language?: string
  size?: "default" | "sm"
}

export function HighlightedCodeBlock({
  code,
  language = "text",
  size = "sm",
}: HighlightedCodeBlockProps) {
  const lines = useHighlightedCode(code, language)
  const label = language && language !== "text" ? language : null

  return (
    <CodeBlock size={size} className="max-w-full">
      {label ? (
        <CodeBlockHeader>
          <CodeBlockTitle>{label}</CodeBlockTitle>
          <CodeBlockActions>
            <CodeBlockCopyButton value={code} />
          </CodeBlockActions>
        </CodeBlockHeader>
      ) : (
        <CodeBlockActions>
          <CodeBlockCopyButton value={code} />
        </CodeBlockActions>
      )}
      <CodeBlockContent wrap={false}>{lines}</CodeBlockContent>
    </CodeBlock>
  )
}