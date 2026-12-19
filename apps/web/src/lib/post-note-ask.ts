const AGENT_URL = import.meta.env.VITE_AGENT_URL ?? "http://localhost:3001"
const CLIENT_ABORT_MS = 300_000

export type PostNoteAskResult =
  | { ok: true }
  | { ok: false; error: string }

export async function postNoteAsk(args: {
  proposalId: string
  token: string
}): Promise<PostNoteAskResult> {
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
    let body: unknown = null
    try {
      body = await response.json()
    } catch {
      body = null
    }
    if (!response.ok) {
      const message =
        typeof body === "object" &&
        body !== null &&
        "error" in body &&
        typeof body.error === "string"
          ? body.error
          : `Ask failed (${response.status})`
      return { ok: false, error: message }
    }
    if (
      typeof body === "object" &&
      body !== null &&
      "ok" in body &&
      body.ok === false
    ) {
      const message =
        "error" in body && typeof body.error === "string"
          ? body.error
          : "Couldn't edit the note"
      return { ok: false, error: message }
    }
    return { ok: true }
  } catch (error) {
    const message =
      error instanceof Error && error.name === "AbortError"
        ? "Ask timed out"
        : "Couldn't reach the agent"
    return { ok: false, error: message }
  } finally {
    window.clearTimeout(timeout)
  }
}
