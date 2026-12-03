import { createAgent } from "@ui-sdk/react/agent"

import {
  agentAllowDecision,
  type AgentAllowDecision,
} from "@/lib/ui-sdk-agent-policy"

export type { AgentAllowDecision }
export { agentAllowDecision }

export type AgentConfirmFn = (
  message: string,
  signal: AbortSignal,
) => Promise<boolean>

let confirmFn: AgentConfirmFn | null = null

export function setAgentConfirm(fn: AgentConfirmFn | null) {
  confirmFn = fn
}

export const noemaAgent = createAgent({
  allow: async (step, { signal }) => {
    const decision = agentAllowDecision(step)
    if (decision === "refuse") return false
    if (decision === "allow") return true
    if (!confirmFn) return false
    return confirmFn(step.confirm ?? "Confirm this action", signal)
  },
})

export async function runUiSdkClientTool(
  toolCall: { toolName: string; input: unknown },
  signal: AbortSignal,
): Promise<unknown> {
  switch (toolCall.toolName) {
    case "snapshot":
      return noemaAgent.snapshot()
    case "query":
      return noemaAgent.query(toolCall.input ?? {})
    case "act": {
      const input = toolCall.input as {
        steps: Array<{ ref: string; action: string; args?: unknown[] }>
      }
      return noemaAgent.act(input, { signal })
    }
    default:
      return { error: `Unknown client tool: ${toolCall.toolName}` }
  }
}
