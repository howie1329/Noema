export type SendToken = {
  type: string
  value: string
  label: string
  data?: Record<string, unknown>
}

export type SendTokenValue = Array<string | SendToken>

export type ChatSendPayload = {
  text: string
  files?: File[]
  mentionIds: string[]
}

function fileFromToken(token: SendToken): File | undefined {
  const candidate = token.data?.file
  return candidate instanceof File ? candidate : undefined
}

export function payloadFromTokenValue(value: SendTokenValue): ChatSendPayload {
  const texts: string[] = []
  const files: File[] = []
  const mentionIds: string[] = []

  for (const part of value) {
    if (typeof part === "string") {
      texts.push(part)
      continue
    }
    texts.push(part.label)
    if (part.type === "file") {
      const file = fileFromToken(part)
      if (file) files.push(file)
      continue
    }
    if (part.type === "note" && part.value) {
      mentionIds.push(part.value)
    }
  }

  return {
    text: texts.join("").trim(),
    files: files.length > 0 ? files : undefined,
    mentionIds,
  }
}
