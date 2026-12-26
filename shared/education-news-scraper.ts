import {
  decodeVietnameseHtmlEntities,
  type ScrapedEducationNewsItem,
} from "./header-led-contract";

type RssFeedSource = {
  id: string;
  defaultSourceLabel: string;
  url: string;
  baseWeight: number;
};

export const EDUCATION_RSS_FEEDS: RssFeedSource[] = [
  {
    id: "gdtd-edu",
    defaultSourceLabel: "Báo GD&TĐ",
    url: "https://giaoducthoidai.vn/rss/giao-duc-17.rss",
    baseWeight: 5,
  },
  {
    id: "gdtd-connect",
    defaultSourceLabel: "Báo GD&TĐ",
    url: "https://giaoducthoidai.vn/rss/ket-noi-21.rss",
    baseWeight: 4,
  },
  {
    id: "vietnamnet-edu",
    defaultSourceLabel: "VietNamNet",
    url: "https://vietnamnet.vn/rss/giao-duc.rss",
    baseWeight: 4,
  },
  {
    id: "dantri-edu",
    defaultSourceLabel: "Dân Trí",
    url: "https://dantri.com.vn/rss/giao-duc.rss",
    baseWeight: 4,
  },
  {
    id: "thanhnien-edu",
    defaultSourceLabel: "Thanh Niên",
    url: "https://thanhnien.vn/rss/giao-duc.rss",
    baseWeight: 4,
  },
  {
    id: "vnexpress-edu",
    defaultSourceLabel: "VnExpress",
    url: "https://vnexpress.net/rss/giao-duc.rss",
    baseWeight: 4,
  },
  {
    id: "tuoitre-edu",
    defaultSourceLabel: "Tuổi Trẻ",
    url: "https://tuoitre.vn/rss/giao-duc.rss",
    baseWeight: 4,
  },
];

// Hard safety blocklist: immediately reject negative, scandal, accident, or crime news
const NEGATIVE_HEADLINE_PATTERN =
  /tử vong|thiệt mạng|tai nạn|đuối nước|bạo lực|bạo hành|đánh nhau|đâm|giết|khởi tố|bắt giữ|tạm giam|án tù|lừa đảo|tham ô|sai phạm|kỷ luật|đình chỉ|tố cáo|xôn xao|phẫn nộ|xin lỗi|ma quỷ|dọa trẻ|ngộ độc|nhập viện|cấp cứu|tự tử|hiếp dâm|xâm hại|nhầm đề|in sao nhầm|thi lại|kiểm tra lại|lộ đề|gian lận|chạy trường|lạm thu|bức xúc|đồi trụy|cảnh cáo|đuổi học/i;

// Must match at least one genuine education topic term
const EDUCATION_REQUIRED_PATTERN =
  /giáo dục|tiểu học|giáo viên|học sinh|nhà trường|trường học|dạy học|bài dạy|sách giáo khoa|\bsgk\b|gdpt\s*2018|bộ gd|bộ giáo dục|sở gd|năng lực số|chuyển đổi số|học liệu|bình dân học vụ số|phổ thông|lớp\s*[1-5]\b|sư phạm|năm học|chương trình mới/i;

// Boost primary school, curriculum 2018, textbooks, digital competency, and AI in teaching
const PRIMARY_PRIORITY_PATTERNS: Array<[RegExp, number]> = [
  [/tiểu học|lớp\s*[1-5]\b/i, 5],
  [/gdpt\s*2018|công văn\s*2345|thông tư\s*02|thông tư\s*27/i, 5],
  [/sách giáo khoa|\bsgk\b|học liệu số|kế hoạch bài dạy|giáo án/i, 4],
  [/năng lực số|chuyển đổi số|trí tuệ nhân tạo|\bai\b|bình dân học vụ số/i, 4],
  [/bộ giáo dục và đào tạo|bộ gd&đt|bộ gd-đt|đổi mới phương pháp/i, 3],
  [/giáo viên|dạy học tích cực|thi giáo viên dạy giỏi/i, 2],
];

// Slight penalty for purely university/medical/study-abroad news unrelated to general school teachers
const HIGHER_ED_ONLY_PATTERN =
  /bác sĩ y khoa|y học cổ truyền|du học|nghiên cứu sinh|luận án tiến sĩ|tuyển sinh đại học/i;

const SOURCE_ALIAS_MAP: Array<[RegExp, string]> = [
  [/giáo dục\s*(?:&|và)\s*thời đại|giaoducthoidai/i, "Báo GD&TĐ"],
  [/giáo dục việt nam|giaoduc\.net/i, "GDVN"],
  [/vnexpress/i, "VnExpress"],
  [/tuổi trẻ|tuoitre/i, "Tuổi Trẻ"],
  [/thanh niên|thanhnien/i, "Thanh Niên"],
  [/vietnamnet/i, "VietNamNet"],
  [/dân trí|dantri/i, "Dân Trí"],
  [/chính phủ|baochinhphu/i, "Báo Chính phủ"],
  [/nhân dân|nhandan/i, "Báo Nhân Dân"],
  [/lao động|laodong/i, "Lao Động"],
  [/sài gòn giải phóng|sggp/i, "SGGP"],
  [/vtv/i, "VTV"],
  [/vov/i, "VOV"],
  [/ttxvn|baotintuc/i, "TTXVN"],
];

export function decodeXmlEntities(input: string): string {
  const withoutCdata = input
    .replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, "$1")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1");

  // Decode twice to handle double-escaped entities like &amp;acirc; -> &acirc; -> â, then strip HTML tags
  const pass1 = decodeVietnameseHtmlEntities(withoutCdata);
  const withoutTags = pass1.replace(/<[^>]+>/g, " ");
  return decodeVietnameseHtmlEntities(withoutTags)
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeSourceName(rawSource: string, fallback: string): string {
  const clean = rawSource.replace(/\s+/g, " ").trim();
  if (!clean) return fallback;
  for (const [pattern, normalized] of SOURCE_ALIAS_MAP) {
    if (pattern.test(clean)) return normalized;
  }
  // Strip raw domain extensions like "Thuonghieucongluan.com.vn"
  if (/\.[a-z]{2,4}(?:\.[a-z]{2})?$/i.test(clean) && !clean.includes(" ")) {
    return fallback;
  }
  return clean.replace(/^Báo\s+điện\s+tử\s+/i, "Báo ").slice(0, 32);
}

function splitGoogleNewsSuffix(
  rawTitle: string,
  explicitSource: string,
  defaultSource: string,
): { title: string; source: string } {
  let title = rawTitle.trim();
  let extractedSource = explicitSource.trim();

  // Google News appends " - Publisher Name" at the end of <title>
  const dashIdx = title.lastIndexOf(" - ");
  if (dashIdx > 24 && title.length - dashIdx <= 46) {
    const candidateSource = title.slice(dashIdx + 3).trim();
    const candidateTitle = title.slice(0, dashIdx).trim();
    if (candidateTitle.length >= 24 && candidateSource.length >= 2) {
      title = candidateTitle;
      if (!extractedSource) {
        extractedSource = candidateSource;
      }
    }
  }

  return {
    title,
    source: normalizeSourceName(extractedSource, defaultSource),
  };
}

function extractTagRaw(itemXml: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const match = itemXml.match(regex);
  return match ? match[1] : "";
}

function extractTagValue(itemXml: string, tagName: string): string {
  const raw = extractTagRaw(itemXml, tagName);
  return raw ? decodeXmlEntities(raw) : "";
}

function cleanImageUrl(rawUrl: string): string {
  const decoded = rawUrl
    .replace(/&amp;/gi, "&")
    .replace(/&#38;/g, "&")
    .trim();
  if (!/^https?:\/\//i.test(decoded)) return "";
  if (/1x1|pixel|tracker|spacer/i.test(decoded)) return "";
  return decoded.slice(0, 800);
}

function extractImageAndSummary(itemXml: string): { imageUrl: string; summary: string } {
  const rawDesc = extractTagRaw(itemXml, "description")
    .replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, "$1")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1");

  const encMatch = itemXml.match(/<enclosure\b[^>]*\burl=["']([^"']+)["']/i);
  const mediaMatch = itemXml.match(/<media:(?:content|thumbnail)\b[^>]*\burl=["']([^"']+)["']/i);
  const descImgMatch = rawDesc.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i);

  const imageUrl = cleanImageUrl(
    (encMatch && encMatch[1]) ||
      (mediaMatch && mediaMatch[1]) ||
      (descImgMatch && descImgMatch[1]) ||
      "",
  );

  // Strip related-articles lists appended inside <description> by some Vietnamese RSS feeds
  const strippedHtml = rawDesc
    .replace(/<div\b[\s\S]*$/i, " ")
    .replace(/<ul\b[\s\S]*$/i, " ");

  let summary = decodeXmlEntities(strippedHtml)
    .replace(/^(?:GD&TĐ|GD&amp;TĐ|\(Dân trí\)|\(VNN\)|VietNamNet|VOV\.VN|TTO)\s*[-–—:]\s*/i, "")
    .trim();

  if (summary.length > 165) {
    summary = `${summary.slice(0, 162).replace(/[,;:\s]+$/, "")}…`;
  }

  return {
    imageUrl,
    summary: summary.length >= 20 ? summary : "",
  };
}

function stableNewsId(title: string): string {
  const slug = title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 44);

  let hash = 2166136261;
  for (let i = 0; i < title.length; i++) {
    hash ^= title.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${slug || "edu"}-${(hash >>> 0).toString(36)}`;
}

function fingerprintForDedup(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1)
    .slice(0, 9)
    .join(" ");
}

export function scoreEducationHeadline(title: string, baseWeight = 3): number {
  if (!title || title.length < 24 || title.length > 220) return -100;
  if (NEGATIVE_HEADLINE_PATTERN.test(title)) return -100;
  if (!EDUCATION_REQUIRED_PATTERN.test(title)) return -50;

  let score = baseWeight;
  for (const [pattern, pts] of PRIMARY_PRIORITY_PATTERNS) {
    if (pattern.test(title)) {
      score += pts;
    }
  }
  if (HIGHER_ED_ONLY_PATTERN.test(title) && !/tiểu học|phổ thông|sư phạm/i.test(title)) {
    score -= 4;
  }
  return score;
}

export type ParsedRssCandidate = ScrapedEducationNewsItem & {
  score: number;
  publishedMs: number;
};

function parseVietnameseRssDateMs(itemXml: string, nowMs: number): number {
  const rawDate =
    extractTagValue(itemXml, "pubDate") ||
    extractTagValue(itemXml, "dc:date") ||
    extractTagValue(itemXml, "published") ||
    extractTagValue(itemXml, "updated");

  if (rawDate) {
    const directMs = Date.parse(rawDate);
    if (Number.isFinite(directMs)) {
      return Math.min(directMs, nowMs + 5 * 60_000);
    }

    // Handle DD/MM/YYYY HH:mm(:ss) common on Vietnamese portals (GMT+7)
    const vnMatch = rawDate.match(
      /(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/,
    );
    if (vnMatch) {
      const dd = vnMatch[1].padStart(2, "0");
      const mm = vnMatch[2].padStart(2, "0");
      const yyyy = vnMatch[3];
      const hh = (vnMatch[4] || "00").padStart(2, "0");
      const mi = (vnMatch[5] || "00").padStart(2, "0");
      const ss = (vnMatch[6] || "00").padStart(2, "0");
      const vnMs = Date.parse(`${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}+07:00`);
      if (Number.isFinite(vnMs)) {
        return Math.min(vnMs, nowMs + 5 * 60_000);
      }
    }
  }

  // Undated items sit behind genuinely timestamped breaking news from the past 24 hours
  return nowMs - 24 * 3600_000;
}

export function parseAndFilterRssXml(
  xml: string,
  defaultSourceLabel: string,
  baseWeight = 3,
  nowMs = Date.now(),
): ParsedRssCandidate[] {
  const candidates: ParsedRssCandidate[] = [];
  const itemMatches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);

  for (const match of itemMatches) {
    const block = match[1];
    const rawTitle = extractTagValue(block, "title");
    if (!rawTitle) continue;

    const explicitSource = extractTagValue(block, "source");
    const { title, source } = splitGoogleNewsSuffix(rawTitle, explicitSource, defaultSourceLabel);

    const score = scoreEducationHeadline(title, baseWeight);
    if (score <= 0) continue;

    const rawLink = extractTagValue(block, "link");
    // Never accept intermediate Google News redirect links (which trigger Google's /sorry/ block page)
    const isDirectHttpLink =
      /^https?:\/\//i.test(rawLink) && !/\/\/news\.google\.com\//i.test(rawLink);
    const publishedMs = parseVietnameseRssDateMs(block, nowMs);

    // Ignore stale items older than 14 days so feed stays strictly fresh
    if (nowMs - publishedMs > 14 * 86_400_000) {
      continue;
    }

    const { imageUrl, summary } = extractImageAndSummary(block);
    const totalScore = score + (imageUrl ? 1.5 : 0) + (summary ? 0.5 : 0);

    candidates.push({
      id: stableNewsId(title),
      title,
      source,
      link: isDirectHttpLink ? rawLink : "",
      publishedAt: new Date(publishedMs).toISOString(),
      ...(imageUrl ? { imageUrl } : {}),
      ...(summary ? { summary } : {}),
      score: totalScore,
      publishedMs,
    });
  }

  return candidates;
}

export async function scrapeLatestVietnameseEducationNews(
  maxItems = 14,
  fetchImpl: typeof fetch = fetch,
): Promise<ScrapedEducationNewsItem[]> {
  const nowMs = Date.now();

  const settled = await Promise.allSettled(
    EDUCATION_RSS_FEEDS.map(async (feed) => {
      const res = await fetchImpl(feed.url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; EduPlanAI-EduNewsBot/1.0)",
          Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
          "Cache-Control": "no-cache, max-age=0",
          Pragma: "no-cache",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) {
        throw new Error(`${feed.id} HTTP ${res.status}`);
      }
      const xml = await res.text();
      return parseAndFilterRssXml(xml, feed.defaultSourceLabel, feed.baseWeight, nowMs);
    }),
  );

  const allCandidates: ParsedRssCandidate[] = [];
  for (const outcome of settled) {
    if (outcome.status === "fulfilled") {
      allCandidates.push(...outcome.value);
    }
  }

  // Sort strictly by NEWEST published article first (to the exact minute) so breaking news appears immediately!
  allCandidates.sort((a, b) => {
    const timeDiff = b.publishedMs - a.publishedMs;
    if (Math.abs(timeDiff) > 60_000) {
      return timeDiff;
    }
    if (b.score !== a.score) return b.score - a.score;
    return timeDiff;
  });

  const seenFingerprints = new Set<string>();
  const picked: ScrapedEducationNewsItem[] = [];

  for (const cand of allCandidates) {
    const fp = fingerprintForDedup(cand.title);
    if (!fp || seenFingerprints.has(fp)) continue;
    seenFingerprints.add(fp);
    picked.push({
      id: cand.id,
      title: cand.title,
      source: cand.source,
      link: cand.link,
      publishedAt: cand.publishedAt,
      ...(cand.imageUrl ? { imageUrl: cand.imageUrl } : {}),
      ...(cand.summary ? { summary: cand.summary } : {}),
    });
    if (picked.length >= maxItems) break;
  }

  return picked;
}
