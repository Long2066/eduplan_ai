export type HeaderLedTheme = "red" | "crimson" | "blue";

export type HeaderLedSourceMode = "hybrid" | "auto_only" | "manual_only";

export type ScrapedEducationNewsItem = {
  id: string;
  title: string;
  source: string;
  link: string;
  publishedAt: string;
  imageUrl?: string;
  summary?: string;
};

export type MarqueeDisplayEntry = {
  id: string;
  text: string;
  href?: string;
  source?: string;
  isNews: boolean;
};

export type HeaderLedConfig = {
  schemaVersion: number;
  enabled: boolean;
  messages: string[];
  sourceMode: HeaderLedSourceMode;
  autoScrapeEnabled: boolean;
  scrapeIntervalHours: number;
  clickableLinks: boolean;
  lastScrapedAt: string;
  scrapedItems: ScrapedEducationNewsItem[];
  hiddenScrapedIds: string[];
  speedPxPerSec: number;
  durationSeconds: number;
  theme: HeaderLedTheme;
};

export const HEADER_LED_SCHEMA_VERSION = 4;
export const DEFAULT_SCRAPE_INTERVAL_HOURS = 0;
export const LIVE_REALTIME_SCRAPE_COOLDOWN_MS = 3 * 60_000;

export const DEFAULT_HEADER_LED_MESSAGES: string[] = [
  "Hỗ trợ soạn Kế hoạch bài dạy Tiểu học lớp 1–5 bám sát Công văn 2345/BGDĐT-GDTH và Chương trình GDPT 2018",
  "Hệ thống hóa 56 SGK & 56 SGV đủ 13 môn Tiểu học — chọn bài tự động nạp đúng trang SGK và đối chiếu SGV",
  "Tích hợp Khung Năng lực số Bậc 1 cho học sinh Tiểu học theo Thông tư 02/2025/TT-BGDĐT gắn nhiệm vụ thực hành",
  "Tích hợp phát triển tư duy đặc thù cho đủ 13 môn Tiểu học — chuyên sâu Toán học với chuỗi CPA, đa cách giải và bắt lỗi sai",
  "Thiết kế mạch 4 hoạt động Khởi động – Khám phá – Luyện tập – Vận dụng khớp chuẩn thời lượng 35 phút/tiết",
  "Tự động hậu kiểm logic sư phạm & cắt hình minh họa SGK sắc nét nhúng trực tiếp vào file Word (.docx)",
  "Trợ lý hỗ trợ giáo viên thiết kế bài dạy — giáo viên chủ động rà soát, điều chỉnh theo đối tượng học sinh",
];

export const DEFAULT_HEADER_LED_CONFIG: HeaderLedConfig = {
  schemaVersion: HEADER_LED_SCHEMA_VERSION,
  enabled: true,
  messages: [...DEFAULT_HEADER_LED_MESSAGES],
  sourceMode: "manual_only",
  autoScrapeEnabled: false,
  scrapeIntervalHours: DEFAULT_SCRAPE_INTERVAL_HOURS,
  clickableLinks: true,
  lastScrapedAt: "",
  scrapedItems: [],
  hiddenScrapedIds: [],
  speedPxPerSec: 62,
  durationSeconds: 12,
  theme: "blue",
};

export function normalizeHeaderLedMessages(value: unknown): string[] {
  if (!Array.isArray(value)) return [...DEFAULT_HEADER_LED_MESSAGES];
  const cleaned = value
    .map((item) => String(item ?? "").replace(/\s+/g, " ").trim().slice(0, 360))
    .filter((item) => item.length > 0)
    .slice(0, 24);
  return cleaned.length > 0 ? cleaned : [...DEFAULT_HEADER_LED_MESSAGES];
}

export function normalizeHeaderLedTheme(value: unknown): HeaderLedTheme {
  const raw = String(value ?? "").trim().toLowerCase();
  if (raw === "crimson" || raw === "blue" || raw === "red") {
    return raw;
  }
  return "blue";
}

export function normalizeHeaderLedSourceMode(value: unknown): HeaderLedSourceMode {
  const raw = String(value ?? "").trim().toLowerCase();
  if (raw === "auto_only" || raw === "manual_only" || raw === "hybrid") {
    return raw;
  }
  return "manual_only";
}

export function normalizeHeaderLedSpeed(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_HEADER_LED_CONFIG.speedPxPerSec;
  return Math.min(150, Math.max(25, Math.round(num)));
}

export function normalizeScrapeIntervalHours(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_SCRAPE_INTERVAL_HOURS;
  if (num <= 0) return 0;
  return Math.min(168, Math.max(1, Math.round(num)));
}

const HTML_NAMED_ENTITIES: Record<string, string> = {
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  hellip: "…",
  bull: "•",
  middot: "·",
  agrave: "à",
  aacute: "á",
  acirc: "â",
  atilde: "ã",
  auml: "ä",
  aring: "å",
  egrave: "è",
  eacute: "é",
  ecirc: "ê",
  euml: "ë",
  igrave: "ì",
  iacute: "í",
  icirc: "î",
  iuml: "ï",
  ograve: "ò",
  oacute: "ó",
  ocirc: "ô",
  otilde: "õ",
  ouml: "ö",
  ugrave: "ù",
  uacute: "ú",
  ucirc: "û",
  uuml: "ü",
  yacute: "ý",
  yuml: "ÿ",
  eth: "đ",
  ccedil: "ç",
  ntilde: "ñ",
  Agrave: "À",
  Aacute: "Á",
  Acirc: "Â",
  Atilde: "Ã",
  Auml: "Ä",
  Egrave: "È",
  Eacute: "É",
  Ecirc: "Ê",
  Igrave: "Ì",
  Iacute: "Í",
  Icirc: "Î",
  Ograve: "Ò",
  Oacute: "Ó",
  Ocirc: "Ô",
  Otilde: "Õ",
  Ouml: "Ö",
  Ugrave: "Ù",
  Uacute: "Ú",
  Ucirc: "Û",
  Uuml: "Ü",
  Yacute: "Ý",
  ETH: "Đ",
  Ccedil: "Ç",
  Ntilde: "Ñ",
};

export function decodeVietnameseHtmlEntities(input: string): string {
  if (!input || !input.includes("&")) return input;
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&([a-zA-Z]+);/g, (full, name: string) => {
      if (Object.prototype.hasOwnProperty.call(HTML_NAMED_ENTITIES, name)) {
        return HTML_NAMED_ENTITIES[name];
      }
      const lower = name.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(HTML_NAMED_ENTITIES, lower)) {
        return HTML_NAMED_ENTITIES[lower];
      }
      return full;
    });
}

export function normalizeScrapedNewsItems(value: unknown): ScrapedEducationNewsItem[] {
  if (!Array.isArray(value)) return [];
  const result: ScrapedEducationNewsItem[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const rec = raw as Record<string, unknown>;
    const id = String(rec.id ?? "").trim().slice(0, 80);
    const title = decodeVietnameseHtmlEntities(String(rec.title ?? ""))
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 280);
    const source = decodeVietnameseHtmlEntities(String(rec.source ?? ""))
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80);
    const link = String(rec.link ?? "").trim().slice(0, 600);
    const publishedAt = String(rec.publishedAt ?? "").trim().slice(0, 64);
    const rawImg = String(rec.imageUrl ?? "").trim().slice(0, 800);
    const summary = decodeVietnameseHtmlEntities(String(rec.summary ?? ""))
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 260);
    if (!id || !title) continue;
    result.push({
      id,
      title,
      source: source || "Tin Giáo dục",
      link:
        /^https?:\/\//i.test(link) && !/\/\/news\.google\.com\//i.test(link) ? link : "",
      publishedAt,
      ...(rawImg && /^https?:\/\//i.test(rawImg) ? { imageUrl: rawImg } : {}),
      ...(summary ? { summary } : {}),
    });
    if (result.length >= 20) break;
  }
  return result;
}

export function normalizeHiddenScrapedIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((v) => String(v ?? "").trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 60);
}

export function normalizeHeaderLedConfig(
  raw: Record<string, unknown> | null | undefined,
): HeaderLedConfig {
  const rawVersion = Number(raw?.schemaVersion || 0);
  if (!raw || rawVersion < 2) {
    return {
      ...DEFAULT_HEADER_LED_CONFIG,
      messages: [...DEFAULT_HEADER_LED_MESSAGES],
      scrapedItems: [],
      hiddenScrapedIds: [],
    };
  }

  const isUpgradingToV4 = rawVersion < HEADER_LED_SCHEMA_VERSION;
  const rawHours = Number(raw.scrapeIntervalHours);
  const effectiveHours =
    rawVersion === 2 && (!Number.isFinite(rawHours) || rawHours === 48)
      ? 0
      : normalizeScrapeIntervalHours(raw.scrapeIntervalHours);

  return {
    schemaVersion: HEADER_LED_SCHEMA_VERSION,
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : true,
    messages: normalizeHeaderLedMessages(raw.messages),
    sourceMode: isUpgradingToV4 ? "manual_only" : normalizeHeaderLedSourceMode(raw.sourceMode),
    autoScrapeEnabled: isUpgradingToV4
      ? false
      : typeof raw.autoScrapeEnabled === "boolean"
        ? raw.autoScrapeEnabled
        : false,
    scrapeIntervalHours: effectiveHours,
    clickableLinks: typeof raw.clickableLinks === "boolean" ? raw.clickableLinks : true,
    lastScrapedAt:
      rawVersion === 2
        ? ""
        : typeof raw.lastScrapedAt === "string"
          ? raw.lastScrapedAt.trim().slice(0, 64)
          : "",
    scrapedItems: normalizeScrapedNewsItems(raw.scrapedItems),
    hiddenScrapedIds: normalizeHiddenScrapedIds(raw.hiddenScrapedIds),
    speedPxPerSec: normalizeHeaderLedSpeed(raw.speedPxPerSec),
    durationSeconds: isUpgradingToV4
      ? 12
      : Math.min(30, Math.max(6, Math.round(Number(raw.durationSeconds || 12)))),
    theme: isUpgradingToV4 ? "blue" : normalizeHeaderLedTheme(raw.theme),
  };
}

/**
 * Checks whether a live/scheduled RSS refresh is due.
 * When `scrapeIntervalHours === 0` (Real-Time Continuous Mode), refreshes every 45s so new articles appear immediately.
 */
export function isHeaderLedScrapeDue(
  config: HeaderLedConfig,
  nowMs: number = Date.now(),
): boolean {
  if (!config.autoScrapeEnabled || config.sourceMode === "manual_only") {
    return false;
  }
  if (!config.lastScrapedAt || config.scrapedItems.length === 0) {
    return true;
  }
  // Self-heal any legacy batch whose links were stripped or lacked summaries/thumbnails
  if (
    config.scrapedItems.every((item) => !item.link) ||
    config.scrapedItems.every((item) => !item.imageUrl && !item.summary)
  ) {
    return true;
  }
  const lastMs = Date.parse(config.lastScrapedAt);
  if (!Number.isFinite(lastMs)) {
    return true;
  }
  const intervalMs =
    config.scrapeIntervalHours <= 0
      ? LIVE_REALTIME_SCRAPE_COOLDOWN_MS
      : config.scrapeIntervalHours * 3600_000;
  return nowMs - lastMs >= intervalMs;
}

/**
 * Computes the next scheduled auto-scrape ISO timestamp (returns "" when running in continuous real-time mode).
 */
export function getNextScheduledScrapeIso(config: HeaderLedConfig): string {
  if (config.scrapeIntervalHours <= 0) return "";
  if (!config.lastScrapedAt) return "";
  const lastMs = Date.parse(config.lastScrapedAt);
  if (!Number.isFinite(lastMs)) return "";
  return new Date(lastMs + config.scrapeIntervalHours * 3600_000).toISOString();
}

export const TOOL_BRAND_LABEL = "EduPlan - AI";

/**
 * Prefixes EduPlan tool/admin highlight lines with "[EduPlan - AI]" (mirroring "[Báo GD&TĐ]" on news items),
 * without duplicating the prefix when an Admin already typed it manually.
 */
export function withToolBrandPrefix(message: string): string {
  const clean = String(message ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return clean;
  if (/^\[?\s*eduplan\s*[-–—]?\s*ai\s*\]?/i.test(clean)) {
    return clean.replace(/^\[?\s*eduplan\s*[-–—]?\s*ai\s*\]?\s*[:–—-]?\s*/i, `[${TOOL_BRAND_LABEL}] `);
  }
  return `[${TOOL_BRAND_LABEL}] ${clean}`;
}

/**
 * Builds the ordered list of marquee entries according to `sourceMode` ("hybrid" | "auto_only" | "manual_only").
 */
export function buildEffectiveMarqueeEntries(config: HeaderLedConfig): MarqueeDisplayEntry[] {
  const hiddenSet = new Set(config.hiddenScrapedIds);
  const activeNews: MarqueeDisplayEntry[] = config.scrapedItems
    .filter((item) => !hiddenSet.has(item.id))
    .map((item) => ({
      id: `news-${item.id}`,
      text: item.source ? `[${item.source}] ${item.title}` : item.title,
      href: config.clickableLinks && item.link ? item.link : undefined,
      source: item.source,
      isNews: true,
    }));

  const manualEntries: MarqueeDisplayEntry[] = config.messages.map((msg, idx) => ({
    id: `manual-${idx}`,
    text: withToolBrandPrefix(msg),
    source: TOOL_BRAND_LABEL,
    isNews: false,
  }));

  if (config.sourceMode === "manual_only") {
    return manualEntries;
  }

  if (config.sourceMode === "auto_only") {
    return activeNews.length > 0 ? activeNews : manualEntries;
  }

  // "hybrid": interleave fresh scraped education news with pinned EduPlan AI highlights
  if (activeNews.length === 0) {
    return manualEntries;
  }
  if (manualEntries.length === 0) {
    return activeNews;
  }

  const combined: MarqueeDisplayEntry[] = [];
  const maxLen = Math.max(activeNews.length, manualEntries.length);
  for (let i = 0; i < maxLen; i++) {
    if (i < activeNews.length) {
      combined.push(activeNews[i]);
    }
    if (i < manualEntries.length) {
      combined.push(manualEntries[i]);
    }
  }
  return combined;
}
