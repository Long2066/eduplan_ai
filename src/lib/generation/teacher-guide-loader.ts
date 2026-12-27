import "server-only";
import sharp from "sharp";
import { getTaphuanBookByKey } from "@/lib/taphuan-catalog";
import { findMatchingLessonEntry, type TaphuanLessonEntry } from "@/lib/taphuan-lesson-index";
import { fetchTaphuanPageBuffer, fetchTaphuanReaderPages } from "@/lib/taphuan-reader";
import { runOpenAiOcrAsset } from "@/lib/generation/ocr";
import { readCachedCatalogOcrText } from "@/lib/vietnamese-source-inventory-store";
import type { SubscriptionPlan } from "@/lib/model-strategy";
import type { LessonInput, UploadedAsset } from "@/types/lesson";

export type LoadedTeacherGuideContext = {
  lessonId: string;
  bookKey: string;
  sgvTitle: string;
  sgvPages: number[];
  text: string;
  cacheHitCount: number;
  cacheMissCount: number;
};

const MAX_SGV_PAGES_PER_LESSON = 5;
const MAX_SGV_TEXT_CHARS = 9500;
const MAX_SGV_TOTAL_WAIT_MS = 38_000;
const PER_SGV_PAGE_TIMEOUT_MS = 28_000;

async function buildSgvUploadedAsset(
  bookKey: string,
  sgvTitle: string,
  pageNumber: number,
  pageUrl: string,
  order: number,
  signal?: AbortSignal,
): Promise<UploadedAsset> {
  signal?.throwIfAborted();
  const { buffer } = await fetchTaphuanPageBuffer(pageUrl, signal);
  signal?.throwIfAborted();
  const optimized = await sharp(buffer)
    .resize({ width: 1280, withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer();

  return {
    id: `sgv-${bookKey}-p${pageNumber}`,
    name: `${sgvTitle} - Trang ${pageNumber}.jpg`,
    type: "image",
    order,
    mimeType: "image/jpeg",
    dataUrl: `data:image/jpeg;base64,${optimized.toString("base64")}`,
    taphuanBookKey: bookKey,
    taphuanPage: pageNumber,
  };
}

/**
 * Tự động tải và OCR các trang Sách giáo viên (SGV) tương ứng với bài học đã chọn.
 * Kết quả OCR từng trang SGV được lưu cache qua Firestore (lessonOcrCache) nên các lần sau gần như 0 ms.
 * Tuyệt đối không chặn luồng tạo giáo án nếu cổng taphuan.nxbgd.vn tạm thời lỗi.
 */
export async function loadTeacherGuideContextForLesson(
  input: LessonInput,
  plan: SubscriptionPlan = "free",
): Promise<LoadedTeacherGuideContext | null> {
  if (!input.useTeacherGuide) {
    return null;
  }

  // If teacherGuideContext was already pre-hydrated, reuse directly
  if (input.teacherGuideContext?.trim()) {
    const matched = findMatchingLessonEntry(input);
    return {
      lessonId: matched?.id || input.selectedLessonId || "",
      bookKey: matched?.bookKey || "",
      sgvTitle: `SGV ${input.subject} ${input.grade}`,
      sgvPages: matched?.sgvPages || [],
      text: input.teacherGuideContext.trim().slice(0, MAX_SGV_TEXT_CHARS),
      cacheHitCount: matched?.sgvPages?.length || 1,
      cacheMissCount: 0,
    };
  }

  const lesson: TaphuanLessonEntry | null = findMatchingLessonEntry(input);
  if (!lesson || !lesson.sgvPages?.length) {
    return null;
  }

  const book = getTaphuanBookByKey(lesson.bookKey);
  if (!book?.sgvReaderUrl) {
    return null;
  }

  const deadlineAt = Date.now() + MAX_SGV_TOTAL_WAIT_MS;
  const sgvController = new AbortController();
  const overallTimer = setTimeout(() => {
    sgvController.abort(new Error("SGV_TIMEOUT"));
  }, MAX_SGV_TOTAL_WAIT_MS);

  async function withinBudget<T>(task: Promise<T>): Promise<T> {
    const ms = deadlineAt - Date.now();
    if (ms <= 0 || sgvController.signal.aborted) {
      throw new Error("SGV_TIMEOUT");
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        task,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("SGV_TIMEOUT")), ms);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  try {
    const requestedPages = lesson.sgvPages
      .filter((p) => Number.isInteger(p) && p >= 1)
      .slice(0, MAX_SGV_PAGES_PER_LESSON);
    if (!requestedPages.length) return null;

    const sgvTitle = book.sgvTitle || `SGV ${book.subject} ${book.grade}`;

    // Fast path: kiểm tra cache dùng chung (bookKey + page + sgv) trên Firestore trước để tránh tải ảnh từ taphuan
    const cachedByPage = new Map<number, string>();
    if (process.env.LESSON_SOURCE_CACHE_ENABLED !== "false") {
      await Promise.all(
        requestedPages.map(async (pageNumber) => {
          try {
            const cached = await readCachedCatalogOcrText(book.key, pageNumber, "sgv");
            if (cached) cachedByPage.set(pageNumber, cached);
          } catch {
            // Bỏ qua lỗi đọc cache, tải trang bình thường
          }
        }),
      );
    }

    const missingPages = requestedPages.filter((p) => !cachedByPage.has(p));
    const newlyOcrByPage = new Map<number, { text: string; cacheHit: boolean }>();

    if (missingPages.length > 0) {
      const allSgvUrls = await withinBudget(
        fetchTaphuanReaderPages(book.sgvReaderUrl, sgvController.signal),
      );
      const validMissingPages = missingPages.filter((p) => p <= allSgvUrls.length);

      if (validMissingPages.length > 0) {
        const settled = await withinBudget(
          Promise.allSettled(
            validMissingPages.map((pageNumber, idx) =>
              buildSgvUploadedAsset(
                book.key,
                sgvTitle,
                pageNumber,
                allSgvUrls[pageNumber - 1]!,
                idx + 1,
                sgvController.signal,
              ),
            ),
          ),
        );

        const sgvAssets = settled.flatMap((result, idx) => {
          if (result.status === "fulfilled") return [result.value];
          console.warn(
            `[teacher-guide-loader] Bỏ qua trang SGV ${validMissingPages[idx]} do lỗi tải ảnh:`,
            result.reason instanceof Error ? result.reason.message : result.reason,
          );
          return [];
        });

        if (sgvAssets.length > 0) {
          const ocrResults: Array<Awaited<ReturnType<typeof runOpenAiOcrAsset>> | null> = new Array(sgvAssets.length).fill(null);
          const maxSgvConcurrency = 3;
          let nextSgvIdx = 0;

          const workerPromise = Promise.all(
            Array.from({ length: Math.min(maxSgvConcurrency, sgvAssets.length) }, async () => {
              while (!sgvController.signal.aborted) {
                const remainingBudgetMs = deadlineAt - Date.now();
                if (remainingBudgetMs < 3_000) break;
                const idx = nextSgvIdx;
                nextSgvIdx += 1;
                if (idx >= sgvAssets.length) break;
                try {
                  ocrResults[idx] = await runOpenAiOcrAsset(sgvAssets[idx]!, idx, sgvAssets.length, plan, {
                    requestTimeoutMs: Math.min(PER_SGV_PAGE_TIMEOUT_MS, remainingBudgetMs),
                    signal: sgvController.signal,
                  });
                } catch (pageErr) {
                  if (!sgvController.signal.aborted) {
                    console.warn(
                      `[teacher-guide-loader] Bỏ qua trang SGV ${sgvAssets[idx]?.taphuanPage} do quá thời gian/lỗi tạm thời:`,
                      pageErr instanceof Error ? pageErr.message : pageErr,
                    );
                  }
                }
              }
            }),
          );

          let budgetTimer: ReturnType<typeof setTimeout> | undefined;
          await Promise.race([
            workerPromise,
            new Promise<void>((resolve) => {
              budgetTimer = setTimeout(() => {
                sgvController.abort(new Error("SGV_TIMEOUT"));
                resolve();
              }, Math.max(0, deadlineAt - Date.now()));
            }),
          ]).finally(() => {
            if (budgetTimer) clearTimeout(budgetTimer);
          });

          ocrResults.forEach((res, idx) => {
            const page = sgvAssets[idx]?.taphuanPage;
            if (res && page) {
              newlyOcrByPage.set(page, { text: res.text, cacheHit: res.cacheHit });
            }
          });
        }
      }
    }

    const completedEntries = requestedPages.flatMap((page) => {
      const fromCache = cachedByPage.get(page);
      if (fromCache) return [{ page, text: fromCache, cacheHit: true }];
      const fresh = newlyOcrByPage.get(page);
      if (fresh) return [{ page, text: fresh.text, cacheHit: fresh.cacheHit }];
      return [];
    });

    const combinedText = completedEntries
      .map(({ text, page }) => {
        const clean = text.trim();
        return clean ? `[SGV Trang ${page}]\n${clean}` : "";
      })
      .filter(Boolean)
      .join("\n\n")
      .slice(0, MAX_SGV_TEXT_CHARS);

    if (!combinedText) return null;

    return {
      lessonId: lesson.id,
      bookKey: book.key,
      sgvTitle,
      sgvPages: completedEntries.map((e) => e.page),
      text: combinedText,
      cacheHitCount: completedEntries.filter((e) => e.cacheHit).length,
      cacheMissCount: completedEntries.filter((e) => !e.cacheHit).length,
    };
  } catch (error) {
    console.warn(
      "[teacher-guide-loader] Không thể tải tự động trang SGV, dùng chỉ dẫn SGV mặc định:",
      error instanceof Error ? error.message : error,
    );
    return null;
  } finally {
    clearTimeout(overallTimer);
    if (!sgvController.signal.aborted) {
      sgvController.abort();
    }
  }
}
