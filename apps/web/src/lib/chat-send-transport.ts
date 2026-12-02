import { DefaultChatTransport } from "ai"

const AGENT_URL = import.meta.env.VITE_AGENT_URL ?? "http://localhost:3001"

export function createAgentChatTransport(args: {
  getToken: () => Promise<string | null>
  ensureChatId: (id: string) => Promise<string>
}) {
  const { getToken, ensureChatId } = args
  return new DefaultChatTransport({
    api: `${AGENT_URL}/chat`,
    prepareSendMessagesRequest: async ({ messages, id }) => {
      const token = await getToken()
      if (!token) {
        throw new Error("Not signed in")
      }
      const chatId = await ensureChatId(id)
      return {
        body: {
          chatId,
          message: messages[messages.length - 1],
        },
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    },
  })
}