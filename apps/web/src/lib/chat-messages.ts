import type { Doc } from "@convex/_generated/dataModel"
import type { UIMessage } from "ai"

export function docsToUiMessages(
  docs: Doc<"messages">[],
): UIMessage[] {
  return docs.map((doc) => ({
    id: doc.uiId,
    role: doc.role,
    parts: doc.parts as UIMessage["parts"],
    ...(doc.metadata !== undefined ? { metadata: doc.metadata } : {}),
  }))
}

export function textFromParts(parts: UIMessage["parts"]): string {
  return parts
    .filter(
      (part): part is { type: "text"; text: string } => part.type === "text",
    )
    .map((part) => part.text)
    .join("")
}
