export type AgentAllowDecision = "refuse" | "confirm" | "allow"

export type AgentAllowStep = {
  component: string
  label?: string
  confirm?: string
}

export function agentAllowDecision(step: AgentAllowStep): AgentAllowDecision {
  if (step.component === "token-input") return "refuse"
  if (step.label === "Message") return "refuse"
  if (step.confirm) return "confirm"
  return "allow"
}
