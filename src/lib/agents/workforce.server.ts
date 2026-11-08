// AI Workforce adapter. The copilot talks to an AgentProvider, never to a model directly,
// so an external AI Workforce service can replace the built-in provider without UI changes.
// No external AI Workforce service is configured: the only provider in use is the built-in one.
export type AgentTask = "assistant" | "coach" | "summarize" | "draft" | "prioritize" | "suggest_vehicles" | "schedule";
export type AgentRequest = { task: AgentTask; system: string; input: string };
export interface AgentProvider { readonly id: string; complete(req: AgentRequest): Promise<string> }

const gatewayProvider: AgentProvider = {
  id: "dealeriq-builtin",
  async complete({ system, input }) {
    const { generateChatCompletion } = await import("@lovable.dev/ai-gateway");
    const res = await generateChatCompletion({
      model: "openai/gpt-6.1-terra",
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content: input }],
    });
    const t = res.choices?.[0]?.message?.content;
    return typeof t === "string" ? t : "{}";
  },
};

/** Status shown to staff. An external workforce is "connected" only when its URL and key are set AND an adapter is written for its API. */
export function workforceStatus() {
  return { provider: gatewayProvider.id, external: "not_configured" as const };
}

export function getAgentProvider(): AgentProvider {
  return gatewayProvider;
}
