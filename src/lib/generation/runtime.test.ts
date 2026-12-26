import { describe, expect, it, vi } from "vitest";
import {
  GenerationTimeoutError,
  currentGenerationContext,
  recordGenerationCall,
  withGenerationDeadline,
} from "./runtime";

describe("generation runtime", () => {
  it("keeps request telemetry inside the active generation context", async () => {
    const result = await withGenerationDeadline("request-1", async () => {
      recordGenerationCall({
        scope: "detail",
        provider: "openai",
        model: "test-model",
        fallbackUsed: false,
        outcome: "success",
        elapsedMs: 10,
        inputTokens: 5,
        outputTokens: 7,
        totalTokens: 12,
      });
      return currentGenerationContext()?.calls.length;
    }, undefined, 1000);

    expect(result).toBe(1);
    expect(currentGenerationContext()).toBeUndefined();
  });

  it("aborts work when the configured deadline is reached", async () => {
    vi.useFakeTimers();
    try {
      const pending = withGenerationDeadline("request-timeout", async () => new Promise<never>(() => undefined), undefined, 25);
      const assertion = expect(pending).rejects.toBeInstanceOf(GenerationTimeoutError);
      await vi.advanceTimersByTimeAsync(25);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });

  it("enforces one-AI-call guard under singleAttempt policy", async () => {
    const { beginGenerationAiCall } = await import("./runtime");
    await withGenerationDeadline(
      "single-call-test",
      async () => {
        expect(() => beginGenerationAiCall()).not.toThrow();
        expect(() => beginGenerationAiCall()).toThrow(/chỉ được gọi AI một lần/);
      },
      (context) => {
        context.aiPolicy = { singleAttempt: true, useFallback: false };
      },
      10_000,
    );
  });

  it("scales generation soft timeout by requested periods", async () => {
    const { generationSoftTimeoutForPeriods } = await import("./runtime");
    const prevVercel = process.env.VERCEL;
    const prevSoft = process.env.GENERATION_SOFT_TIMEOUT_MS;
    delete process.env.VERCEL;
    delete process.env.GENERATION_SOFT_TIMEOUT_MS;
    try {
      expect(generationSoftTimeoutForPeriods(1)).toBe(270_000);
      expect(generationSoftTimeoutForPeriods(2)).toBe(270_000);
      expect(generationSoftTimeoutForPeriods(3)).toBe(340_000);
      expect(generationSoftTimeoutForPeriods(4)).toBe(420_000);
      process.env.VERCEL = "1";
      expect(generationSoftTimeoutForPeriods(4)).toBe(285_000);
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
      if (prevSoft === undefined) delete process.env.GENERATION_SOFT_TIMEOUT_MS;
      else process.env.GENERATION_SOFT_TIMEOUT_MS = prevSoft;
    }
  });
});

