import "server-only";
import { normalizeAiUsage } from "@/lib/generation-telemetry";
import {
  OPENAI_TRANSIENT_RETRIES,
  aiResponseCompletionError,
  normalizeOpenAiError,
  normalizeOpenAiFetchError,
  waitForAiRetry,
} from "@/lib/generation/ai-json-client";
import {
  GENERATION_SAVE_RESERVE_MS,
  GenerationTimeoutError,
  abortSignalForRequest,
  beginGenerationAiCall,
  currentGenerationContext,
  recordGenerationCall,
  remainingGenerationMs,
} from "@/lib/generation/runtime";
import { buildOpenAiOcrRequest } from "@/lib/openai-ocr-request";
import { getCachedAiGatewaySettings } from "@/lib/model-strategy";
import { extractOpenAiResponsesText } from "@/lib/openai-json-request";
import { hashUploadedAsset } from "@/lib/vietnamese-source-inventory";
import {
  inferCatalogOcrSourceKind,
  readCachedCatalogOcrText,
  readCachedOcrText,
  saveCachedOcrText,
} from "@/lib/vietnamese-source-inventory-store";
import { markApiKeyRateLimited, parseApiKeyPool, pickPoolApiKey } from "@shared/ai-key-pool";
import type { LessonInput, UploadedAsset } from "@/types/lesson";
import {
  generationOcrAssetSequence,
  sortGenerationOcrAssets,
} from "@/lib/generation/ocr-asset-order";

export { sortGenerationOcrAssets } from "@/lib/generation/ocr-asset-order";

function positiveEnvNumber(value: string | undefined, fallback: number, minimum: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= minimum ? Math.floor(parsed) : fallback;
}

export const OPENAI_OCR_BATCH_SIZE = Number(process.env.OPENAI_OCR_BATCH_SIZE || 3);
export const OPENAI_OCR_MODEL = (process.env.OPENAI_OCR_MODEL || "gpt-5.6-luna").trim();
export const OPENAI_OCR_FALLBACK_MODEL = (process.env.OPENAI_OCR_FALLBACK_MODEL || "gpt-4o-mini").trim();
export const OPENAI_OCR_REASONING_EFFORT = ["none", "minimal", "low", "medium", "high"]
  .includes(String(process.env.OPENAI_OCR_REASONING_EFFORT))
  ? String(process.env.OPENAI_OCR_REASONING_EFFORT)
  : "none";
export const OPENAI_OCR_MAX_OUTPUT_TOKENS = positiveEnvNumber(
  process.env.OPENAI_OCR_MAX_OUTPUT_TOKENS,
  12_000,
  1_000,
);
export const OPENAI_OCR_REQUEST_TIMEOUT_MS = positiveEnvNumber(
  process.env.OPENAI_OCR_REQUEST_TIMEOUT_MS,
  60_000,
  10_000,
);

export type OpenAiOcrResult = {
  text: string;
  sourceHashes: string[];
  cacheHitCount: number;
  cacheMissCount: number;
};

export type OpenAiOcrAssetResult = {
  text: string;
  sourceHash: string;
  cacheHit: boolean;
  model: string;
};

function parseDataUrl(dataUrl: string) {
  const match = dataUrl.match(/^data:(.+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

function chunkAssets(assets: UploadedAsset[], size: number) {
  const chunks: UploadedAsset[][] = [];
  for (let index = 0; index < assets.length; index += size) {
    chunks.push(assets.slice(index, index + size));
  }
  return chunks;
}

function imageLabel(asset: UploadedAsset, index: number) {
  return asset.name || `ảnh ${index + 1}`;
}

async function readOcrChatResponse(
  response: Response,
  onChunkReceived?: () => void,
): Promise<{
  status?: string;
  error?: unknown;
  choices?: Array<{ message?: { content?: string; refusal?: unknown }; finish_reason?: string }>;
  usage?: Record<string, unknown>;
}> {
  const contentType = response.headers?.get?.("content-type")?.toLowerCase() || "";
  if (!contentType.includes("text/event-stream") || !response.body) {
    onChunkReceived?.();
    return (await response.json()) as {
      status?: string;
      error?: unknown;
      choices?: Array<{ message?: { content?: string; refusal?: unknown }; finish_reason?: string }>;
      usage?: Record<string, unknown>;
    };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let content = "";
  let finishReason: string | undefined;
  let usage: Record<string, unknown> | undefined;
  let streamError: unknown;
  let sawDone = false;

  const processLine = (rawLine: string) => {
    const trimmed = rawLine.trim();
    if (!trimmed.startsWith("data:")) return;
    const payload = trimmed.slice(5).trim();
    if (!payload) return;
    if (payload === "[DONE]") {
      sawDone = true;
      return;
    }
    try {
      const chunk = JSON.parse(payload) as {
        error?: unknown;
        usage?: Record<string, unknown>;
        choices?: Array<{
          delta?: { content?: string };
          message?: { content?: string };
          finish_reason?: string | null;
        }>;
      };
      if (chunk.error) streamError = chunk.error;
      if (chunk.usage && typeof chunk.usage === "object") usage = chunk.usage;
      const choice = chunk.choices?.[0];
      if (choice?.delta?.content) content += choice.delta.content;
      else if (choice?.message?.content && !content) content += choice.message.content;
      if (choice?.finish_reason) finishReason = choice.finish_reason;
    } catch {
      streamError = { message: "Invalid SSE JSON payload" };
    }
  };

  while (!sawDone) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.byteLength > 0) onChunkReceived?.();
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    for (const line of lines) {
      processLine(line);
      if (sawDone) break;
    }
  }
  if (sawDone) {
    await reader.cancel().catch(() => undefined);
  } else if (buffer.trim()) {
    processLine(buffer);
  }

  return {
    ...(streamError ? { error: streamError } : {}),
    choices: [{
      message: { content },
      finish_reason: finishReason || undefined,
    }],
    ...(usage ? { usage } : {}),
  };
}

async function ocrImagesWithOpenAi(
  assets: UploadedAsset[],
  openAiKey: string,
  batchLabel: string,
  plan: "free" | "plus" = "free",
  options?: { requestTimeoutMs?: number; signal?: AbortSignal },
) {
  const imageDataUrls = assets.flatMap((asset) => asset.dataUrl && parseDataUrl(asset.dataUrl) ? [asset.dataUrl] : []);
  if (!imageDataUrls.length) return { text: "", model: OPENAI_OCR_MODEL, fallbackUsed: false };

  const requestTimeoutOverrideMs = options?.requestTimeoutMs;
  const externalSignal = options?.signal;
  const gateway = getCachedAiGatewaySettings();
  const useGateway = gateway.enabled && Boolean(gateway.baseUrl) && gateway.routingMode !== "openai_only";
  const isGatewayOnly = gateway.routingMode === "gateway_only";
  const gatewayKeyPool = gateway.apiKey || process.env.NINEROUTER_API_KEY || "";
  const directOpenAiKeyPool = gateway.openaiApiKey || openAiKey || "";

  type OcrCandidate = {
    model: string;
    provider: "openai" | "gateway";
    endpoint: string;
    apiKeyPool: string;
    poolId: string;
    reasoningEffort: string;
    isGateway: boolean;
  };

  const candidates: OcrCandidate[] = [];

  if (useGateway && parseApiKeyPool(gatewayKeyPool).length > 0) {
    const gatewayBaseUrl = gateway.baseUrl.replace(/\/+$/, "");
    const gatewayOcrModel = (plan === "plus" ? (gateway.plusOcrModel || gateway.freeOcrModel) : gateway.freeOcrModel) || "gemini-3.8-flash-high";
    candidates.push({
      model: gatewayOcrModel,
      provider: "gateway",
      endpoint: `${gatewayBaseUrl}/chat/completions`,
      apiKeyPool: gatewayKeyPool,
      poolId: "gateway",
      reasoningEffort: "none",
      isGateway: true,
    });
  }

  if (!isGatewayOnly && parseApiKeyPool(directOpenAiKeyPool).length > 0) {
    const rawDirectModel = plan === "plus"
      ? (gateway.openaiPlusOcrModel || gateway.openaiFreeOcrModel || OPENAI_OCR_MODEL)
      : (gateway.openaiFreeOcrModel || OPENAI_OCR_MODEL);
    const isNonVisionImageGenModel = /^(?:gpt-image|dall-e|imagen)/i.test(rawDirectModel.trim());
    const directModel = isNonVisionImageGenModel
      ? (!/^(?:gpt-image|dall-e|imagen)/i.test(String(gateway.openaiFreeOcrModel || "").trim()) && gateway.openaiFreeOcrModel
        ? gateway.openaiFreeOcrModel
        : OPENAI_OCR_FALLBACK_MODEL || "gpt-4o-mini")
      : rawDirectModel;
    candidates.push({
      model: directModel,
      provider: "openai",
      endpoint: "https://api.openai.com/v1/chat/completions",
      apiKeyPool: directOpenAiKeyPool,
      poolId: "openai",
      reasoningEffort: OPENAI_OCR_REASONING_EFFORT,
      isGateway: false,
    });
    if (OPENAI_OCR_FALLBACK_MODEL && OPENAI_OCR_FALLBACK_MODEL !== directModel) {
      candidates.push({
        model: OPENAI_OCR_FALLBACK_MODEL,
        provider: "openai",
        endpoint: "https://api.openai.com/v1/chat/completions",
        apiKeyPool: directOpenAiKeyPool,
        poolId: "openai",
        reasoningEffort: "none",
        isGateway: false,
      });
    }
  }

  if (!candidates.length) {
    throw new Error("Thiếu API key cho AI Gateway hoặc OpenAI để thực hiện OCR.");
  }

  const policy = currentGenerationContext()?.aiPolicy;
  const selectedCandidates = policy?.singleAttempt
    ? [policy.useFallback && candidates.length > 1 ? candidates[1] : candidates[0]]
    : candidates;
  let primaryMessage = "Dịch vụ OCR không phản hồi.";
  let lastMessage = primaryMessage;

  for (const [candidateIndex, candidate] of selectedCandidates.entries()) {
    externalSignal?.throwIfAborted();
    const fallbackUsed = policy?.singleAttempt ? Boolean(policy.useFallback && candidates.length > 1) : candidateIndex > 0;
    const model = candidate.model;
    const { useResponsesApi, body } = buildOpenAiOcrRequest({
      model: candidate.model,
      provider: candidate.provider,
      imageDataUrls,
      reasoningEffort: candidate.reasoningEffort,
      maxOutputTokens: OPENAI_OCR_MAX_OUTPUT_TOKENS,
    });
    const poolSize = parseApiKeyPool(candidate.apiKeyPool).length;
    const baseRetries = policy?.singleAttempt || candidates.length > 1 ? 0 : OPENAI_TRANSIENT_RETRIES;
    const maxRetries = policy?.singleAttempt
      ? 0
      : Math.max(baseRetries, Math.min(3, Math.max(0, poolSize - 1)));
    const triedKeys = new Set<string>();

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      externalSignal?.throwIfAborted();
      const activeApiKey = pickPoolApiKey(candidate.poolId, candidate.apiKeyPool, triedKeys)
        || pickPoolApiKey(candidate.poolId, candidate.apiKeyPool);
      if (!activeApiKey) break;
      const remainingForOcr = remainingGenerationMs() - GENERATION_SAVE_RESERVE_MS;
      if (remainingForOcr < (fallbackUsed ? 10_000 : 5_000)) throw new GenerationTimeoutError();
      const baseTimeoutMs = requestTimeoutOverrideMs ?? policy?.requestTimeoutMs ?? OPENAI_OCR_REQUEST_TIMEOUT_MS;
      const requestTimeoutMs = Math.max(1_000, Math.min(baseTimeoutMs, remainingForOcr));
      const controller = new AbortController();
      let requestTimedOut = false;
      const hardTimer = setTimeout(() => {
        requestTimedOut = true;
        controller.abort();
      }, requestTimeoutMs);
      let idleTimer: ReturnType<typeof setTimeout> | undefined;
      const idleCapMs = candidate.isGateway ? Math.min(22_000, requestTimeoutMs) : requestTimeoutMs;
      const resetIdleTimer = () => {
        if (!candidate.isGateway) return;
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = setTimeout(() => {
          requestTimedOut = true;
          controller.abort();
        }, idleCapMs);
      };
      resetIdleTimer();
      const startedAt = Date.now();
      const reqSignal = externalSignal
        ? AbortSignal.any([abortSignalForRequest(controller), externalSignal])
        : abortSignalForRequest(controller);

      try {
        beginGenerationAiCall();
        const response = await fetch(
          candidate.isGateway
            ? candidate.endpoint
            : (useResponsesApi ? "https://api.openai.com/v1/responses" : candidate.endpoint),
          {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${activeApiKey}` },
            body: JSON.stringify(body),
            signal: reqSignal,
          },
        );

        if (response.ok) {
          resetIdleTimer();
          const data = useResponsesApi
            ? await response.json()
            : await readOcrChatResponse(response, resetIdleTimer);
          const completionError = aiResponseCompletionError(
            data,
            useResponsesApi,
            OPENAI_OCR_MAX_OUTPUT_TOKENS,
          );
          if (completionError) {
            recordGenerationCall({
              scope: "ocr",
              provider: candidate.provider,
              model,
              fallbackUsed,
              outcome: "invalid_output",
              elapsedMs: Date.now() - startedAt,
              ...normalizeAiUsage(data),
            });
            lastMessage = completionError;
            break;
          }
          const text = useResponsesApi
            ? extractOpenAiResponsesText(data).trim()
            : (data.choices?.[0]?.message?.content || "").trim();
          if (text.length >= 20) {
            recordGenerationCall({
              scope: "ocr",
              provider: candidate.provider,
              model,
              fallbackUsed,
              outcome: "success",
              elapsedMs: Date.now() - startedAt,
              ...normalizeAiUsage(data),
            });
            console.info("[EduPlan AI] OCR model completed", {
              model,
              fallbackUsed,
              batchLabel,
              textLength: text.length,
            });
            return { text, model, fallbackUsed };
          }
          recordGenerationCall({
            scope: "ocr",
            provider: candidate.provider,
            model,
            fallbackUsed,
            outcome: "invalid_output",
            elapsedMs: Date.now() - startedAt,
            ...normalizeAiUsage(data),
          });
          lastMessage = `OpenAI OCR chưa đọc đủ nội dung ở ${batchLabel}. Hãy thử ảnh rõ hơn hoặc crop sát vùng SGK.`;
          break;
        }

        recordGenerationCall({
          scope: "ocr",
          provider: candidate.provider,
          model,
          fallbackUsed,
          outcome: "http_error",
          elapsedMs: Date.now() - startedAt,
          httpStatus: response.status,
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
        });
        lastMessage = normalizeOpenAiError(await response.text(), response.status, Boolean(policy?.singleAttempt), candidate.provider);
        if (response.status === 429) {
          markApiKeyRateLimited(candidate.poolId, activeApiKey);
          triedKeys.add(activeApiKey);
          const hasAlternateKey = Boolean(pickPoolApiKey(candidate.poolId, candidate.apiKeyPool, triedKeys));
          if (hasAlternateKey && attempt < maxRetries) {
            continue;
          }
        }
        if ((response.status === 429 || response.status >= 500) && attempt < baseRetries) {
          await waitForAiRetry(700 * (attempt + 1) + Math.floor(Math.random() * 500));
          continue;
        }
        break;
      } catch (error) {
        if (externalSignal?.aborted) {
          throw error;
        }
        const generationTimedOut = Boolean(currentGenerationContext()?.controller.signal.aborted);
        recordGenerationCall({
          scope: "ocr",
          provider: candidate.provider,
          model,
          fallbackUsed,
          outcome: requestTimedOut || generationTimedOut ? "timeout" : "network_error",
          elapsedMs: Date.now() - startedAt,
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
        });
        if (generationTimedOut) throw new GenerationTimeoutError();
        lastMessage = normalizeOpenAiFetchError(error, model, requestTimeoutMs, Boolean(policy?.singleAttempt));
        if (!requestTimedOut && attempt < maxRetries) {
          await waitForAiRetry(700 * (attempt + 1));
          continue;
        }
        break;
      } finally {
        clearTimeout(hardTimer);
        if (idleTimer) clearTimeout(idleTimer);
      }
    }

    if (candidateIndex === 0) primaryMessage = lastMessage;
    if (candidateIndex < selectedCandidates.length - 1) {
      console.warn("[EduPlan AI] OCR model fallback", {
        failedModel: model,
        fallbackModel: selectedCandidates[candidateIndex + 1]?.model,
        batchLabel,
        message: lastMessage,
      });
    }
  }

  if (!policy?.singleAttempt && selectedCandidates.length > 1) {
    throw new Error(`OCR chính: ${primaryMessage}; OCR dự phòng: ${lastMessage}`);
  }
  throw new Error(lastMessage);
}

export async function runOpenAiOcrAsset(
  asset: UploadedAsset,
  index: number,
  totalAssets: number,
  plan: "free" | "plus" = "free",
  options?: { requestTimeoutMs?: number; signal?: AbortSignal },
): Promise<OpenAiOcrAssetResult> {
  options?.signal?.throwIfAborted();
  const sourceHash = hashUploadedAsset(asset);
  if (process.env.LESSON_SOURCE_CACHE_ENABLED !== "false") {
    try {
      if (asset.taphuanBookKey && typeof asset.taphuanPage === "number" && asset.taphuanPage > 0) {
        const kind = inferCatalogOcrSourceKind(asset);
        const catalogCached = await readCachedCatalogOcrText(asset.taphuanBookKey, asset.taphuanPage, kind);
        if (catalogCached) {
          return { text: catalogCached, sourceHash, cacheHit: true, model: OPENAI_OCR_MODEL };
        }
      }
      if (sourceHash) {
        const cachedText = await readCachedOcrText(sourceHash);
        if (cachedText) {
          return { text: cachedText, sourceHash, cacheHit: true, model: OPENAI_OCR_MODEL };
        }
      }
    } catch (cacheError) {
      console.warn("[EduPlan AI] OCR cache read skipped", {
        assetName: asset.name,
        message: cacheError instanceof Error ? cacheError.message : "Unknown cache error",
      });
    }
  }

  options?.signal?.throwIfAborted();
  const gateway = getCachedAiGatewaySettings();
  const openAiKey = gateway.openaiApiKey || process.env.OPENAI_API_KEY || "";
  const result = await ocrImagesWithOpenAi(
    [asset],
    openAiKey,
    `ảnh ${index + 1}/${totalAssets}: ${imageLabel(asset, index)}`,
    plan,
    options,
  );
  options?.signal?.throwIfAborted();
  try {
    await saveCachedOcrText(asset, result.text, result.model);
  } catch (cacheError) {
    console.warn("[EduPlan AI] OCR cache write skipped", {
      assetName: asset.name,
      message: cacheError instanceof Error ? cacheError.message : "Unknown cache error",
    });
  }
  return { text: result.text, sourceHash, cacheHit: false, model: result.model };
}

export async function runOpenAiOcr(input: LessonInput, plan: "free" | "plus" = "free"): Promise<OpenAiOcrResult> {
  const assets = sortGenerationOcrAssets(
    input.uploadedAssets.filter((asset) => asset.dataUrl && parseDataUrl(asset.dataUrl)),
  );
  if (!assets.length) return { text: "", sourceHashes: [], cacheHitCount: 0, cacheMissCount: 0 };

  const sourceHashes = assets.map(hashUploadedAsset).filter(Boolean);
  const cacheEnabled = process.env.LESSON_SOURCE_CACHE_ENABLED !== "false";
  if (cacheEnabled) {
    const cachedOrGeneratedParts = new Array<string>(assets.length).fill("");
    let cacheHitCount = 0;
    const concurrency = Math.min(3, assets.length);
    let cursor = 0;
    await Promise.all(
      Array.from({ length: concurrency }, async () => {
        while (true) {
          const index = cursor++;
          if (index >= assets.length) break;
          const result = await runOpenAiOcrAsset(assets[index]!, index, assets.length, plan);
          cachedOrGeneratedParts[index] = result.text;
          if (result.cacheHit) cacheHitCount += 1;
        }
      }),
    );
    const cachedText = cachedOrGeneratedParts.filter(Boolean).join("\n\n--- HẾT ẢNH ---\n\n").trim();
    if (cachedText.length < 40) {
      throw new Error("OpenAI OCR không đọc được đủ nội dung từ ảnh. Hãy thử ảnh rõ hơn, ít nhiễu hơn hoặc crop sát vùng SGK.");
    }
    console.info("[EduPlan AI] OCR completed with cache layer", {
      model: OPENAI_OCR_MODEL,
      textLength: cachedText.length,
      cacheHitCount,
      cacheMissCount: assets.length - cacheHitCount,
    });
    return {
      text: cachedText,
      sourceHashes,
      cacheHitCount,
      cacheMissCount: assets.length - cacheHitCount,
    };
  }

  const gateway = getCachedAiGatewaySettings();
  const openAiKey = gateway.openaiApiKey || process.env.OPENAI_API_KEY || "";
  const batches = chunkAssets(assets, OPENAI_OCR_BATCH_SIZE);
  const ocrParts: string[] = [];
  console.info("[EduPlan AI] OCR OpenAI started", {
    model: OPENAI_OCR_MODEL,
    imageCount: assets.length,
    batchCount: batches.length,
    order: assets.map((asset, index) => ({
      index: index + 1,
      name: asset.name,
      order: asset.order,
      sequence: generationOcrAssetSequence(asset.name),
    })),
  });

  for (const [batchIndex, batch] of batches.entries()) {
    const batchLabel = `batch ${batchIndex + 1}/${batches.length}`;
    try {
      console.info("[EduPlan AI] OCR OpenAI batch started", {
        model: OPENAI_OCR_MODEL,
        imageCount: batch.length,
        batchLabel,
      });
      ocrParts.push((await ocrImagesWithOpenAi(batch, openAiKey, batchLabel, plan)).text);
    } catch (error) {
      if (batch.length > 1) {
        console.warn("[EduPlan AI] OCR OpenAI batch failed; retrying as single images", {
          batchLabel,
          imageCount: batch.length,
        });
        for (const [imageIndex, asset] of batch.entries()) {
          const singleLabel = `${batchLabel} / ${imageLabel(asset, imageIndex)}`;
          try {
            ocrParts.push((await ocrImagesWithOpenAi([asset], openAiKey, singleLabel, plan)).text);
          } catch (singleError) {
            const message = singleError instanceof Error
              ? singleError.message
              : "OpenAI OCR thất bại với một ảnh.";
            throw new Error(`${message} Ảnh nghi ngờ: ${imageLabel(asset, imageIndex)}.`);
          }
        }
        continue;
      }
      throw error;
    }
  }

  const text = ocrParts.filter(Boolean).join("\n\n--- HẾT BATCH ẢNH ---\n\n").trim();
  if (text.length < 40) {
    throw new Error("OpenAI OCR không đọc được đủ nội dung từ ảnh. Hãy thử ảnh rõ hơn, ít nhiễu hơn hoặc crop sát vùng SGK.");
  }
  console.info("[EduPlan AI] OCR OpenAI completed", {
    model: OPENAI_OCR_MODEL,
    textLength: text.length,
    batchCount: batches.length,
  });
  return { text, sourceHashes, cacheHitCount: 0, cacheMissCount: assets.length };
}
