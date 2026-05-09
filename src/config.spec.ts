import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.ts";

describe("loadConfig", () => {
  it("returns the gateway api key and default research model", () => {
    const config = loadConfig({ AI_GATEWAY_API_KEY: "sk-test" });
    expect(config).toEqual({
      gatewayApiKey: "sk-test",
      researchModel: "anthropic/claude-sonnet-4.6",
    });
  });

  it("RESEARCH_MODEL overrides the default", () => {
    const config = loadConfig({
      AI_GATEWAY_API_KEY: "sk-test",
      RESEARCH_MODEL: "anthropic/claude-opus-4.7",
    });
    expect(config.researchModel).toBe("anthropic/claude-opus-4.7");
  });

  it("throws a clear error when AI_GATEWAY_API_KEY is missing", () => {
    expect(() => loadConfig({})).toThrowError(/AI_GATEWAY_API_KEY/);
  });

  it("throws when AI_GATEWAY_API_KEY is empty", () => {
    expect(() => loadConfig({ AI_GATEWAY_API_KEY: "" })).toThrowError(
      /AI_GATEWAY_API_KEY/,
    );
  });
});
