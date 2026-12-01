export type ShellMode = "home" | "chats" | "library"

export type OpenTab = { id: string; itemId: string }

export const WORKSPACE_NAME = "Noema"

export const CHAT_SUGGESTIONS = [
  "Summarize",
  "Find related notes",
  "Draft next section",
] as const