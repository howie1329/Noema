export function textFromMessageParts(parts: unknown): string {
  if (!Array.isArray(parts)) return ""
  let text = ""
  for (const part of parts) {
    if (
      typeof part === "object" &&
      part !== null &&
      "type" in part &&
      part.type === "text" &&
      "text" in part &&
      typeof part.text === "string"
    ) {
      text += part.text
    }
  }
  return text
}