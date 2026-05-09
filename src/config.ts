export type Config = {
  gatewayApiKey: string;
  researchModel: string;
  compressionModel: string;
};

const DEFAULT_RESEARCH_MODEL = "anthropic/claude-sonnet-4.6";
const DEFAULT_COMPRESSION_MODEL = "anthropic/claude-haiku-4.5";

export function loadConfig(env: Record<string, string | undefined>): Config {
  const gatewayApiKey = env.AI_GATEWAY_API_KEY;
  if (!gatewayApiKey) {
    throw new Error(
      "AI_GATEWAY_API_KEY is required (set it in your environment before running)",
    );
  }
  return {
    gatewayApiKey,
    researchModel: env.RESEARCH_MODEL || DEFAULT_RESEARCH_MODEL,
    compressionModel: env.COMPRESSION_MODEL || DEFAULT_COMPRESSION_MODEL,
  };
}
