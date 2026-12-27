import { createHash } from "node:crypto";
import sharp from "sharp";
import { getTaphuanBookByKey, taphuanCatalog } from "@/lib/taphuan-catalog";
import { findMatchingLessonEntry, getBookLessonIndex } from "@/lib/taphuan-lesson-index";
import { fetchTaphuanReaderPages, fetchTaphuanPageBuffer } from "@/lib/taphuan-reader";
import { getCachedAiGatewaySettings } from "@/lib/model-strategy";
import { pickPoolApiKey } from "@shared/ai-key-pool";
import { remainingGenerationMs } from "@/lib/generation/runtime";
import type {
  DetectedVisualBox,
  LessonActivity,
  LessonActivityVisual,
  LessonInput,
  LessonPlan,
  UploadedAsset,
} from "@/types/lesson";

export const MAX_LESSON_VISUALS_TOTAL_BYTES = 560_000;
const FIRESTORE_SAFE_LESSON_BYTES = 760_000;

const CROP_CONFIG = {
  targetMaxWidth: 1280,
  quality: 92,
  upscaleThreshold: 720,
  maxUpscale: 1.5,
  maxCacheEntries: 16,
  maxCacheBytes: 64 * 1024 * 1024,
  cacheTtlMs: 15 * 60_000,
} as const;

const BUDGET_ENCODING_PROFILES = [
  { maxWidth: 1280, quality: 92 },
  { maxWidth: 1024, quality: 88 },
  { maxWidth: 880, quality: 84 },
  { maxWidth: 720, quality: 80 },
  { maxWidth: 560, quality: 76 },
  { maxWidth: 420, quality: 72 },
] as const;

export type NormalizedBoundingBox = {
  /** 0 to 1 or 0 to 1000 */
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
};

export type CropOptions = {
  paddingPercent?: number;
  maxWidth?: number;
  quality?: number;
  format?: "png" | "jpeg";
};

export type AttachSgkCropOptions = {
  subject?: string;
  grade?: number;
  lessonType?: string;
  periodNumber?: number;
  totalPeriods?: number;
  usedVisualKeys?: Set<string>;
  paddingPercent?: number;
  maxWidth?: number;
  maxVisualBytes?: number;
  preferCropUrl?: boolean;
};

function toNormalizedBoxTuple(box: NormalizedBoundingBox | [number, number, number, number]): [number, number, number, number] {
  const raw = Array.isArray(box) ? box : [box.ymin, box.xmin, box.ymax, box.xmax];
  const isUnitScale = raw.every((n) => Number.isFinite(n) && n >= 0 && n <= 1);
  return raw.map((n) => {
    const scaled = isUnitScale ? n * 1000 : n;
    return Math.max(0, Math.min(1000, Math.round(scaled)));
  }) as [number, number, number, number];
}

export function buildTaphuanCropUrl(
  bookKey: string,
  page: number,
  box: NormalizedBoundingBox | [number, number, number, number],
  paddingPercent = 0.06,
  maxWidth = 1600,
): string {
  const safeBox = toNormalizedBoxTuple(box).join(",");
  const safePad = Math.max(0, Math.min(0.25, Number(paddingPercent.toFixed(3))));
  const safeMw = Math.max(320, Math.min(2000, Math.round(maxWidth)));
  const params = new URLSearchParams({
    bookKey,
    page: String(Math.floor(page)),
    box: safeBox,
    pad: String(safePad),
    mw: String(safeMw),
  });
  return `/api/taphuan/crop?${params.toString()}`;
}

function estimateCropDimensions(
  box: NormalizedBoundingBox | [number, number, number, number],
  maxWidth = 1600,
): { widthPx: number; heightPx: number } {
  const [ymin, xmin, ymax, xmax] = toNormalizedBoxTuple(box);
  // Standard Vietnamese textbook page aspect ratio ~ 17:24 (width:height ≈ 0.708)
  const relW = Math.max(40, xmax - xmin) * 0.708;
  const relH = Math.max(40, ymax - ymin);
  const ratio = relH / relW;
  const widthPx = Math.min(maxWidth, 1200);
  const heightPx = Math.max(160, Math.min(1600, Math.round(widthPx * ratio)));
  return { widthPx, heightPx };
}

const MAX_AUTO_HYDRATED_SGK_PAGES = 10;
const MAX_VISUAL_DETECTION_CACHE = 256;

async function mapLimited<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const concurrency = Math.max(1, Math.min(limit, items.length));
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (true) {
        const idx = cursor++;
        if (idx >= items.length) break;
        results[idx] = await worker(items[idx]!, idx);
      }
    }),
  );
  return results;
}

function normalizeBox(box: NormalizedBoundingBox): NormalizedBoundingBox {
  const maxVal = Math.max(
    Number(box.ymin) || 0,
    Number(box.xmin) || 0,
    Number(box.ymax) || 0,
    Number(box.xmax) || 0,
  );
  const scale = maxVal > 1 ? 1000 : 1;
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  let ymin = clamp01((Number(box.ymin) || 0) / scale);
  let xmin = clamp01((Number(box.xmin) || 0) / scale);
  let ymax = clamp01((Number(box.ymax) || 0) / scale);
  let xmax = clamp01((Number(box.xmax) || 0) / scale);
  if (ymin > ymax) [ymin, ymax] = [ymax, ymin];
  if (xmin > xmax) [xmin, xmax] = [xmax, xmin];
  return { ymin, xmin, ymax, xmax };
}

/**
 * Tự động khôi phục danh sách trang SGK từ thư mục sách điện tử (taphuan-lesson-index)
 * nếu client gửi lên uploadedAssets rỗng (ví dụ: người dùng tải lại trang / khôi phục bản nháp).
 */
export function resolveSgkAssetsForInput(input: LessonInput): UploadedAsset[] {
  const existing = (input.uploadedAssets || []).filter(
    (a) =>
      a.type === "image"
      && ((a.dataUrl && a.dataUrl.startsWith("data:image/")) || (a.taphuanBookKey && typeof a.taphuanPage === "number" && a.taphuanPage > 0)),
  );
  if (existing.length > 0) {
    return existing;
  }

  const matchedLesson = findMatchingLessonEntry({
    selectedLessonId: input.selectedLessonId,
    grade: input.grade,
    subject: input.subject,
    bookVolume: input.bookVolume,
    lessonTitle: input.lessonTitle,
  });

  if (!matchedLesson?.sgkPages?.length) {
    return [];
  }

  const book = getTaphuanBookByKey(matchedLesson.bookKey);
  const bookPrefix = book?.title || matchedLesson.bookKey;

  return matchedLesson.sgkPages.slice(0, MAX_AUTO_HYDRATED_SGK_PAGES).map((pageNum, idx) => ({
    id: `auto-sgk-${matchedLesson.bookKey}-p${pageNum}`,
    name: `${bookPrefix} - Trang ${pageNum}.jpg`,
    type: "image" as const,
    order: idx + 1,
    mimeType: "image/jpeg",
    taphuanBookKey: matchedLesson.bookKey,
    taphuanPage: pageNum,
  }));
}

/**
 * Tải trước ảnh SGK nén gọn (dataUrl) cho OCR & cắt ảnh khi client chưa đính kèm uploadedAssets
 * nhưng đã xác định được bài học trong danh mục SGK.
 */
export async function hydrateSgkAssetsFromCatalog(input: LessonInput): Promise<UploadedAsset[]> {
  const existing = input.uploadedAssets || [];
  const hasExistingImages = existing.some((a) => a.type === "image");
  const allImagesHaveData =
    hasExistingImages
    && existing.every((a) => a.type !== "image" || (Boolean(a.dataUrl) && a.dataUrl!.startsWith("data:image/")));
  if (allImagesHaveData) {
    return existing;
  }

  const resolved = hasExistingImages ? existing : resolveSgkAssetsForInput(input);
  if (!resolved.length) {
    return existing;
  }

  const gradeNum = parseInt(String(input.grade || "").replace(/\D/g, ""), 10) || 1;
  let pagesLoaded = 0;
  const hydrated = await mapLimited(resolved, 2, async (asset): Promise<UploadedAsset> => {
    if (asset.type !== "image" || (asset.dataUrl && asset.dataUrl.startsWith("data:image/"))) {
      return asset;
    }
    try {
      const highRes = await resolveHighResAssetBuffer(asset, gradeNum);
      if (!highRes) return asset;
      const ocrOptimized = await sharp(highRes, { limitInputPixels: 60_000_000 })
        .resize({ width: 1280, withoutEnlargement: true })
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 82 })
        .toBuffer();
      pagesLoaded += 1;
      return {
        ...asset,
        dataUrl: bufferToDataUrl(ocrOptimized, "image/jpeg"),
        mimeType: "image/jpeg",
      };
    } catch {
      return asset;
    }
  });

  if (pagesLoaded > 0) {
    console.info("[sgk-crop] Auto-hydrated SGK assets from catalog", {
      lessonId: input.selectedLessonId || input.lessonTitle,
      subject: input.subject,
      pagesLoaded,
    });
  }
  return hydrated;
}

export function parseDataUrlToBuffer(dataUrl: string): { buffer: Buffer; mimeType: string } | null {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const match = dataUrl.match(/^data:([^;]+);base64,([\s\S]+)$/);
  if (!match) return null;
  try {
    return {
      mimeType: match[1],
      buffer: Buffer.from(match[2], "base64"),
    };
  } catch {
    return null;
  }
}

export function bufferToDataUrl(buffer: Buffer, mimeType = "image/png"): string {
  return `data:${mimeType};base64,${buffer.toString("base64")}`;
}

// ─── LRU RAM CACHE FOR HIGH-RES ORIGINAL PUBLISHER PNGs (taphuan.nxbgd.vn) ───

type CachedOriginalPage = {
  buffer: Buffer;
  expiresAt: number;
};

const originalPageCache = new Map<string, CachedOriginalPage>();
const pendingOriginalPages = new Map<string, Promise<Buffer | null>>();
let originalPageCacheBytes = 0;

function storeOriginalPageInCache(key: string, buffer: Buffer) {
  if (buffer.length > CROP_CONFIG.maxCacheBytes) return;
  const prev = originalPageCache.get(key);
  if (prev) {
    originalPageCacheBytes -= prev.buffer.length;
    originalPageCache.delete(key);
  }
  while (
    originalPageCache.size >= CROP_CONFIG.maxCacheEntries ||
    originalPageCacheBytes + buffer.length > CROP_CONFIG.maxCacheBytes
  ) {
    const oldest = originalPageCache.keys().next().value;
    if (oldest === undefined) break;
    originalPageCacheBytes -= originalPageCache.get(oldest)!.buffer.length;
    originalPageCache.delete(oldest);
  }
  originalPageCache.set(key, {
    buffer,
    expiresAt: Date.now() + CROP_CONFIG.cacheTtlMs,
  });
  originalPageCacheBytes += buffer.length;
}

/**
 * Ưu tiên tải bản PNG gốc độ phân giải cao từ taphuan.nxbgd.vn (có cache LRU & chống tải trùng),
 * giúp ảnh cắt đạt độ nét siêu căng thay vì cắt lại từ ảnh đã nén ở trình duyệt.
 */
export async function resolveHighResAssetBuffer(
  asset: UploadedAsset,
  defaultGrade?: number,
): Promise<Buffer | null> {
  const bookKey = asset.taphuanBookKey;
  const page = asset.taphuanPage;

  if (bookKey && typeof page === "number" && Number.isInteger(page) && page > 0) {
    const key = `${bookKey}:${page}`;
    const cached = originalPageCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      originalPageCache.delete(key);
      originalPageCache.set(key, cached);
      return cached.buffer;
    }

    try {
      let inflight = pendingOriginalPages.get(key);
      if (!inflight) {
        inflight = (async () => {
          const book = getTaphuanBookByKey(bookKey);
          if (!book) return null;
          const pages = await fetchTaphuanReaderPages(book.readerUrl);
          if (page > pages.length) return null;
          const { buffer } = await fetchTaphuanPageBuffer(pages[page - 1]);
          const meta = await sharp(buffer, { limitInputPixels: 60_000_000 }).metadata();
          if (!meta.width || !meta.height) return null;
          storeOriginalPageInCache(key, buffer);
          return buffer;
        })().finally(() => {
          pendingOriginalPages.delete(key);
        });
        pendingOriginalPages.set(key, inflight);
      }
      const highRes = await inflight;
      if (highRes) return highRes;
    } catch {
      // Fallback safely to asset.dataUrl
    }
  }

  const resolved = await ensureAssetDataUrl(asset, defaultGrade);
  if (resolved.dataUrl) {
    const parsed = parseDataUrlToBuffer(resolved.dataUrl);
    if (parsed) return parsed.buffer;
  }
  return null;
}

/**
 * Cắt ảnh SGK theo bounding box với Smart Padding (chống chém cụt nét chữ, đề bài, dấu thanh)
 * và xuất High-DPI sắc nét (mặc định tối đa 1280px ~465 DPI cho cột GV 7cm trong Word A4,
 * Lanczos3 + unsharp mask + JPEG 4:4:4 quality 92).
 */
export async function cropImageWithPadding(
  imageInput: Buffer | string,
  box: NormalizedBoundingBox,
  options: CropOptions = {},
): Promise<{ buffer: Buffer; dataUrl: string; width: number; height: number } | null> {
  const paddingPercent = options.paddingPercent ?? 0.06;
  const targetMaxWidth = Math.max(1, Math.floor(options.maxWidth ?? CROP_CONFIG.targetMaxWidth));
  const jpegQuality = Math.min(100, Math.max(60, Math.round(options.quality ?? CROP_CONFIG.quality)));

  let inputBuffer: Buffer;
  if (typeof imageInput === "string") {
    const parsed = parseDataUrlToBuffer(imageInput);
    if (!parsed) return null;
    inputBuffer = parsed.buffer;
  } else {
    inputBuffer = imageInput;
  }

  try {
    const image = sharp(inputBuffer, { limitInputPixels: 60_000_000 });
    const metadata = await image.metadata();
    const origWidth = metadata.width || 800;
    const origHeight = metadata.height || 1000;

    // Chuẩn hóa tọa độ thống nhất theo thang 0-1000 hoặc 0-1 cho cả 4 cạnh
    const { ymin, xmin, ymax, xmax } = normalizeBox(box);

    let left = Math.round(xmin * origWidth);
    let top = Math.round(ymin * origHeight);
    let right = Math.round(xmax * origWidth);
    let bottom = Math.round(ymax * origHeight);

    const boxW = right - left;
    const boxH = bottom - top;

    const padX = Math.round(boxW * paddingPercent);
    const padY = Math.round(boxH * paddingPercent);

    left = Math.max(0, Math.min(origWidth - 1, left - padX));
    top = Math.max(0, Math.min(origHeight - 1, top - padY));
    right = Math.min(origWidth, Math.max(left + 1, right + padX));
    bottom = Math.min(origHeight, Math.max(top + 1, bottom + padY));

    const cropWidth = Math.min(origWidth - left, Math.max(1, right - left));
    const cropHeight = Math.min(origHeight - top, Math.max(1, bottom - top));

    // Giữ độ nét cao: co về targetMaxWidth nếu quá lớn, hoặc upscale nhẹ Lanczos3 tối đa 1.5x (tối đa 900px) nếu vùng nguồn hơi nhỏ
    let outWidth = cropWidth;
    if (cropWidth > targetMaxWidth) {
      outWidth = targetMaxWidth;
    } else if (cropWidth < CROP_CONFIG.upscaleThreshold && targetMaxWidth >= CROP_CONFIG.upscaleThreshold) {
      outWidth = Math.min(targetMaxWidth, Math.min(900, Math.round(cropWidth * CROP_CONFIG.maxUpscale)));
    }
    const outHeight = Math.max(1, Math.round((cropHeight * outWidth) / cropWidth));

    let pipeline = sharp(inputBuffer, { limitInputPixels: 60_000_000 }).extract({
      left,
      top,
      width: cropWidth,
      height: cropHeight,
    });

    if (outWidth !== cropWidth || outHeight !== cropHeight) {
      pipeline = pipeline.resize(outWidth, outHeight, {
        fit: "inside",
        kernel: sharp.kernel.lanczos3,
      });
    }

    // Tăng độ sắc nét biên chữ, ký hiệu toán, đường kẻ ô li
    pipeline = pipeline.sharpen({ sigma: 0.65, m1: 0.8, m2: 1.8 });

    const isPng = options.format === "png";
    const outBuffer = isPng
      ? await pipeline.png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer()
      : await pipeline
          .flatten({ background: "#ffffff" })
          .jpeg({
            quality: jpegQuality,
            chromaSubsampling: "4:4:4",
            mozjpeg: true,
          })
          .toBuffer();

    const dataUrl = bufferToDataUrl(outBuffer, isPng ? "image/png" : "image/jpeg");

    return {
      buffer: outBuffer,
      dataUrl,
      width: outWidth,
      height: outHeight,
    };
  } catch (err) {
    console.error("[sgk-crop] Lỗi khi cắt ảnh SGK:", err);
    return null;
  }
}

async function cropWithinByteBudget(
  source: Buffer | string,
  box: NormalizedBoundingBox,
  paddingPercent: number,
  maxBytes?: number,
  requestedMaxWidth?: number,
) {
  if (maxBytes === undefined) {
    return cropImageWithPadding(source, box, {
      paddingPercent,
      maxWidth: requestedMaxWidth ?? CROP_CONFIG.targetMaxWidth,
      quality: CROP_CONFIG.quality,
    });
  }
  if (maxBytes <= 0) {
    return null;
  }

  const profiles = [
    ...BUDGET_ENCODING_PROFILES,
    { maxWidth: 360, quality: 70 },
  ] as const;

  for (const profile of profiles) {
    const cappedWidth = requestedMaxWidth ? Math.min(requestedMaxWidth, profile.maxWidth) : profile.maxWidth;
    const crop = await cropImageWithPadding(source, box, {
      paddingPercent,
      maxWidth: cappedWidth,
      quality: profile.quality,
    });
    if (!crop) return null;
    const serializedBytes = Buffer.byteLength(crop.dataUrl, "utf8");
    if (serializedBytes <= maxBytes) {
      return crop;
    }
  }

  return null;
}

// ─── BẢN ĐỒ VÙNG HỌC LIỆU DỰ PHÒNG CHUẨN SƯ PHẠM CHO TẤT CẢ 13 MÔN TIỂU HỌC ───

export const STANDARD_GRADE1_REGIONS: Record<string, NormalizedBoundingBox> = {
  warmup_recognition: { ymin: 60, xmin: 60, ymax: 330, xmax: 880 },
  phonics_model: { ymin: 330, xmin: 60, ymax: 560, xmax: 880 },
  handwriting_sample: { ymin: 820, xmin: 80, ymax: 960, xmax: 920 },
  speaking_listening: { ymin: 520, xmin: 80, ymax: 940, xmax: 920 },
};

export const STANDARD_GRADE2_5_REGIONS: Record<string, NormalizedBoundingBox> = {
  reading_header_illustration: { ymin: 50, xmin: 60, ymax: 360, xmax: 940 },
  handwriting_sample: { ymin: 60, xmin: 80, ymax: 450, xmax: 920 },
  speaking_illustration: { ymin: 220, xmin: 80, ymax: 720, xmax: 920 },
};

export const STANDARD_MATH_REGIONS: Record<string, NormalizedBoundingBox> = {
  warmup_problem: { ymin: 50, xmin: 60, ymax: 360, xmax: 940 },
  concept_visual: { ymin: 340, xmin: 60, ymax: 640, xmax: 940 },
};

export const STANDARD_NATURAL_SOCIAL_REGIONS: Record<string, NormalizedBoundingBox> = {
  warmup_situation: { ymin: 50, xmin: 60, ymax: 360, xmax: 940 },
  observation_figures: { ymin: 340, xmin: 60, ymax: 700, xmax: 940 },
  experiment_practice: { ymin: 660, xmin: 60, ymax: 960, xmax: 940 },
};

export const STANDARD_HISTORY_GEO_REGIONS: Record<string, NormalizedBoundingBox> = {
  map_diagram: { ymin: 50, xmin: 60, ymax: 540, xmax: 940 },
  historical_artifacts: { ymin: 480, xmin: 60, ymax: 940, xmax: 940 },
};

export const STANDARD_ETHICS_REGIONS: Record<string, NormalizedBoundingBox> = {
  scenario_illustration: { ymin: 60, xmin: 60, ymax: 560, xmax: 940 },
};

export const STANDARD_MUSIC_REGIONS: Record<string, NormalizedBoundingBox> = {
  song_illustration: { ymin: 60, xmin: 60, ymax: 540, xmax: 940 },
  rhythm_activity: { ymin: 520, xmin: 60, ymax: 920, xmax: 940 },
};

export const STANDARD_ART_REGIONS: Record<string, NormalizedBoundingBox> = {
  artwork_observation: { ymin: 60, xmin: 50, ymax: 560, xmax: 950 },
  practice_model: { ymin: 540, xmin: 60, ymax: 930, xmax: 940 },
};

export const STANDARD_PE_REGIONS: Record<string, NormalizedBoundingBox> = {
  movement_illustration: { ymin: 80, xmin: 60, ymax: 540, xmax: 940 },
  game_formation: { ymin: 520, xmin: 60, ymax: 920, xmax: 940 },
};

export const STANDARD_ENGLISH_REGIONS: Record<string, NormalizedBoundingBox> = {
  dialogue_scene: { ymin: 60, xmin: 50, ymax: 520, xmax: 950 },
  vocabulary_pictures: { ymin: 500, xmin: 60, ymax: 920, xmax: 940 },
};

export const STANDARD_INFORMATICS_REGIONS: Record<string, NormalizedBoundingBox> = {
  interface_diagram: { ymin: 70, xmin: 60, ymax: 540, xmax: 940 },
  practice_steps: { ymin: 520, xmin: 60, ymax: 920, xmax: 940 },
};

export const STANDARD_TECHNOLOGY_REGIONS: Record<string, NormalizedBoundingBox> = {
  product_model: { ymin: 70, xmin: 60, ymax: 550, xmax: 940 },
  assembly_steps: { ymin: 530, xmin: 60, ymax: 930, xmax: 940 },
};

export const STANDARD_DEFAULT_REGIONS: Record<string, NormalizedBoundingBox> = {
  primary_illustration: { ymin: 60, xmin: 60, ymax: 540, xmax: 940 },
  secondary_visual: { ymin: 520, xmin: 60, ymax: 920, xmax: 940 },
};

export const VISION_LAYOUT_PROMPT = `Bạn là chuyên gia phân tích bố cục trang Sách Giáo Khoa (SGK) Tiểu học Việt Nam.
Nhiệm vụ: Hãy phát hiện vị trí tọa độ Bounding Box [ymin, xmin, ymax, xmax] (thang đo chuẩn hóa từ 0 đến 1000) của các HỌC LIỆU HÌNH ẢNH / MINH HỌA TRỰC QUAN có trong trang sách này để đưa vào kế hoạch bài dạy.

QUY TẮC PHÂN LOẠI HỌC LIỆU HÌNH ẢNH:
1. "illustration": Tranh vẽ minh họa (tranh khởi động, tranh nhận biết bài học, tranh tình huống đời sống, tranh luyện nói, tranh kể chuyện theo tranh, hình vẽ động tác, tranh tác phẩm mĩ thuật, tranh tình huống tiếng Anh).
2. "handwriting_sample": Mẫu chữ viết tay ô li (chữ cái, vần, từ hoặc câu được viết trên lưới dòng kẻ ô li 2 li / 4 li để học sinh tập viết).
3. "math_model": Mô hình trực quan môn Toán (que tính, khối lập phương, tia số, bảng số, đồng hồ, cân đĩa, hình vẽ các đồ vật đếm).
4. "diagram": Lược đồ, bản đồ môn Lịch sử - Địa lí, sơ đồ thí nghiệm, sơ đồ cấu tạo môn Khoa học / Tự nhiên và Xã hội, giao diện phần mềm Tin học, quy trình lắp ghép Công nghệ, bản nhạc/tiết tấu Âm nhạc.

QUY TẮC BẮT BUỘC (LOẠI TRỪ):
- TUYỆT ĐỐI KHÔNG LẤY:
  + Đoạn văn bản đọc, câu chuyện dài, bài thơ (đây là chữ, không phải hình ảnh).
  + Các dòng câu hỏi, bài tập, yêu cầu bài học thuần chữ.
  + Tiêu đề bài học ở đầu trang, số trang ở chân trang, logo NXB.
- Tọa độ [ymin, xmin, ymax, xmax] (từ 0 đến 1000) phải ôm sát viền hình vẽ hoặc khung mẫu chữ, KHÔNG bao gồm lề trống rộng và KHÔNG quét dải ngang sang phần chữ bên cạnh.
- RIÊNG VỚI lược đồ/bản đồ (Lịch sử và Địa lí) và khuông nhạc/bài đọc nhạc (Âm nhạc): tọa độ [ymin, xmin, ymax, xmax] BẮT BUỘC phải bao trọn cả khung CHÚ GIẢI, mũi tên chỉ hướng, tên lược đồ và toàn bộ khóa nhạc/số chỉ nhịp ở đầu khuông nhạc; tuyệt đối không cắt mất chú giải hay đầu dòng nhạc.

Trả về DUY NHẤT một khối JSON hợp lệ theo cú pháp:
{
  "visuals": [
    {
      "type": "illustration" | "handwriting_sample" | "math_model" | "diagram",
      "label": "Mô tả ngắn gọn nội dung (VD: Tranh nhận biết bé và con ba ba; hoặc: Mẫu chữ ô li vần an)",
      "box": [ymin, xmin, ymax, xmax]
    }
  ]
}`;

const visualDetectionMemoryCache = new Map<string, DetectedVisualBox[]>();

function setVisualDetectionCache(key: string, value: DetectedVisualBox[]) {
  if (visualDetectionMemoryCache.has(key)) {
    visualDetectionMemoryCache.delete(key);
  }
  while (visualDetectionMemoryCache.size >= MAX_VISUAL_DETECTION_CACHE) {
    const oldest = visualDetectionMemoryCache.keys().next().value;
    if (oldest === undefined) break;
    visualDetectionMemoryCache.delete(oldest);
  }
  visualDetectionMemoryCache.set(key, value);
}

export async function detectVisualElementsWithAi(
  asset: UploadedAsset,
  context: { subject?: string; grade?: number; highResBuffer?: Buffer | null } = {},
): Promise<DetectedVisualBox[]> {
  if (Array.isArray(asset.detectedVisuals) && asset.detectedVisuals.length > 0) {
    return asset.detectedVisuals;
  }
  if (process.env.VITEST === "true") {
    return [];
  }
  // Nếu ngân sách thời gian toàn phiên tạo giáo án còn ít (< 28s), bỏ qua gọi Vision để cắt ngay theo vùng chuẩn, không bao giờ gây timeout
  if (remainingGenerationMs() < 28_000) {
    return [];
  }

  let dataUrl = asset.dataUrl;
  if ((!dataUrl || !dataUrl.startsWith("data:image/")) && context.highResBuffer) {
    try {
      const compactBuf = await sharp(context.highResBuffer, { limitInputPixels: 60_000_000 })
        .resize({ width: 1024, withoutEnlargement: true })
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 80 })
        .toBuffer();
      dataUrl = bufferToDataUrl(compactBuf, "image/jpeg");
    } catch {
      // Ignore conversion error
    }
  }
  if (!dataUrl || !dataUrl.startsWith("data:image/")) {
    return [];
  }

  const cacheKey = asset.taphuanBookKey && asset.taphuanPage
    ? `${asset.taphuanBookKey}:${asset.taphuanPage}:${context.subject || ""}:${context.grade || 1}`
    : createHash("sha256")
        .update(dataUrl)
        .update("|")
        .update(context.subject || "")
        .update("|")
        .update(String(context.grade || 1))
        .digest("hex");
  if (visualDetectionMemoryCache.has(cacheKey)) {
    const cached = visualDetectionMemoryCache.get(cacheKey)!;
    visualDetectionMemoryCache.delete(cacheKey);
    visualDetectionMemoryCache.set(cacheKey, cached);
    asset.detectedVisuals = cached;
    return cached;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const gateway = getCachedAiGatewaySettings();
    const useGateway = gateway.enabled && Boolean(gateway.baseUrl) && gateway.routingMode !== "openai_only";
    const gatewayKey = pickPoolApiKey("gateway", gateway.apiKey || process.env.NINEROUTER_API_KEY || "");
    const openAiKey = pickPoolApiKey("openai", gateway.openaiApiKey || process.env.OPENAI_API_KEY || "");
    const apiKey = useGateway ? gatewayKey : openAiKey;

    if (!apiKey) {
      return [];
    }

    const endpoint = useGateway
      ? `${gateway.baseUrl.replace(/\/+$/, "")}/chat/completions`
      : "https://api.openai.com/v1/chat/completions";

    const model = useGateway
      ? (gateway.freeOcrModel || "gemini-3.1-flash-image")
      : (process.env.OPENAI_OCR_MODEL || "gpt-5.6-luna");

    const supportsCustomTemperature = !/^gpt-[56]|^o[134]/i.test(model);
    const subjectHint = context.subject ? `\nMôn học: ${context.subject} (Lớp ${context.grade || 1}).` : "";

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: `${VISION_LAYOUT_PROMPT}${subjectHint}` },
              { type: "image_url", image_url: { url: dataUrl, detail: "high" } },
            ],
          },
        ],
        ...(useGateway ? { reasoning_effort: "low" } : {}),
        ...(supportsCustomTemperature ? { temperature: 0.1 } : {}),
        max_tokens: 1200,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined);
      console.warn("[sgk-crop] Vision bounding-box detection returned non-OK", {
        status: res.status,
        model,
        asset: asset.name,
      });
      return [];
    }

    const data = await res.json();
    const rawContent = data.choices?.[0]?.message?.content || "";
    let cleanJson = rawContent.trim();
    const matchFence = cleanJson.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (matchFence) {
      cleanJson = matchFence[1].trim();
    }

    const parsed = JSON.parse(cleanJson);
    if (Array.isArray(parsed?.visuals)) {
      const results: DetectedVisualBox[] = [];
      for (const item of parsed.visuals) {
        if (Array.isArray(item.box) && item.box.length === 4) {
          const [ymin, xmin, ymax, xmax] = item.box.map((v: unknown) =>
            Math.max(0, Math.min(1000, Number(v) || 0)),
          );
          if (ymax > ymin && xmax > xmin) {
            results.push({
              type: item.type || "illustration",
              label: String(item.label || "Hình minh họa SGK").trim(),
              box: { ymin, xmin, ymax, xmax },
            });
          }
        }
      }
      if (results.length > 0) {
        setVisualDetectionCache(cacheKey, results);
        asset.detectedVisuals = results;
        return results;
      }
    }
  } catch {
    // Non-blocking: fallback gracefully
  } finally {
    clearTimeout(timeout);
  }

  return [];
}

export async function ensureAssetDataUrl(asset: UploadedAsset, defaultGrade?: number): Promise<UploadedAsset> {
  if (asset.dataUrl && asset.dataUrl.startsWith("data:image/")) {
    return asset;
  }

  let bookKey = asset.taphuanBookKey;
  let page = asset.taphuanPage;

  if (!page && asset.name) {
    const m = asset.name.match(/(?:trang|page)\s*(\d+)/i);
    if (m) page = parseInt(m[1], 10);
  }

  if (!bookKey && asset.name) {
    const matchedBook = taphuanCatalog.find((b) => asset.name.includes(b.title) || asset.name.includes(b.key));
    if (matchedBook) bookKey = matchedBook.key;
  }

  if (!bookKey && defaultGrade) {
    const fallbackBook = taphuanCatalog.find((b) => b.grade === `Lớp ${defaultGrade}` && b.subject === "Tiếng Việt");
    if (fallbackBook) bookKey = fallbackBook.key;
  }

  if (bookKey && page && page > 0) {
    try {
      const book = getTaphuanBookByKey(bookKey);
      if (book) {
        const pages = await fetchTaphuanReaderPages(book.readerUrl);
        if (page <= pages.length) {
          const { buffer, contentType } = await fetchTaphuanPageBuffer(pages[page - 1]);
          const dataUrl = bufferToDataUrl(buffer, contentType || "image/png");
          return { ...asset, dataUrl };
        }
      }
    } catch (err) {
      console.warn("[sgk-crop] Không thể tải lại ảnh taphuan cho asset:", asset.name, err);
    }
  }

  return asset;
}

function findTargetStepIndex(actions: string[] | undefined, patterns: RegExp[]): number {
  if (!actions || !actions.length) return 0;
  for (const pattern of patterns) {
    const idx = actions.findIndex((action) => pattern.test(action));
    if (idx !== -1) return idx;
  }
  return 0;
}

function fallbackVisualConfigForSubject(subjectLower: string, grade: number): { box: NormalizedBoundingBox; caption: string } {
  if (/toán/.test(subjectLower)) {
    return { box: STANDARD_MATH_REGIONS.warmup_problem, caption: "Hình minh họa bài học SGK Toán" };
  }
  if (/tự nhiên|xã hội|khoa học|tnxh/.test(subjectLower)) {
    return { box: STANDARD_NATURAL_SOCIAL_REGIONS.observation_figures, caption: "Hình ảnh quan sát trực quan SGK" };
  }
  if (/lịch sử|địa lí|địa lý/.test(subjectLower)) {
    return { box: STANDARD_HISTORY_GEO_REGIONS.map_diagram, caption: "Lược đồ / Tư liệu minh họa SGK" };
  }
  if (/âm nhạc/.test(subjectLower)) {
    return { box: STANDARD_MUSIC_REGIONS.song_illustration, caption: "Hình minh họa & giai điệu SGK Âm nhạc" };
  }
  if (/mĩ thuật|mỹ thuật/.test(subjectLower)) {
    return { box: STANDARD_ART_REGIONS.artwork_observation, caption: "Hình ảnh quan sát mẫu SGK Mĩ thuật" };
  }
  if (/thể chất|thể dục|gdtc/.test(subjectLower)) {
    return { box: STANDARD_PE_REGIONS.movement_illustration, caption: "Hình minh họa động tác SGK GDTC" };
  }
  if (/tiếng anh|english/.test(subjectLower)) {
    return { box: STANDARD_ENGLISH_REGIONS.dialogue_scene, caption: "Tranh tình huống giao tiếp SGK Tiếng Anh" };
  }
  if (/tin học/.test(subjectLower)) {
    return { box: STANDARD_INFORMATICS_REGIONS.interface_diagram, caption: "Hình minh họa giao diện / thao tác SGK Tin học" };
  }
  if (/công nghệ/.test(subjectLower)) {
    return { box: STANDARD_TECHNOLOGY_REGIONS.product_model, caption: "Hình minh họa sản phẩm / quy trình SGK Công nghệ" };
  }
  if (/đạo đức|trải nghiệm|hđtn/.test(subjectLower)) {
    return { box: STANDARD_ETHICS_REGIONS.scenario_illustration, caption: "Tranh tình huống minh họa SGK" };
  }
  if (/tiếng việt/.test(subjectLower) && grade === 1) {
    return { box: STANDARD_GRADE1_REGIONS.warmup_recognition, caption: "Tranh minh họa SGK Tiếng Việt 1" };
  }
  if (/tiếng việt/.test(subjectLower)) {
    return { box: STANDARD_GRADE2_5_REGIONS.reading_header_illustration, caption: "Tranh minh họa bài học SGK Tiếng Việt" };
  }
  return { box: STANDARD_DEFAULT_REGIONS.primary_illustration, caption: "Hình ảnh minh họa SGK" };
}

function chooseGuaranteedActivityIndex(
  activities: LessonActivity[],
  excludedIndices: Set<number>,
): number {
  const priorities = [
    /khám phá|hình thành kiến thức|kiến thức mới/i,
    /khởi động|mở đầu|nhận biết/i,
    /luyện tập|thực hành/i,
  ];
  for (const pattern of priorities) {
    const idx = activities.findIndex(
      (a, i) => !excludedIndices.has(i) && pattern.test(`${a.phase || ""} ${a.title || ""}`),
    );
    if (idx !== -1) return idx;
  }
  return activities.findIndex((_, i) => !excludedIndices.has(i));
}

/**
 * Gắn ảnh SGK High-DPI chuẩn xác vào đúng hoạt động và đúng bước của GV cho TẤT CẢ 13 môn học.
 * - Ưu tiên cắt từ ảnh PNG gốc độ phân giải cao (taphuan.nxbgd.vn) + AI Vision Bounding Box.
 * - Kết hợp kiểm soát ngân sách dung lượng để không vượt giới hạn 1 MB của Firestore.
 * - Bảo đảm mọi tiết/bài có ảnh SGK đều có ít nhất 1 hình minh họa sắc nét khi không phải hoạt động thuần chữ.
 */
export async function attachSgkCropsToActivities(
  activities: LessonActivity[],
  assets: UploadedAsset[],
  options: AttachSgkCropOptions = {},
): Promise<LessonActivity[]> {
  try {
    const imageAssets = (assets || []).filter(
      (a) =>
        a.type === "image"
        && (
          (a.dataUrl && a.dataUrl.startsWith("data:image/"))
          || (a.taphuanBookKey && typeof a.taphuanPage === "number" && a.taphuanPage > 0)
        ),
    );

    if (imageAssets.length === 0 || activities.length === 0) {
      return activities;
    }

    const grade = Number(options.grade || 1);
    const subject = (options.subject || "Tiếng Việt").toLowerCase();

    const periodNum = Math.max(1, options.periodNumber ?? 1);
    const totalPeriods = Math.max(periodNum, options.totalPeriods ?? periodNum);
    const startIdx = Math.floor(((periodNum - 1) * imageAssets.length) / totalPeriods);
    const endIdx = Math.max(startIdx + 1, Math.ceil((periodNum * imageAssets.length) / totalPeriods));
    const periodAssets = imageAssets.slice(startIdx, Math.min(imageAssets.length, endIdx));
    const page1Asset = periodAssets[0] || imageAssets[0]!;
    const page2Asset = periodAssets[periodAssets.length - 1] || imageAssets[Math.min(startIdx + 1, imageAssets.length - 1)] || page1Asset;

    // Chạy AI Vision với concurrency giới hạn (2 trang/lượt) và không giữ toàn bộ buffer ảnh trong Map riêng
    const assetsToAnalyze = Array.from(new Set([...periodAssets, page1Asset, page2Asset]));
    await mapLimited(assetsToAnalyze, 2, async (asset) => {
      const highResBuf = await resolveHighResAssetBuffer(asset, grade);
      await detectVisualElementsWithAi(asset, { subject, grade, highResBuffer: highResBuf });
    });

    const isMath = /toán/i.test(subject);
    const isScience = /tự nhiên|xã hội|khoa học|tnxh/i.test(subject);
    const isHistoryGeo = /lịch sử|địa lí|địa lý/i.test(subject);
    const isEthics = /đạo đức|trải nghiệm|hđtn/i.test(subject);
    const isMusic = /âm nhạc/i.test(subject);
    const isArt = /mĩ thuật|mỹ thuật/i.test(subject);
    const isPE = /thể chất|thể dục|gdtc/i.test(subject);
    const isEnglish = /tiếng anh|english/i.test(subject);
    const isInformatics = /tin học/i.test(subject);
    const isTechnology = /công nghệ/i.test(subject);
    const isVietnamese = /tiếng việt/i.test(subject) || (!isMath && !isScience && !isHistoryGeo && !isEthics && !isMusic && !isArt && !isPE && !isEnglish && !isInformatics && !isTechnology);

    const usedVisualKeys = options.usedVisualKeys ?? new Set<string>();
    const reservedKeys = new Set<string>(usedVisualKeys);
    const visualSignature = (asset: UploadedAsset, box: NormalizedBoundingBox) => {
      const n = normalizeBox(box);
      return `${asset.taphuanBookKey || asset.id || asset.name}:${asset.taphuanPage || 0}:${Math.round(n.ymin * 1000)}:${Math.round(n.xmin * 1000)}:${Math.round(n.ymax * 1000)}:${Math.round(n.xmax * 1000)}`;
    };

    const searchOrder = Array.from(new Set([...periodAssets, page1Asset, page2Asset, ...imageAssets]));
    const periodAssetSet = new Set(periodAssets);

    const VISUAL_MATCH_STOPWORDS = new Set([
      "giao", "vien", "hoc", "sinh", "hoat", "dong", "quan", "sat", "tranh", "hinh",
      "anh", "minh", "hoa", "sgk", "trang", "chieu", "bang", "nhom", "cap", "lop",
      "cung", "nhau", "theo", "trong", "cua", "cho", "voi", "cac", "mot", "hai",
      "khoi", "kham", "pha", "luyen", "tap", "van", "dung", "thuc", "hanh", "bai",
    ]);

    const tokenizeForVisualMatch = (raw: string): string[] =>
      raw
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/gi, "d")
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !VISUAL_MATCH_STOPWORDS.has(w));

    const extractMentionedPrintedPages = (text: string): Set<number> => {
      const pages = new Set<number>();
      const regex = /(?:trang|tr\.?)\s*(\d{1,3})(?:\s*(?:[-–—]|đến|,|và)\s*(\d{1,3}))?/giu;
      for (const m of text.matchAll(regex)) {
        const p1 = Number(m[1]);
        const p2 = m[2] ? Number(m[2]) : NaN;
        if (Number.isFinite(p1) && p1 > 0 && p1 <= 260) pages.add(p1);
        if (Number.isFinite(p2) && p2 >= p1 && p2 - p1 <= 6) {
          for (let p = p1; p <= p2; p += 1) pages.add(p);
        }
      }
      return pages;
    };

    const getAssetPrintedPage = (asset: UploadedAsset): number | null => {
      if (typeof asset.taphuanPage === "number" && asset.taphuanPage > 0) {
        const bookIdx = asset.taphuanBookKey ? getBookLessonIndex(asset.taphuanBookKey) : null;
        const offset = bookIdx?.sgkPageOffset ?? 0;
        return Math.max(1, asset.taphuanPage - offset);
      }
      if (asset.name) {
        const m = asset.name.match(/(?:trang|page)[_\-\s]*(\d{1,3})/i);
        if (m) return Number(m[1]);
      }
      return null;
    };

    const findDetectedVisual = (
      targetAsset: UploadedAsset,
      type: string,
      filter?: RegExp,
      activityContextText = "",
    ) => {
      const ordered = Array.from(new Set([targetAsset, ...searchOrder]));
      const mentionedPages = extractMentionedPrintedPages(activityContextText);
      const actTokens = new Set(tokenizeForVisualMatch(activityContextText));

      let best: { asset: UploadedAsset; visual: DetectedVisualBox; score: number } | null = null;
      ordered.forEach((asset, assetOrderIdx) => {
        const printedPage = getAssetPrintedPage(asset);
        const rawPage = typeof asset.taphuanPage === "number" ? asset.taphuanPage : null;
        const list = asset.detectedVisuals || [];
        for (const v of list) {
          if (v.type !== type) continue;
          if (filter && !filter.test(v.label)) continue;
          if (reservedKeys.has(visualSignature(asset, v.box))) continue;

          let score = 0;
          if (asset === targetAsset) score += 8;
          if (periodAssetSet.has(asset)) score += 6;
          score -= Math.min(6, assetOrderIdx);

          if (mentionedPages.size > 0) {
            if ((printedPage && mentionedPages.has(printedPage)) || (rawPage && mentionedPages.has(rawPage))) {
              score += 55;
            } else if (printedPage) {
              score -= 18;
            }
          }

          if (actTokens.size > 0) {
            const labelTokens = tokenizeForVisualMatch(v.label || "");
            let overlap = 0;
            for (const tok of labelTokens) {
              if (actTokens.has(tok)) overlap += 1;
            }
            score += overlap * 14;
          }

          if (!best || score > best.score) {
            best = { asset, visual: v, score };
          }
        }
      });
      return best ? { asset: (best as { asset: UploadedAsset; visual: DetectedVisualBox }).asset, visual: (best as { asset: UploadedAsset; visual: DetectedVisualBox }).visual } : null;
    };

    const findAnyDetectedVisual = (preferred: UploadedAsset, activityContextText = "") => {
      const ordered = Array.from(new Set([preferred, ...searchOrder]));
      const mentionedPages = extractMentionedPrintedPages(activityContextText);
      const actTokens = new Set(tokenizeForVisualMatch(activityContextText));
      let best: { asset: UploadedAsset; visual: DetectedVisualBox; score: number } | null = null;

      ordered.forEach((asset, idx) => {
        const printedPage = getAssetPrintedPage(asset);
        const rawPage = typeof asset.taphuanPage === "number" ? asset.taphuanPage : null;
        for (const v of asset.detectedVisuals || []) {
          if (reservedKeys.has(visualSignature(asset, v.box))) continue;
          let score = (asset === preferred ? 8 : 0) + (periodAssetSet.has(asset) ? 6 : 0) - Math.min(6, idx);
          if (mentionedPages.size > 0 && ((printedPage && mentionedPages.has(printedPage)) || (rawPage && mentionedPages.has(rawPage)))) {
            score += 55;
          }
          for (const tok of tokenizeForVisualMatch(v.label || "")) {
            if (actTokens.has(tok)) score += 14;
          }
          if (!best || score > best.score) {
            best = { asset, visual: v, score };
          }
        }
      });
      return best ? { asset: (best as { asset: UploadedAsset; visual: DetectedVisualBox }).asset, visual: (best as { asset: UploadedAsset; visual: DetectedVisualBox }).visual } : null;
    };

    // Pass 1: Thu thập kế hoạch cắt cho từng hoạt động để phân bổ ngân sách dung lượng công bằng
    type PlannedCrop = {
      activityIndex: number;
      targetAsset: UploadedAsset;
      targetBox: NormalizedBoundingBox;
      caption: string;
      stepIndex: number;
      sig: string;
      preserveFullContext?: boolean;
    };

    const plannedCrops: PlannedCrop[] = [];
    const excludedIndices = new Set<number>();
    const updatedActivities: LessonActivity[] = activities.map((act) => ({ ...act }));

    // Ưu tiên xét Khám phá -> Luyện tập -> Khởi động (chỉ khi thực sự chiếu tranh SGK) -> Vận dụng
    const phasePriority = (act: LessonActivity): number => {
      const p = `${act.phase || ""} ${act.title || ""}`.toLowerCase();
      if (/khám phá|kiến thức mới|hình thành/.test(p)) return 0;
      if (/luyện tập|thực hành/.test(p)) return 1;
      if (/khởi động|mở đầu/.test(p)) return 2;
      return 3;
    };
    const activityOrder = updatedActivities
      .map((_, idx) => idx)
      .sort((a, b) => phasePriority(updatedActivities[a]!) - phasePriority(updatedActivities[b]!) || a - b);

    for (const i of activityOrder) {
      const act = updatedActivities[i]!;
      const textDesc = `${act.phase || ""} ${act.title || ""} ${act.objective || ""} ${(act.teacherActions || []).join(" ")}`.toLowerCase();
      const isWarmupPhase = /^khởi động\b|^mở đầu\b/i.test((act.phase || act.title || "").trim());
      const warmupProjectsSgkVisual =
        /chiếu\s*(?:tranh|hình|ảnh|lược đồ|bản đồ|bản nhạc|mô hình|mẫu)|quan sát\s*(?:tranh|hình|ảnh|lược đồ|bản đồ|mô hình|mẫu)|tranh\s*(?:khởi động|mở đầu|nhận biết|minh họa|tình huống|sgk|trang)|hình\s*(?:\d+|minh họa|sgk|trang)/i.test(textDesc)
        && !/học liệu ngoài sgk|tranh ngoài sgk|video ngoài sgk/i.test(textDesc);

      // T04: Khởi động bằng trò chơi miệng/vận động không chiếu tranh SGK thì tuyệt đối không lấy nhầm ảnh SGK của pha Khám phá
      if (isWarmupPhase && !warmupProjectsSgkVisual) {
        excludedIndices.add(i);
        continue;
      }

      // Loại trừ cắt văn bản đọc & bài tập thuần chữ thành ảnh (chỉ áp dụng cho hoạt động đọc/chính tả thuần chữ Tiếng Việt hoặc bài tập không có yếu tố hình ảnh)
      const hasVisualCue =
        /mẫu chữ|chữ mẫu|viết bảng|chữ hoa|ô li|tranh|ảnh|hình ảnh|quan sát hình|chiếu hình|mô hình|que tính|khối lập phương|tia số|sơ đồ|lược đồ|bản đồ|bảng số|đồng hồ|hình khối|tác phẩm|bản nhạc|khuông nhạc/i.test(textDesc);
      const isPureTextReading = (
        isVietnamese
        && /luyện đọc|đọc câu|đọc đoạn|đọc thầm|đọc thành tiếng|tìm hiểu bài|trả lời câu hỏi|luyện từ và câu|chính tả|nghe viết|tập chép|dãy từ|từ ngữ ứng dụng/i.test(textDesc)
        && !hasVisualCue
      );
      const isPureTextExercise = (
        /bài tập 1|bài tập 2|bài tập 3|làm bài tập|phiếu học tập|thực hành bài/i.test(textDesc)
        && !hasVisualCue
      );

      if (isPureTextReading || isPureTextExercise) {
        excludedIndices.add(i);
        continue;
      }

      let targetBox: NormalizedBoundingBox | null = null;
      let targetAsset: UploadedAsset = page1Asset;
      let caption = "";
      let stepIndex = 0;

      if (isMath) {
        if (/khởi động|bài toán mở đầu|tình huống/i.test(textDesc)) {
          const aiDetected = findDetectedVisual(page1Asset, "illustration", /tình huống|mở đầu|khởi động/i, textDesc) || findDetectedVisual(page1Asset, "illustration", undefined, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Tranh tình huống: ${aiDetected.visual.label}`;
          } else {
            targetBox = STANDARD_MATH_REGIONS.warmup_problem;
            caption = "Tranh tình huống bài toán mở đầu SGK";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/chiếu tranh|quan sát tranh|chiếu.*tivi|chiếu.*bảng|mở tranh/i, /bài toán|tình huống/i, /khởi động/i]);
        } else if (/khám phá|kiến thức mới|mô hình|que tính|khối lập phương|tia số|bảng số|hình vẽ|đồng hồ/i.test(textDesc)) {
          const aiDetected = findDetectedVisual(page1Asset, "math_model", undefined, textDesc) || findDetectedVisual(page1Asset, "illustration", /mô hình|que tính|khối|hình/i, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Mô hình trực quan: ${aiDetected.visual.label}`;
          } else {
            targetBox = STANDARD_MATH_REGIONS.concept_visual;
            caption = "Mô hình trực quan kiến thức mới SGK";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/chiếu mô hình|quan sát mô hình|que tính|khối lập phương|tia số|bảng số/i, /khám phá/i]);
        }
      } else if (isScience) {
        if (/khởi động|tình huống mở đầu/i.test(textDesc)) {
          const aiDetected = findDetectedVisual(page1Asset, "illustration", /khởi động|tình huống/i, textDesc) || findDetectedVisual(page1Asset, "illustration", undefined, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Tranh khởi động: ${aiDetected.visual.label}`;
          } else {
            targetBox = STANDARD_NATURAL_SOCIAL_REGIONS.warmup_situation;
            caption = "Tranh tình huống khởi động SGK";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/chiếu tranh|quan sát tranh|chiếu.*tivi|mở tranh/i, /tình huống/i, /khởi động/i]);
        } else if (/khám phá|quan sát hình|hình 1|hình 2|sơ đồ/i.test(textDesc)) {
          const aiDetected = findDetectedVisual(page1Asset, "diagram", undefined, textDesc) || findDetectedVisual(page1Asset, "illustration", undefined, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Hình ảnh quan sát / sơ đồ: ${aiDetected.visual.label}`;
          } else {
            targetBox = STANDARD_NATURAL_SOCIAL_REGIONS.observation_figures;
            caption = "Hình ảnh quan sát / sơ đồ SGK";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/sơ đồ|hình 1|hình 2|hình 3|quan sát hình|chiếu hình/i, /quan sát/i, /khám phá/i]);
        } else if (/thực hành|thí nghiệm|phiếu điều tra|xử lí/i.test(textDesc)) {
          const aiDetected = findDetectedVisual(page1Asset, "diagram", /thí nghiệm|thực hành/i, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Sơ đồ thí nghiệm: ${aiDetected.visual.label}`;
          } else {
            targetBox = STANDARD_NATURAL_SOCIAL_REGIONS.experiment_practice;
            caption = "Sơ đồ thực hành / thí nghiệm SGK";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/thí nghiệm|phiếu|xử lí/i, /thực hành/i]);
        }
      } else if (isHistoryGeo) {
        if (/lược đồ|bản đồ|sơ đồ/i.test(textDesc)) {
          const aiDetected = findDetectedVisual(page1Asset, "diagram", /lược đồ|bản đồ/i, textDesc) || findDetectedVisual(page1Asset, "diagram", undefined, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Lược đồ / Bản đồ: ${aiDetected.visual.label}`;
          } else {
            targetBox = STANDARD_HISTORY_GEO_REGIONS.map_diagram;
            caption = "Lược đồ / Bản đồ SGK";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/lược đồ|bản đồ|sơ đồ|quan sát/i]);
        } else if (/tư liệu|hiện vật|di tích|khám phá/i.test(textDesc)) {
          const aiDetected = findDetectedVisual(page1Asset, "illustration", /hiện vật|di tích|tư liệu/i, textDesc) || findDetectedVisual(page1Asset, "illustration", undefined, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Ảnh tư liệu hiện vật: ${aiDetected.visual.label}`;
          } else {
            targetBox = STANDARD_HISTORY_GEO_REGIONS.historical_artifacts;
            caption = "Ảnh tư liệu / Hiện vật lịch sử SGK";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/tư liệu|hiện vật|di tích|quan sát/i]);
        }
      } else if (isEthics) {
        if (/khởi động|khám phá|tình huống|tiểu phẩm|quan sát tranh|trải nghiệm/i.test(textDesc)) {
          const aiDetected = findDetectedVisual(page1Asset, "illustration", undefined, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Tranh tình huống: ${aiDetected.visual.label}`;
          } else {
            targetBox = STANDARD_ETHICS_REGIONS.scenario_illustration;
            caption = "Tranh tình huống SGK";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/tình huống|quan sát tranh|trải nghiệm|khởi động/i]);
        }
      } else if (isMusic) {
        if (/khởi động|khám phá|hát|nghe nhạc|bài hát|đọc nhạc|kí hiệu bàn tay|thường thức âm nhạc|nhạc cụ|nhạc sĩ|đàn|vi-ô-lông|tiết tấu|giai điệu|biểu diễn/i.test(textDesc)) {
          const prefersDiagram = /đọc nhạc|kí hiệu bàn tay|bài hát|tiết tấu|giai điệu|khuông nhạc/i.test(textDesc);
          const aiDetected = prefersDiagram
            ? (findDetectedVisual(page1Asset, "diagram", undefined, textDesc) || findDetectedVisual(page1Asset, "illustration", undefined, textDesc))
            : (findDetectedVisual(page1Asset, "illustration", undefined, textDesc) || findDetectedVisual(page1Asset, "diagram", undefined, textDesc));
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Hình minh họa Âm nhạc: ${aiDetected.visual.label}`;
          } else {
            targetAsset = /luyện tập|vận dụng|tiết tấu|nhạc cụ|biểu diễn/i.test(textDesc) ? page2Asset : page1Asset;
            targetBox = /luyện tập|vận dụng|tiết tấu|nhạc cụ/i.test(textDesc)
              ? STANDARD_MUSIC_REGIONS.rhythm_activity
              : STANDARD_MUSIC_REGIONS.song_illustration;
            caption = /đọc nhạc|kí hiệu/i.test(textDesc)
              ? "Bài đọc nhạc & kí hiệu bàn tay SGK Âm nhạc"
              : /nhạc cụ|đàn|thường thức/i.test(textDesc)
                ? "Hình ảnh nhạc cụ / Thường thức âm nhạc SGK"
                : "Hình minh họa & giai điệu SGK Âm nhạc";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/chiếu|quan sát|bài hát|đọc nhạc|nhạc cụ|đàn|tiết tấu|tranh|hình/i]);
        }
      } else if (isArt) {
        if (/khởi động|khám phá|luyện tập|quan sát|mẫu|bố cục|màu sắc|tác phẩm|thực hành/i.test(textDesc)) {
          const aiDetected = findDetectedVisual(page1Asset, "illustration", undefined, textDesc) || findDetectedVisual(page1Asset, "diagram", undefined, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Hình minh họa Mĩ thuật: ${aiDetected.visual.label}`;
          } else {
            targetBox = /thực hành|tạo sản phẩm/i.test(textDesc)
              ? STANDARD_ART_REGIONS.practice_model
              : STANDARD_ART_REGIONS.artwork_observation;
            caption = "Hình ảnh quan sát mẫu SGK Mĩ thuật";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/quan sát|tranh|tác phẩm|mẫu|chiếu/i]);
        }
      } else if (isPE) {
        if (/khám phá|luyện tập|động tác|kỹ thuật|tư thế|làm mẫu|trò chơi|đội hình/i.test(textDesc)) {
          const aiDetected = findDetectedVisual(page1Asset, "illustration", undefined, textDesc) || findDetectedVisual(page1Asset, "diagram", undefined, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Minh họa động tác: ${aiDetected.visual.label}`;
          } else {
            targetBox = /trò chơi|đội hình/i.test(textDesc)
              ? STANDARD_PE_REGIONS.game_formation
              : STANDARD_PE_REGIONS.movement_illustration;
            caption = "Hình minh họa động tác SGK GDTC";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/làm mẫu|động tác|tư thế|tranh|đội hình/i]);
        }
      } else if (isEnglish) {
        if (/warm|khởi động|explore|khám phá|look|listen|point|say|picture|tranh/i.test(textDesc)) {
          const aiDetected = findDetectedVisual(page1Asset, "illustration", undefined, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Tranh tình huống Tiếng Anh: ${aiDetected.visual.label}`;
          } else {
            targetBox = STANDARD_ENGLISH_REGIONS.dialogue_scene;
            caption = "Tranh tình huống giao tiếp SGK Tiếng Anh";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/picture|tranh|look|listen|chiếu|quan sát/i]);
        }
      } else if (isInformatics) {
        if (/khởi động|khám phá|luyện tập|giao diện|màn hình|thiết bị|biểu tượng|thao tác|sơ đồ/i.test(textDesc)) {
          const aiDetected = findDetectedVisual(page1Asset, "diagram", undefined, textDesc) || findDetectedVisual(page1Asset, "illustration", undefined, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Minh họa Tin học: ${aiDetected.visual.label}`;
          } else {
            targetBox = STANDARD_INFORMATICS_REGIONS.interface_diagram;
            caption = "Hình minh họa giao diện / thao tác SGK Tin học";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/màn hình|giao diện|biểu tượng|thiết bị|quan sát|chiếu/i]);
        }
      } else if (isTechnology) {
        if (/khởi động|khám phá|luyện tập|vật liệu|dụng cụ|quy trình|lắp ghép|sản phẩm|mô hình|tình huống|an toàn/i.test(textDesc)) {
          const aiDetected = findDetectedVisual(page1Asset, "diagram", undefined, textDesc) || findDetectedVisual(page1Asset, "illustration", undefined, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Minh họa Công nghệ: ${aiDetected.visual.label}`;
          } else {
            targetBox = /quy trình|lắp ghép|thực hành/i.test(textDesc)
              ? STANDARD_TECHNOLOGY_REGIONS.assembly_steps
              : STANDARD_TECHNOLOGY_REGIONS.product_model;
            caption = "Hình minh họa sản phẩm / quy trình SGK Công nghệ";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/quy trình|lắp ghép|vật liệu|sản phẩm|quan sát|chiếu|hình/i]);
        }
      } else if (isVietnamese && grade === 1) {
        if (/khởi động|nhận diện|nhận biết|tranh khởi động/i.test(textDesc)) {
          const aiDetected = findDetectedVisual(page1Asset, "illustration", /nhận biết|khởi động/i, textDesc) || findDetectedVisual(page1Asset, "illustration", undefined, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Tranh nhận biết: ${aiDetected.visual.label}`;
          } else {
            targetBox = STANDARD_GRADE1_REGIONS.warmup_recognition;
            caption = "Tranh nhận biết SGK";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/chiếu tranh|quan sát tranh|nhận biết|bức tranh|khởi động/i]);
        } else if (/cấu tạo vần|ghép âm|ghép tiếng|đánh vần|mô hình vần|khám phá vần/i.test(textDesc)) {
          targetBox = STANDARD_GRADE1_REGIONS.phonics_model;
          caption = "Mô hình vần và ghép tiếng SGK";
          stepIndex = findTargetStepIndex(act.teacherActions, [/mô hình vần|khung vần|ghép âm|phân tích vần/i, /đánh vần|đọc trơn/i]);
        } else if (/tập viết|viết bảng|viết vở|mẫu chữ|hướng dẫn viết|luyện viết|viết vần|viết từ/i.test(textDesc)) {
          const aiDetected = findDetectedVisual(page1Asset, "handwriting_sample", undefined, textDesc) || findDetectedVisual(page1Asset, "illustration", /viết|ô li|chữ/i, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Mẫu chữ viết chuẩn: ${aiDetected.visual.label}`;
          } else {
            targetBox = STANDARD_GRADE1_REGIONS.handwriting_sample;
            caption = "Mẫu chữ viết chuẩn ô li SGK";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/chiếu câu ứng dụng|chiếu chữ mẫu|chiếu lên tivi|câu ứng dụng/i, /viết mẫu|hướng dẫn viết|mẫu chữ/i, /viết bảng|bảng con/i]);
        } else if (/nói và nghe|luyện nói|kể chuyện/i.test(textDesc)) {
          targetAsset = page2Asset;
          const aiDetected = findDetectedVisual(page2Asset, "illustration", /nói|kể chuyện/i, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Tranh luyện nói: ${aiDetected.visual.label}`;
          } else {
            targetBox = STANDARD_GRADE1_REGIONS.speaking_listening;
            caption = "Tranh chủ đề luyện nói SGK";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/nói và nghe|luyện nói|kể chuyện|bức tranh/i]);
        }
      } else {
        // Tiếng Việt lớp 2–5 và các môn khác
        if (/khởi động|tranh minh họa|nhận biết/i.test(textDesc)) {
          const aiDetected = findDetectedVisual(page1Asset, "illustration", undefined, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Tranh minh họa: ${aiDetected.visual.label}`;
          } else {
            targetBox = STANDARD_GRADE2_5_REGIONS.reading_header_illustration;
            caption = "Tranh minh họa SGK";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/chiếu tranh|quan sát tranh|minh họa|khởi động/i]);
        } else if (/tập viết|viết chữ hoa|chữ hoa|mẫu chữ/i.test(textDesc)) {
          const aiDetected = findDetectedVisual(page1Asset, "handwriting_sample", undefined, textDesc) || findDetectedVisual(page1Asset, "illustration", /chữ hoa|viết/i, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Mẫu chữ viết hoa: ${aiDetected.visual.label}`;
          } else {
            targetBox = STANDARD_GRADE2_5_REGIONS.handwriting_sample;
            caption = "Mẫu chữ viết hoa SGK";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/chiếu chữ mẫu|chữ hoa|mẫu chữ|viết mẫu|hướng dẫn viết/i]);
        } else if (/nói và nghe|luyện nói|kể chuyện|trao đổi|trình bày/i.test(textDesc)) {
          targetAsset = page2Asset;
          const aiDetected = findDetectedVisual(page2Asset, "illustration", /nói|kể chuyện|trao đổi/i, textDesc);
          if (aiDetected) {
            targetBox = aiDetected.visual.box;
            targetAsset = aiDetected.asset;
            caption = `Tranh luyện nói: ${aiDetected.visual.label}`;
          } else {
            targetBox = STANDARD_GRADE2_5_REGIONS.speaking_illustration;
            caption = "Tranh chủ đề luyện nói SGK";
          }
          stepIndex = findTargetStepIndex(act.teacherActions, [/nói và nghe|luyện nói|kể chuyện|trình bày/i]);
        }
      }

      if (targetBox && targetAsset) {
        const sig = visualSignature(targetAsset, targetBox);
        // Tránh gắn lặp cùng 1 vùng cắt giữa các hoạt động/tiết
        if (reservedKeys.has(sig)) {
          continue;
        }
        // Giữ tối đa 2 ảnh minh họa sắc nét mỗi tiết để vừa phong phú vừa giữ độ nét cao dưới ngưỡng 1MB Firestore
        if (plannedCrops.length >= 2) {
          continue;
        }
        const preserveFullContext =
          (isHistoryGeo && /lược đồ|bản đồ/i.test(`${textDesc} ${caption}`))
          || (isMusic && /khuông nhạc|đọc nhạc|bài hát|giai điệu/i.test(`${textDesc} ${caption}`));
        reservedKeys.add(sig);
        plannedCrops.push({
          activityIndex: i,
          targetAsset,
          targetBox,
          caption,
          stepIndex,
          sig,
          preserveFullContext,
        });
      }
    }

    // ─── GUARANTEED VISUAL FALLBACK: Nếu tiết/bài có ảnh SGK nhưng chưa khớp từ khóa nào, luôn gắn 1 hình minh họa sắc nét vào hoạt động phù hợp! ───
    const hasExistingVisual = updatedActivities.some((a) => (a.teacherVisuals || []).some((v) => Boolean(v.dataUrl)));
    if (plannedCrops.length === 0 && !hasExistingVisual) {
      const targetIdx = chooseGuaranteedActivityIndex(updatedActivities, excludedIndices);
      if (targetIdx >= 0) {
        const targetAct = updatedActivities[targetIdx]!;
        const actCtx = `${targetAct.phase || ""} ${targetAct.title || ""} ${(targetAct.teacherActions || []).join(" ")}`.toLowerCase();
        const aiAny = findAnyDetectedVisual(page1Asset, actCtx);
        const fb = fallbackVisualConfigForSubject(subject, grade);
        const fbAsset = aiAny ? aiAny.asset : page1Asset;
        const fbBox = aiAny ? aiAny.visual.box : fb.box;
        const fbSig = visualSignature(fbAsset, fbBox);
        if (!reservedKeys.has(fbSig)) {
          reservedKeys.add(fbSig);
          plannedCrops.push({
            activityIndex: targetIdx,
            targetAsset: fbAsset,
            targetBox: fbBox,
            caption: aiAny ? `Hình minh họa SGK: ${aiAny.visual.label}` : fb.caption,
            stepIndex: findTargetStepIndex(targetAct.teacherActions, [/chiếu|quan sát|tranh|hình|mô hình|sơ đồ/i]),
            sig: fbSig,
            preserveFullContext: isHistoryGeo || isMusic,
          });
        }
      }
    }

    // Pass 2: Cắt ảnh High-DPI từ nguồn độ phân giải cao nhất (tải qua LRU cache), phân bổ công bằng ngân sách byte
    const totalBudgetBytes = options.maxVisualBytes ?? MAX_LESSON_VISUALS_TOTAL_BYTES;
    const perVisualBudget = plannedCrops.length > 0
      ? Math.floor(totalBudgetBytes / plannedCrops.length)
      : totalBudgetBytes;

    for (const plan of plannedCrops) {
      const effectivePad = plan.preserveFullContext
        ? Math.max(options.paddingPercent ?? 0.06, 0.13)
        : (options.paddingPercent ?? 0.06);
      const canUseCatalogCropUrl = Boolean(
        options.preferCropUrl
        && plan.targetAsset.taphuanBookKey
        && typeof plan.targetAsset.taphuanPage === "number"
        && plan.targetAsset.taphuanPage > 0
        && getTaphuanBookByKey(plan.targetAsset.taphuanBookKey),
      );

      if (canUseCatalogCropUrl) {
        const cropUrl = buildTaphuanCropUrl(
          plan.targetAsset.taphuanBookKey!,
          plan.targetAsset.taphuanPage!,
          plan.targetBox,
          effectivePad,
          options.maxWidth ?? 1600,
        );
        const dims = estimateCropDimensions(plan.targetBox, options.maxWidth ?? 1600);
        usedVisualKeys.add(plan.sig);
        const act = updatedActivities[plan.activityIndex]!;
        const visual: LessonActivityVisual = {
          id: `vis_${act.id || plan.activityIndex}_${Date.now()}`,
          caption: plan.caption,
          dataUrl: cropUrl,
          widthPx: dims.widthPx,
          heightPx: dims.heightPx,
          sourcePage: plan.targetAsset.name || `Trang ${plan.targetAsset.taphuanPage}`,
          alt: plan.caption,
          targetStepIndex: plan.stepIndex,
        };
        act.teacherVisuals = [visual];
        continue;
      }

      const fetched = await resolveHighResAssetBuffer(plan.targetAsset, grade);
      const source: Buffer | string | undefined = fetched || plan.targetAsset.dataUrl;
      if (!source) continue;

      const crop = await cropWithinByteBudget(
        source,
        plan.targetBox,
        effectivePad,
        perVisualBudget,
        options.maxWidth ?? CROP_CONFIG.targetMaxWidth,
      );

      if (crop) {
        usedVisualKeys.add(plan.sig);
        const act = updatedActivities[plan.activityIndex]!;
        const visual: LessonActivityVisual = {
          id: `vis_${act.id || plan.activityIndex}_${Date.now()}`,
          caption: plan.caption,
          dataUrl: crop.dataUrl,
          widthPx: crop.width,
          heightPx: crop.height,
          sourcePage: plan.targetAsset.name || "SGK",
          alt: plan.caption,
          targetStepIndex: plan.stepIndex,
        };
        act.teacherVisuals = [visual];
      }
    }

    return updatedActivities;
  } catch (err) {
    console.warn("[sgk-crop] Gắn ảnh SGK bị lỗi nhẹ, an toàn giữ nguyên hoạt động:", err);
    return activities;
  }
}

/**
 * Hàm hậu xử lý tổng dùng chung cho TẤT CẢ 13 môn Tiểu học — gọi DUY NHẤT ở cuối generateLesson
 * (SAU MỌI VÒNG REPAIR & NORMALIZE) để không bao giờ bị ghi đè mất ảnh và bảo đảm an toàn dung lượng Firestore (< 1 MB).
 */
export async function attachSgkCropsToLesson(
  lesson: LessonPlan,
  input: LessonInput,
  options: { lessonType?: string; preferCropUrl?: boolean } = {},
): Promise<LessonPlan> {
  const assets = resolveSgkAssetsForInput(input);
  if (!assets.length) return lesson;

  const gradeNum = parseInt(String(input.grade || "").replace(/\D/g, ""), 10) || 1;
  const baseLessonBytes = Buffer.byteLength(JSON.stringify(lesson), "utf8");
  const periodCount = lesson.periodPlans?.length || 1;
  // Khi có periodPlans, chỉ lưu teacherVisuals 1 lần duy nhất trong periodPlans (không nhân đôi sang lesson.activities!)
  const safeTotalVisualBytes = Math.min(
    MAX_LESSON_VISUALS_TOTAL_BYTES,
    Math.max(0, FIRESTORE_SAFE_LESSON_BYTES - baseLessonBytes),
  );
  if (safeTotalVisualBytes <= 0) {
    return ensureLessonFitsFirestoreLimit(lesson);
  }
  const perPeriodBudget = Math.floor(safeTotalVisualBytes / Math.max(1, periodCount));
  const sharedUsedVisualKeys = new Set<string>();

  if (lesson.periodPlans && lesson.periodPlans.length > 0) {
    const updatedPeriods = [];
    for (const period of lesson.periodPlans) {
      const updatedActivities = await attachSgkCropsToActivities(period.activities || [], assets, {
        subject: input.subject,
        grade: gradeNum,
        lessonType: (period as { lessonType?: string }).lessonType || options.lessonType,
        periodNumber: period.periodNumber,
        totalPeriods: periodCount,
        usedVisualKeys: sharedUsedVisualKeys,
        maxVisualBytes: perPeriodBudget,
        preferCropUrl: options.preferCropUrl,
      });
      updatedPeriods.push({
        ...period,
        activities: updatedActivities,
      });
    }
    const assembled: LessonPlan = {
      ...lesson,
      periodPlans: updatedPeriods,
      activities: updatedPeriods.flatMap((p) =>
        p.activities.map(({ teacherVisuals: _omitDuplicate, ...rest }) => rest),
      ),
    };
    const finalLesson = await ensureLessonFitsFirestoreLimit(assembled);
    const totalVisuals = (finalLesson.periodPlans || []).reduce(
      (sum, p) => sum + (p.activities || []).reduce((s, a) => s + (a.teacherVisuals?.length || 0), 0),
      0,
    );
    console.info("[sgk-crop] Attached SGK visuals", {
      subject: input.subject,
      grade: gradeNum,
      periods: periodCount,
      sourceAssets: assets.length,
      totalVisuals,
      jsonBytes: Buffer.byteLength(JSON.stringify(finalLesson), "utf8"),
    });
    return finalLesson;
  }

  const updatedActivities = await attachSgkCropsToActivities(lesson.activities || [], assets, {
    subject: input.subject,
    grade: gradeNum,
    lessonType: options.lessonType,
    periodNumber: 1,
    totalPeriods: 1,
    usedVisualKeys: sharedUsedVisualKeys,
    maxVisualBytes: safeTotalVisualBytes,
    preferCropUrl: options.preferCropUrl,
  });

  const finalLesson = await ensureLessonFitsFirestoreLimit({
    ...lesson,
    activities: updatedActivities,
  });
  const totalVisuals = (finalLesson.activities || []).reduce((s, a) => s + (a.teacherVisuals?.length || 0), 0);
  console.info("[sgk-crop] Attached SGK visuals", {
    subject: input.subject,
    grade: gradeNum,
    periods: 1,
    sourceAssets: assets.length,
    totalVisuals,
    jsonBytes: Buffer.byteLength(JSON.stringify(finalLesson), "utf8"),
  });
  return finalLesson;
}

/**
 * Lớp bảo vệ cuối trước khi ghi Firestore (giới hạn cứng 1.048.576 bytes):
 * 1) Xóa bản sao trùng lặp teacherVisuals ở lesson.activities khi đã có periodPlans.
 * 2) Nếu toàn bộ giáo án vẫn vượt ngưỡng an toàn (~780 KB JSON ≈ <950 KB protobuf),
 *    tự động co nhẹ kích thước ảnh theo từng nấc để KHÔNG BAO GIỜ lỗi lưu Firestore.
 */
export async function ensureLessonFitsFirestoreLimit(
  lesson: LessonPlan,
  maxJsonBytes = 780_000,
): Promise<LessonPlan> {
  let candidate: LessonPlan = lesson;

  if (candidate.periodPlans?.length && candidate.activities?.some((a) => a.teacherVisuals?.length)) {
    candidate = {
      ...candidate,
      activities: candidate.activities.map(({ teacherVisuals: _dup, ...rest }) => rest),
    };
  }

  if (Buffer.byteLength(JSON.stringify(candidate), "utf8") <= maxJsonBytes) {
    return candidate;
  }

  const steps = [
    { maxWidth: 960, quality: 84 },
    { maxWidth: 720, quality: 78 },
    { maxWidth: 540, quality: 72 },
    { maxWidth: 380, quality: 66 },
  ] as const;

  const reencodeVisuals = async (activities: LessonActivity[], maxWidth: number, quality: number) => {
    const out: LessonActivity[] = [];
    for (const act of activities) {
      if (!act.teacherVisuals?.length) {
        out.push(act);
        continue;
      }
      const nextVisuals: LessonActivityVisual[] = [];
      for (const vis of act.teacherVisuals) {
        const parsed = vis.dataUrl ? parseDataUrlToBuffer(vis.dataUrl) : null;
        if (!parsed) {
          nextVisuals.push(vis);
          continue;
        }
        try {
          const resized = await sharp(parsed.buffer, { limitInputPixels: 60_000_000 })
            .resize({ width: maxWidth, withoutEnlargement: true, kernel: sharp.kernel.lanczos3 })
            .flatten({ background: "#ffffff" })
            .jpeg({ quality, chromaSubsampling: "4:4:4", mozjpeg: true })
            .toBuffer();
          const meta = await sharp(resized).metadata();
          nextVisuals.push({
            ...vis,
            dataUrl: bufferToDataUrl(resized, "image/jpeg"),
            widthPx: meta.width || vis.widthPx,
            heightPx: meta.height || vis.heightPx,
          });
        } catch {
          nextVisuals.push(vis);
        }
      }
      out.push({ ...act, teacherVisuals: nextVisuals });
    }
    return out;
  };

  for (const step of steps) {
    if (candidate.periodPlans?.length) {
      const nextPeriods = [];
      for (const p of candidate.periodPlans) {
        nextPeriods.push({
          ...p,
          activities: await reencodeVisuals(p.activities || [], step.maxWidth, step.quality),
        });
      }
      candidate = { ...candidate, periodPlans: nextPeriods };
    } else if (candidate.activities?.length) {
      candidate = {
        ...candidate,
        activities: await reencodeVisuals(candidate.activities, step.maxWidth, step.quality),
      };
    }

    if (Buffer.byteLength(JSON.stringify(candidate), "utf8") <= maxJsonBytes) {
      return candidate;
    }
  }

  // Fallback cuối cùng: bỏ toàn bộ teacherVisuals để bảo đảm không vượt giới hạn 1 MB của Firestore
  const stripVisuals = (activities: LessonActivity[]) =>
    activities.map(({ teacherVisuals: _omit, ...rest }) => rest);

  candidate = {
    ...candidate,
    ...(candidate.periodPlans?.length
      ? {
          periodPlans: candidate.periodPlans.map((p) => ({
            ...p,
            activities: stripVisuals(p.activities || []),
          })),
        }
      : {}),
    ...(candidate.activities?.length
      ? { activities: stripVisuals(candidate.activities) }
      : {}),
  };

  if (Buffer.byteLength(JSON.stringify(candidate), "utf8") <= maxJsonBytes) {
    return candidate;
  }

  throw new Error("LESSON_TOO_LARGE_FOR_FIRESTORE");
}

/**
 * Hỗ trợ xuất Word (.docx) ở phía Server / Node.js / Kiểm định tự động:
 * Giải mã URL `/api/taphuan/crop?...` thành ảnh JPEG Base64 nhúng trực tiếp vào gói DOCX để 100% mở offline không mất ảnh.
 */
export async function resolveTaphuanCropUrlToDataUrl(cropUrl: string): Promise<string | null> {
  if (!cropUrl || !cropUrl.startsWith("/api/taphuan/crop?")) return null;
  try {
    const parsedUrl = new URL(cropUrl, "http://localhost");
    const bookKey = (parsedUrl.searchParams.get("bookKey") || "").trim();
    const page = Number.parseInt(parsedUrl.searchParams.get("page") || "", 10);
    const boxParts = (parsedUrl.searchParams.get("box") || "")
      .split(",")
      .map((s) => Number.parseFloat(s.trim()));
    if (!bookKey || !Number.isFinite(page) || page < 1 || boxParts.length !== 4 || boxParts.some((n) => !Number.isFinite(n))) {
      return null;
    }
    const pad = Math.max(0, Math.min(0.25, Number.parseFloat(parsedUrl.searchParams.get("pad") || "0.06") || 0.06));
    const maxWidth = Math.max(320, Math.min(1800, Number.parseInt(parsedUrl.searchParams.get("mw") || "1280", 10) || 1280));
    const asset: UploadedAsset = {
      id: `docx-crop-${bookKey}-p${page}`,
      name: `${bookKey}-trang-${page}.jpg`,
      type: "image",
      taphuanBookKey: bookKey,
      taphuanPage: page,
    };
    const highRes = await resolveHighResAssetBuffer(asset);
    if (!highRes) return null;
    const cropped = await cropImageWithPadding(
      highRes,
      { ymin: boxParts[0]!, xmin: boxParts[1]!, ymax: boxParts[2]!, xmax: boxParts[3]! },
      { paddingPercent: pad, maxWidth, quality: 90, format: "jpeg" },
    );
    return cropped?.dataUrl || null;
  } catch {
    return null;
  }
}

if (typeof globalThis !== "undefined") {
  (globalThis as unknown as { __eduplanResolveCropUrl?: (url: string) => Promise<string | null> }).__eduplanResolveCropUrl =
    resolveTaphuanCropUrlToDataUrl;
}
