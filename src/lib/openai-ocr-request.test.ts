import { describe, expect, it } from "vitest";
import { buildOpenAiOcrRequest, OCR_PROMPT } from "./openai-ocr-request";

const image = "data:image/jpeg;base64,abc";

describe("OpenAI OCR request", () => {
  it("uses Luna Responses API with no reasoning and high image detail", () => {
    const request = buildOpenAiOcrRequest({
      model: "gpt-5.6-luna",
      imageDataUrls: [image],
      reasoningEffort: "none",
      maxOutputTokens: 12_000,
    });

    expect(request.useResponsesApi).toBe(true);
    expect(request.body).toMatchObject({
      model: "gpt-5.6-luna",
      reasoning: { effort: "none" },
      max_output_tokens: 12_000,
      input: [{ content: [{ type: "input_text" }, { type: "input_image", image_url: image, detail: "high" }] }],
    });
  });

  it("keeps GPT-4o-mini fallback on chat completions with high detail", () => {
    const request = buildOpenAiOcrRequest({
      model: "gpt-4o-mini",
      imageDataUrls: [image],
      reasoningEffort: "none",
      maxOutputTokens: 12_000,
    });

    expect(request.useResponsesApi).toBe(false);
    expect(request.body).toMatchObject({
      model: "gpt-4o-mini",
      max_tokens: 12_000,
      messages: [{ content: [{ type: "text" }, { type: "image_url", image_url: { url: image, detail: "high" } }] }],
    });
    expect(request.body).not.toHaveProperty("reasoning");
  });

  it("forces Chat Completions payload when routing GPT-5 models through AI Gateway", () => {
    const request = buildOpenAiOcrRequest({
      model: "gpt-5.6-luna",
      provider: "gateway",
      imageDataUrls: [image],
      reasoningEffort: "low",
      maxOutputTokens: 12_000,
    });

    expect(request.useResponsesApi).toBe(false);
    expect(request.body).toMatchObject({
      model: "gpt-5.6-luna",
      max_tokens: 12_000,
      messages: [{ content: [{ type: "text" }, { type: "image_url", image_url: { url: image, detail: "high" } }] }],
    });
    expect(request.body).not.toHaveProperty("input");
  });

  it("instructs visual-aware OCR to describe numbered figures, tables, and medium cues objectively", () => {
    expect(OCR_PROMPT).toContain("[Mô tả Hình X / Tranh ...]");
    expect(OCR_PROMPT).toContain("cột nào đã có số mẫu sẵn");
    expect(OCR_PROMPT).toContain("tin nhắn viết tay trên giấy nhớ hay tin nhắn trên màn hình điện thoại");
  });
});
