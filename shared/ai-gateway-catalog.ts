export type AiRoutingMode = "hybrid" | "gateway_only" | "openai_only";

export type GatewayModelProvider = "ANTIGRAVITY" | "OPENAI" | "OTHER";

export type GatewayModelItem = {
  id: string;
  name: string;
  provider: GatewayModelProvider;
  category: "text" | "ocr" | "multimodal";
  description?: string;
  liveFromGateway?: boolean;
};

export type AiGatewaySettings = {
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
  routingMode: AiRoutingMode;
  freeModel: string;
  freeFallbackModel?: string;
  freeOcrModel: string;
  plusModel: string;
  plusFallbackModel?: string;
  plusOcrModel: string;
  openaiApiKey?: string;
  openaiModel?: string;
  openaiFreeModel?: string;
  openaiFreeOcrModel?: string;
  openaiPlusModel?: string;
  openaiPlusOcrModel?: string;
};

// ==========================================
// TOÀN BỘ MODEL CỦA GATEWAY (CLIProxy / Antigravity + OpenAI Hub)
// Danh sách lựa chọn; khả năng và tình trạng thực tế có thể đồng bộ trực tiếp từ /v1/models của Gateway.
// ==========================================
export const ALL_GATEWAY_MODELS: GatewayModelItem[] = [
  // --- NHÓM ANTIGRAVITY (Gemini Hydrogen, Argon, Flash, Claude, GPT-OSS) ---
  { id: "gemini-hydrogen-high", name: "Gemini Hydrogen (High)", provider: "ANTIGRAVITY", category: "multimodal" },
  { id: "gemini-hydrogen-xhigh", name: "Gemini Hydrogen (XHigh)", provider: "ANTIGRAVITY", category: "multimodal" },
  { id: "gemini-hydrogen-medium", name: "Gemini Hydrogen (Medium)", provider: "ANTIGRAVITY", category: "multimodal" },
  { id: "gemini-hydrogen-low", name: "Gemini Hydrogen (Low · Nhanh)", provider: "ANTIGRAVITY", category: "multimodal" },
  { id: "gemini-4-argon-high", name: "Gemini 4 Argon (High)", provider: "ANTIGRAVITY", category: "multimodal" },
  { id: "gemini-3.8-flash-high", name: "Gemini 3.8 Flash High", provider: "ANTIGRAVITY", category: "multimodal" },
  { id: "gemini-3-flash", name: "Gemini 3 Flash", provider: "ANTIGRAVITY", category: "multimodal" },
  { id: "gemini-3.1-flash-image", name: "Gemini 3.1 Flash Image", provider: "ANTIGRAVITY", category: "ocr" },
  { id: "gemini-3.1-flash-lite", name: "Gemini 3.1 Flash Lite (Siêu tốc)", provider: "ANTIGRAVITY", category: "multimodal" },
  { id: "gemini-3.5-flash-lite", name: "Gemini 3.5 Flash Lite", provider: "ANTIGRAVITY", category: "multimodal" },
  { id: "claude-opus-5-5-high", name: "Claude Opus 5.5 (High)", provider: "ANTIGRAVITY", category: "text" },
  { id: "claude-sonnet-5-5-high", name: "Claude Sonnet 5.5 (High)", provider: "ANTIGRAVITY", category: "text" },
  { id: "claude-opus-4-6-thinking", name: "Claude Opus 4.6 (Thinking)", provider: "ANTIGRAVITY", category: "text" },
  { id: "claude-sonnet-4-6", name: "Claude Sonnet 4.6 (Thinking)", provider: "ANTIGRAVITY", category: "text" },
  { id: "gpt-oss-120b-medium", name: "GPT-OSS 120B (Medium)", provider: "ANTIGRAVITY", category: "text" },

  // --- NHÓM OPENAI HUB (GPT-6.x, Claude-6.x, GPT-5.6, GPT-Image series) ---
  { id: "gpt-6.3-astra", name: "GPT 6.3 Astra", provider: "OPENAI", category: "text" },
  { id: "gpt-6.2-astra", name: "GPT 6.2 Astra", provider: "OPENAI", category: "text" },
  { id: "gpt-6.2-sol", name: "GPT 6.2 Sol", provider: "OPENAI", category: "text" },
  { id: "gpt-6.1-terra", name: "GPT 6.1 Terra", provider: "OPENAI", category: "text" },
  { id: "gpt-6.1-sol", name: "GPT 6.1 Sol", provider: "OPENAI", category: "text" },
  { id: "gpt-6-astra", name: "GPT 6.0 Astra", provider: "OPENAI", category: "text" },
  { id: "gpt-6-sol", name: "GPT 6.0 Sol", provider: "OPENAI", category: "text" },
  { id: "gpt-6-luna", name: "GPT 6.0 Luna", provider: "OPENAI", category: "text" },
  { id: "gpt-6-chat-thinking", name: "GPT 6 Chat Thinking", provider: "OPENAI", category: "text" },
  { id: "gpt-5.6-terra", name: "GPT 5.6 Terra", provider: "OPENAI", category: "multimodal" },
  { id: "gpt-5.6-sol", name: "GPT 5.6 Sol", provider: "OPENAI", category: "text" },
  { id: "gpt-5.6-luna", name: "GPT 5.6 Luna", provider: "OPENAI", category: "multimodal" },
  { id: "gpt-5.4-mini", name: "GPT 5.4 Mini", provider: "OPENAI", category: "text" },
  { id: "claude-astra-6-3", name: "Claude Astra 6.3", provider: "OPENAI", category: "text" },
  { id: "claude-astra-6-2", name: "Claude Astra 6.2", provider: "OPENAI", category: "text" },
  { id: "claude-sol-6-2", name: "Claude Sol 6.2", provider: "OPENAI", category: "text" },
  { id: "claude-sol-6-1", name: "Claude Sol 6.1", provider: "OPENAI", category: "text" },
  { id: "claude-terra-6-1", name: "Claude Terra 6.1", provider: "OPENAI", category: "text" },
  { id: "claude-astra-6", name: "Claude Astra 6", provider: "OPENAI", category: "text" },
  { id: "claude-sol-6", name: "Claude Sol 6", provider: "OPENAI", category: "text" },
  { id: "claude-luna-6", name: "Claude Luna 6", provider: "OPENAI", category: "text" },
  { id: "claude-terra-5-6", name: "Claude Terra 5.6", provider: "OPENAI", category: "text" },
  { id: "claude-sol-5-6", name: "Claude Sol 5.6", provider: "OPENAI", category: "text" },
  { id: "claude-luna-5-6", name: "Claude Luna 5.6", provider: "OPENAI", category: "text" },
  { id: "codex-auto-review", name: "Codex Auto Review", provider: "OPENAI", category: "text" },
  { id: "claude-auto-review", name: "Claude Auto Review", provider: "OPENAI", category: "text" },
  { id: "gpt-image-2.6-sunburst", name: "GPT Image 2.6 Sunburst", provider: "OPENAI", category: "ocr" },
  { id: "gpt-image-2.6-flare", name: "GPT Image 2.6 Flare", provider: "OPENAI", category: "ocr" },
  { id: "gpt-image-2.6", name: "GPT Image 2.6", provider: "OPENAI", category: "ocr" },
  { id: "gpt-image-2.5-sunburst", name: "GPT Image 2.5 Sunburst", provider: "OPENAI", category: "ocr" },
  { id: "gpt-image-2.5-flare", name: "GPT Image 2.5 Flare", provider: "OPENAI", category: "ocr" },
  { id: "gpt-image-2.5", name: "GPT Image 2.5", provider: "OPENAI", category: "ocr" },
  { id: "gpt-image-2", name: "GPT Image 2", provider: "OPENAI", category: "ocr" },
  { id: "gpt-image-1.5", name: "GPT Image 1.5", provider: "OPENAI", category: "ocr" },
];

function formatLiveModelLabel(id: string): string {
  return id
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => {
      if (/^(gpt|oss|ocr)$/i.test(part)) return part.toUpperCase();
      if (/^xhigh$/i.test(part)) return "XHigh";
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(" ");
}

function inferLiveModelProvider(id: string, ownedBy?: string): GatewayModelProvider {
  const raw = `${id} ${ownedBy || ""}`.toLowerCase();
  if (/hydrogen|helium|neon|carbon|argon|gemini|antigravity|google|gpt-oss/.test(raw)) {
    return "ANTIGRAVITY";
  }
  if (/openai|gpt-|codex|o1|o3|o4/.test(raw)) {
    return "OPENAI";
  }
  if (/claude|anthropic/.test(raw)) {
    return ownedBy?.toLowerCase() === "openai" ? "OPENAI" : "ANTIGRAVITY";
  }
  return "OTHER";
}

function inferLiveModelCategory(id: string): GatewayModelItem["category"] {
  if (/image|vision|ocr/i.test(id)) return "ocr";
  if (/gemini|hydrogen|helium|neon|carbon|flash|terra|luna/i.test(id)) return "multimodal";
  return "text";
}

/**
 * Hợp nhất danh sách model đọc trực tiếp từ endpoint `/v1/models` của CLI Gateway
 * với danh mục tĩnh sẵn có để Admin luôn chọn được ngay model mới (kể cả dòng Hydrogen).
 */
export function mergeLiveGatewayModels(
  liveModels: Array<{ id: string; ownedBy?: string }>,
  baseCatalog: GatewayModelItem[] = ALL_GATEWAY_MODELS,
): GatewayModelItem[] {
  const byId = new Map<string, GatewayModelItem>();

  for (const item of baseCatalog) {
    byId.set(item.id, { ...item });
  }

  for (const raw of liveModels) {
    const id = raw.id.trim();
    if (!id) continue;
    const existing = byId.get(id);
    if (existing) {
      byId.set(id, { ...existing, liveFromGateway: true });
    } else {
      byId.set(id, {
        id,
        name: formatLiveModelLabel(id),
        provider: inferLiveModelProvider(id, raw.ownedBy),
        category: inferLiveModelCategory(id),
        liveFromGateway: true,
      });
    }
  }

  // Ưu tiên đưa model Hydrogen & model đang online trên Gateway lên dễ thấy
  return Array.from(byId.values()).sort((a, b) => {
    const aHydro = /hydrogen/i.test(a.id) ? 0 : 1;
    const bHydro = /hydrogen/i.test(b.id) ? 0 : 1;
    if (aHydro !== bHydro) return aHydro - bHydro;
    const aLive = a.liveFromGateway ? 0 : 1;
    const bLive = b.liveFromGateway ? 0 : 1;
    if (aLive !== bLive) return aLive - bLive;
    return 0;
  });
}

// Tương thích ngược:
export const GATEWAY_TEXT_MODELS = ALL_GATEWAY_MODELS;
export const GATEWAY_OCR_MODELS = ALL_GATEWAY_MODELS;

export const OPENAI_TEXT_MODELS: GatewayModelItem[] = [
  { id: "gpt-5.4-mini", name: "GPT 5.4 Mini (Khuyên dùng gói Miễn phí)", provider: "OPENAI", category: "text" },
  { id: "gpt-4.1-mini", name: "GPT 4.1 Mini (Ổn định, tiết kiệm)", provider: "OPENAI", category: "text" },
  { id: "gpt-4o-mini", name: "GPT 4o Mini (Phổ biến)", provider: "OPENAI", category: "text" },
  { id: "gpt-5.6-terra", name: "GPT 5.6 Terra (Chuẩn EduPlan VIP)", provider: "OPENAI", category: "text" },
  { id: "gpt-5.6-sol", name: "GPT 5.6 Sol", provider: "OPENAI", category: "text" },
  { id: "gpt-5.6-luna", name: "GPT 5.6 Luna", provider: "OPENAI", category: "text" },
  { id: "gpt-6.1-terra", name: "GPT 6.1 Terra", provider: "OPENAI", category: "text" },
  { id: "gpt-6.1-sol", name: "GPT 6.1 Sol", provider: "OPENAI", category: "text" },
  { id: "gpt-6-astra", name: "GPT 6.0 Astra", provider: "OPENAI", category: "text" },
  { id: "gpt-6-sol", name: "GPT 6.0 Sol", provider: "OPENAI", category: "text" },
  { id: "gpt-6-luna", name: "GPT 6.0 Luna", provider: "OPENAI", category: "text" },
  { id: "codex-auto-review", name: "Codex Auto Review", provider: "OPENAI", category: "text" },
  { id: "gpt-4.1", name: "GPT 4.1 (Chi tiết cao)", provider: "OPENAI", category: "text" },
  { id: "gpt-4o", name: "GPT 4o (Đa năng mạnh mẽ)", provider: "OPENAI", category: "text" },
];

export const OPENAI_OCR_MODELS: GatewayModelItem[] = [
  { id: "gpt-5.4-mini", name: "GPT 5.4 Mini (Multimodal)", provider: "OPENAI", category: "ocr" },
  { id: "gpt-image-1.5", name: "GPT Image 1.5 (Chuyên quét ảnh SGK)", provider: "OPENAI", category: "ocr" },
  { id: "gpt-5.6-terra", name: "GPT 5.6 Terra (Multimodal cao cấp)", provider: "OPENAI", category: "ocr" },
  { id: "gpt-4.1-mini", name: "GPT 4.1 Mini (Vision)", provider: "OPENAI", category: "ocr" },
  { id: "gpt-4o-mini", name: "GPT 4o Mini (Vision)", provider: "OPENAI", category: "ocr" },
  { id: "gpt-4o", name: "GPT 4o (Vision độ nét cao)", provider: "OPENAI", category: "ocr" },
];

export const DEFAULT_AI_GATEWAY_SETTINGS: AiGatewaySettings = {
  enabled: false,
  baseUrl: "",
  apiKey: "",
  routingMode: "hybrid",
  freeModel: "gemini-3.5-flash-lite",
  freeFallbackModel: "gpt-5.6-luna",
  freeOcrModel: "gemini-3.8-flash-high",
  plusModel: "gpt-5.6-terra",
  plusFallbackModel: "gpt-5.6-luna",
  plusOcrModel: "gemini-3.8-flash-high",
  openaiApiKey: "",
  openaiModel: "gpt-5.4-mini",
  openaiFreeModel: "gpt-5.4-mini",
  openaiFreeOcrModel: "gpt-5.4-mini",
  openaiPlusModel: "gpt-5.6-terra",
  openaiPlusOcrModel: "gpt-image-1.5",
};

export function normalizeAiGatewaySettings(raw: unknown): AiGatewaySettings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_AI_GATEWAY_SETTINGS };
  const data = raw as Record<string, unknown>;
  const routingMode: AiRoutingMode =
    data.routingMode === "gateway_only" || data.routingMode === "openai_only" ? data.routingMode : "hybrid";

  return {
    enabled: Boolean(data.enabled),
    baseUrl: typeof data.baseUrl === "string" ? data.baseUrl.trim() : "",
    apiKey: typeof data.apiKey === "string" ? data.apiKey.trim() : "",
    routingMode,
    freeModel: typeof data.freeModel === "string" && data.freeModel.trim() ? data.freeModel.trim() : DEFAULT_AI_GATEWAY_SETTINGS.freeModel,
    freeFallbackModel: typeof data.freeFallbackModel === "string" ? data.freeFallbackModel.trim() : "",
    freeOcrModel: typeof data.freeOcrModel === "string" && data.freeOcrModel.trim() ? data.freeOcrModel.trim() : DEFAULT_AI_GATEWAY_SETTINGS.freeOcrModel,
    plusModel: typeof data.plusModel === "string" && data.plusModel.trim() ? data.plusModel.trim() : DEFAULT_AI_GATEWAY_SETTINGS.plusModel,
    plusFallbackModel: typeof data.plusFallbackModel === "string" ? data.plusFallbackModel.trim() : "",
    plusOcrModel: typeof data.plusOcrModel === "string" && data.plusOcrModel.trim() ? data.plusOcrModel.trim() : DEFAULT_AI_GATEWAY_SETTINGS.plusOcrModel,
    openaiApiKey: typeof data.openaiApiKey === "string" ? data.openaiApiKey.trim() : "",
    openaiModel: typeof data.openaiModel === "string" && data.openaiModel.trim() ? data.openaiModel.trim() : DEFAULT_AI_GATEWAY_SETTINGS.openaiModel,
    openaiFreeModel: typeof data.openaiFreeModel === "string" && data.openaiFreeModel.trim() ? data.openaiFreeModel.trim() : DEFAULT_AI_GATEWAY_SETTINGS.openaiFreeModel,
    openaiFreeOcrModel: typeof data.openaiFreeOcrModel === "string" && data.openaiFreeOcrModel.trim() ? data.openaiFreeOcrModel.trim() : DEFAULT_AI_GATEWAY_SETTINGS.openaiFreeOcrModel,
    openaiPlusModel: typeof data.openaiPlusModel === "string" && data.openaiPlusModel.trim() ? data.openaiPlusModel.trim() : DEFAULT_AI_GATEWAY_SETTINGS.openaiPlusModel,
    openaiPlusOcrModel: typeof data.openaiPlusOcrModel === "string" && data.openaiPlusOcrModel.trim() ? data.openaiPlusOcrModel.trim() : DEFAULT_AI_GATEWAY_SETTINGS.openaiPlusOcrModel,
  };
}
