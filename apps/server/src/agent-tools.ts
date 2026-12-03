import { jsonSchema, tool, type Tool } from "ai"
import { agentTools } from "@ui-sdk/core/agent"

export function createUiSdkAgentTools(): Record<string, Tool> {
  const tools: Record<string, Tool> = {}
  for (const def of agentTools) {
    tools[def.name] = tool({
      description: def.description,
      inputSchema: jsonSchema(def.inputSchema as never),
    })
  }
  return tools
}
