export type ServerBodySync = "ignore" | "echo" | "adopt"

/**
 * Decide what to do when a note body arrives from the server.
 * Rebuilding the editor for our own save moves the caret to the end.
 */
export function serverBodySync(args: {
  live: string
  snapshot: string
  serverBody: string
  lastSeen: string | null
}): ServerBodySync {
  if (args.serverBody === args.lastSeen) return "ignore"
  if (args.live !== args.snapshot) return "ignore"
  if (args.serverBody === args.snapshot || args.serverBody === args.live) {
    return "echo"
  }
  return "adopt"
}
