const AGENT_URL = import.meta.env.VITE_AGENT_URL ?? "http://localhost:3001"
const CLIENT_ABORT_MS = 60_000

export async function postNoteAsk(args: {
  proposalId: string
  token: string
}): Promise<boolean> {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), CLIENT_ABORT_MS)
  try {
    const response = await fetch(`${AGENT_URL}/note-ask`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${args.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ proposalId: args.proposalId }),
      signal: controller.signal,
    })
    return response.ok
  } catch {
    return false
  } finally {
    window.clearTimeout(timeout)
  }
}
