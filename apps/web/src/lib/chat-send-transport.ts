import { DefaultChatTransport } from "ai"

const AGENT_URL = import.meta.env.VITE_AGENT_URL ?? "http://localhost:3001"

export function createAgentChatTransport(args: {
  getToken: () => Promise<string | null>
  ensureChatId: (id: string) => Promise<string>
  getModelId?: () => string
}) {
  const { getToken, ensureChatId, getModelId } = args
  return new DefaultChatTransport({
    api: `${AGENT_URL}/chat`,
    prepareSendMessagesRequest: async ({ messages, id }) => {
      const token = await getToken()
      if (!token) {
        throw new Error("Not signed in")
      }
      const chatId = await ensureChatId(id)
      const modelId = getModelId?.()
      return {
        body: {
          chatId,
          message: messages[messages.length - 1],
          ...(modelId ? { modelId } : {}),
        },
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    },
  })
}