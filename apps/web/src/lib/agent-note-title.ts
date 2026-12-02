const AGENT_URL = import.meta.env.VITE_AGENT_URL ?? "http://localhost:3001"
const CLIENT_ABORT_MS = 4_000

export async function fetchNoteTitle(args: {
  body: string
  noteId?: string
  token: string
}): Promise<string | null> {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), CLIENT_ABORT_MS)
  try {
    const response = await fetch(`${AGENT_URL}/note-title`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${args.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        body: args.body,
        ...(args.noteId ? { noteId: args.noteId } : {}),
      }),
      signal: controller.signal,
    })
    if (!response.ok) {
      return null
    }
    const json = (await response.json()) as { title?: unknown }
    return typeof json.title === "string" && json.title.trim()
      ? json.title.trim()
      : null
  } catch {
    return null
  } finally {
    window.clearTimeout(timeout)
  }
}