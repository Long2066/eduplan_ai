"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { TaphuanLessonEntry } from "@/lib/taphuan-lesson-index";
import type { TaphuanTextbook } from "@/lib/taphuan-catalog";

type LessonsApiBook = {
  key: string;
  title: string;
  grade: string;
  subject: string;
  volume?: string;
  sgvTitle?: string;
  hasSgv: boolean;
  sgkTotalPages: number;
  sgvTotalPages: number;
  lessonCount: number;
};

type LessonsApiResponse = {
  books: LessonsApiBook[];
  lessons: TaphuanLessonEntry[];
  error?: string;
};

export type SelectedLessonAutoLoadPayload = {
  lesson: TaphuanLessonEntry;
  volume?: string;
  files: File[];
};

type TaphuanLessonSelectorProps = {
  grade: string;
  subject: string;
  bookVolume: string;
  selectedLessonId?: string;
  useTeacherGuide?: boolean;
  uploadedCount: number;
  isBusy: boolean;
  currentBook: TaphuanTextbook | null;
  onBookVolumeChange: (volume: string) => void;
  onToggleTeacherGuide: (enabled: boolean) => void;
  onSelectLessonStart?: (lesson: TaphuanLessonEntry, volume?: string) => void;
  onLessonAutoLoaded: (payload: SelectedLessonAutoLoadPayload) => Promise<void>;
  onAutoLoadingChange?: (loading: boolean) => void;
  onOpenManualPicker: () => void;
  onUploadFromDevice: (files: FileList) => void;
};

function normalizeSearch(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim();
}

export function TaphuanLessonSelector({
  grade,
  subject,
  bookVolume,
  selectedLessonId,
  useTeacherGuide,
  uploadedCount,
  isBusy,
  currentBook,
  onBookVolumeChange,
  onToggleTeacherGuide,
  onSelectLessonStart,
  onLessonAutoLoaded,
  onAutoLoadingChange,
  onOpenManualPicker,
  onUploadFromDevice,
}: TaphuanLessonSelectorProps) {
  const [books, setBooks] = useState<LessonsApiBook[]>([]);
  const [lessons, setLessons] = useState<TaphuanLessonEntry[]>([]);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeVolumeTab, setActiveVolumeTab] = useState<string>("all");

  const [loadingLessonId, setLoadingLessonId] = useState<string | null>(null);
  const [loadingProgressText, setLoadingProgressText] = useState("");
  const [autoLoadError, setAutoLoadError] = useState("");
  const [lastLoadedLessonId, setLastLoadedLessonId] = useState<string | null>(null);

  useEffect(() => {
    onAutoLoadingChange?.(Boolean(loadingLessonId));
  }, [loadingLessonId, onAutoLoadingChange]);

  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const autoHydratedLessonIdRef = useRef<string | null>(null);

  // Sync volume tab with form's bookVolume when explicitly chosen
  useEffect(() => {
    if (bookVolume === "Tập một" || bookVolume === "Tập hai") {
      setActiveVolumeTab(bookVolume);
    } else {
      setActiveVolumeTab("all");
    }
  }, [bookVolume]);

  // Auto-load full lesson list whenever grade & subject change
  useEffect(() => {
    setSearchQuery("");
    setAutoLoadError("");
    setCatalogError("");
    if (!grade || !subject) {
      setBooks([]);
      setLessons([]);
      return;
    }

    const controller = new AbortController();
    setIsLoadingCatalog(true);

    const params = new URLSearchParams({ grade, subject });
    fetch(`/api/taphuan/lessons?${params.toString()}`, {
      signal: controller.signal,
      cache: "force-cache",
    })
      .then(async (res) => {
        const data = (await res.json()) as LessonsApiResponse;
        if (!res.ok) throw new Error(data.error || "Không thể tải danh mục bài học.");
        setBooks(data.books || []);
        setLessons(data.lessons || []);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setCatalogError(err instanceof Error ? err.message : "Không thể tải danh mục bài học.");
        setBooks([]);
        setLessons([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingCatalog(false);
        }
      });

    return () => controller.abort();
  }, [grade, subject]);

  // Cancel any pending page download on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const bookMap = useMemo(() => {
    const map = new Map<string, LessonsApiBook>();
    for (const b of books) map.set(b.key, b);
    return map;
  }, [books]);

  const hasMultipleVolumes = books.length > 1 && books.some((b) => Boolean(b.volume));

  const filteredLessons = useMemo(() => {
    const queryNorm = normalizeSearch(searchQuery);
    return lessons.filter((lesson) => {
      if (hasMultipleVolumes && activeVolumeTab !== "all") {
        const book = bookMap.get(lesson.bookKey);
        if (book?.volume && book.volume !== activeVolumeTab) return false;
      }
      if (!queryNorm) return true;
      const haystack = normalizeSearch(`${lesson.title} ${lesson.topic || ""} ${lesson.lessonNumber ?? ""}`);
      return haystack.includes(queryNorm);
    });
  }, [lessons, searchQuery, hasMultipleVolumes, activeVolumeTab, bookMap]);

  const groupedLessons = useMemo(() => {
    const groups: Array<{ key: string; label: string; volume?: string; items: TaphuanLessonEntry[] }> = [];
    const indexMap = new Map<string, number>();

    for (const lesson of filteredLessons) {
      const book = bookMap.get(lesson.bookKey);
      const volumePrefix = hasMultipleVolumes && activeVolumeTab === "all" && book?.volume ? `${book.volume} · ` : "";
      const topicLabel = lesson.topic?.trim() || "Danh mục bài học";
      const groupKey = `${lesson.bookKey}::${topicLabel}`;
      const existingIdx = indexMap.get(groupKey);
      if (existingIdx !== undefined) {
        groups[existingIdx]!.items.push(lesson);
      } else {
        indexMap.set(groupKey, groups.length);
        groups.push({
          key: groupKey,
          label: `${volumePrefix}${topicLabel}`,
          volume: book?.volume,
          items: [lesson],
        });
      }
    }
    return groups;
  }, [filteredLessons, bookMap, hasMultipleVolumes, activeVolumeTab]);

  const selectedLesson = useMemo(
    () => lessons.find((item) => item.id === selectedLessonId) || null,
    [lessons, selectedLessonId],
  );

  // Tự động nạp lại ảnh SGK nếu bản nháp khôi phục từ localStorage vẫn nhớ selectedLessonId nhưng uploadedAssets bị trống
  useEffect(() => {
    if (!selectedLesson) {
      autoHydratedLessonIdRef.current = null;
      return;
    }
    if (uploadedCount > 0) {
      autoHydratedLessonIdRef.current = selectedLesson.id;
      return;
    }
    if (isBusy || loadingLessonId || autoLoadError) return;
    if (autoHydratedLessonIdRef.current === selectedLesson.id) return;
    autoHydratedLessonIdRef.current = selectedLesson.id;
    void handleSelectLesson(selectedLesson);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLesson, uploadedCount, isBusy, loadingLessonId, autoLoadError]);

  async function handleSelectLesson(lesson: TaphuanLessonEntry) {
    if (isBusy) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const book = bookMap.get(lesson.bookKey);
    setAutoLoadError("");
    setLoadingLessonId(lesson.id);
    onSelectLessonStart?.(lesson, book?.volume);

    const pagesToFetch = lesson.sgkPages.slice(0, 10);
    if (!pagesToFetch.length) {
      setLoadingLessonId(null);
      setAutoLoadError("Bài học này chưa có danh sách trang SGK tự động. Bạn có thể chọn trang thủ công bên dưới.");
      return;
    }

    setLoadingProgressText(`Đang tự động nạp ${pagesToFetch.length} trang SGK...`);

    try {
      let completed = 0;
      const files = await Promise.all(
        pagesToFetch.map(async (pageNum) => {
          const res = await fetch(
            `/api/taphuan/page-image?bookKey=${encodeURIComponent(lesson.bookKey)}&page=${pageNum}`,
            { signal: controller.signal },
          );
          if (!res.ok) {
            throw new Error(`Không tải được trang ${pageNum} SGK (HTTP ${res.status}).`);
          }
          const blob = await res.blob();
          completed += 1;
          if (!controller.signal.aborted) {
            setLoadingProgressText(`Đang tự động nạp trang SGK (${completed}/${pagesToFetch.length})...`);
          }
          const fileName = `${lesson.bookKey}-trang-${pageNum}.jpg`;
          const file = new File([blob], fileName, { type: blob.type || "image/jpeg" });
          Object.assign(file, { taphuanBookKey: lesson.bookKey, taphuanPage: pageNum });
          return file;
        }),
      );

      if (controller.signal.aborted) return;

      setLoadingProgressText("Đang tối ưu ảnh SGK cho AI...");
      await onLessonAutoLoaded({
        lesson,
        volume: book?.volume,
        files,
      });

      if (!controller.signal.aborted) {
        setLastLoadedLessonId(lesson.id);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setAutoLoadError(
        error instanceof Error
          ? `${error.message} Bạn có thể thử lại hoặc bấm "Đổi trang SGK thủ công".`
          : "Không thể nạp tự động trang SGK. Vui lòng thử lại.",
      );
    } finally {
      if (!controller.signal.aborted) {
        setLoadingLessonId(null);
        setLoadingProgressText("");
      }
    }
  }

  function handleVolumeTabClick(vol: string) {
    setActiveVolumeTab(vol);
    onBookVolumeChange(vol === "all" ? "auto" : vol);
  }

  if (!grade || !subject) {
    return (
      <div className="rounded-xl bg-slate-50/80 px-4 py-5 text-center ring-1 ring-slate-900/5">
        <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
          <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
          </svg>
        </div>
        <p className="mt-2 text-xs font-semibold text-slate-700">
          Chọn Lớp và Môn học để hiện danh sách bài
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {/* Main Lesson Browser Card */}
      <div className="overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ring-slate-900/10">
        {/* Header + Volume Tabs */}
        <div className="bg-gradient-to-br from-brand-50/70 via-white to-slate-50/60 px-3.5 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-brand-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                Danh mục bài học
              </span>
              <span className="truncate text-xs font-semibold text-slate-700">
                {grade} · {subject}
              </span>
            </div>
            {lessons.length > 0 && (
              <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-700 shadow-2xs ring-1 ring-slate-900/10 tabular-nums">
                {filteredLessons.length}/{lessons.length} bài
              </span>
            )}
          </div>

          {/* Volume Segmented Control for 2-volume subjects */}
          {hasMultipleVolumes && (
            <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-xl bg-slate-100/90 p-1">
              {[
                { id: "all", label: "Tất cả" },
                { id: "Tập một", label: "Tập một" },
                { id: "Tập hai", label: "Tập hai" },
              ].map((tab) => {
                const isActive = activeVolumeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleVolumeTabClick(tab.id)}
                    className={`min-h-[36px] rounded-lg px-2 py-1 text-xs font-semibold transition-all ${
                      isActive
                        ? "bg-white text-brand-700 shadow-xs ring-1 ring-slate-900/5"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Instant Search Input */}
          <div className="relative mt-2.5">
            <svg
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 1010.5 18a7.5 7.5 0 006.15-3.35z" />
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm nhanh theo số bài hoặc tên bài..."
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-xs text-slate-800 placeholder:text-slate-400 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        </div>

        {/* Auto-load progress bar */}
        {loadingLessonId && (
          <div className="flex items-center gap-2.5 border-y border-brand-100 bg-brand-50/70 px-4 py-2.5 text-xs font-semibold text-brand-700">
            <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-brand-300 border-t-brand-600" />
            <span className="min-w-0 truncate">{loadingProgressText || "Đang tự động nạp trang SGK..."}</span>
          </div>
        )}

        {/* Active selected lesson confirmation banner */}
        {!loadingLessonId && selectedLesson && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-y border-emerald-200/70 bg-emerald-50/70 px-4 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-emerald-900">
                ✓ Đã chọn: {selectedLesson.title}
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-emerald-700 tabular-nums">
                Đã nạp {selectedLesson.sgkPages.length} trang SGK
                {selectedLesson.sgvPages.length > 0 && useTeacherGuide
                  ? " · Tự động đối chiếu SGV"
                  : ""}
              </p>
            </div>
            {lastLoadedLessonId === selectedLesson.id && uploadedCount > 0 && (
              <span className="shrink-0 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                Sẵn sàng
              </span>
            )}
          </div>
        )}

        {/* Error notice with retry */}
        {(catalogError || autoLoadError) && (
          <div className="flex items-start justify-between gap-2 border-b border-red-100 bg-red-50/80 px-4 py-2.5 text-xs text-red-700">
            <p className="leading-relaxed">{autoLoadError || catalogError}</p>
            {autoLoadError && selectedLesson && (
              <button
                type="button"
                onClick={() => void handleSelectLesson(selectedLesson)}
                className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-red-700 ring-1 ring-red-200 transition hover:bg-red-50"
              >
                Thử lại
              </button>
            )}
          </div>
        )}

        {/* Lesson List Body */}
        <div className="max-h-72 overflow-y-auto bg-slate-50/40 px-2.5 pb-2.5">
          {isLoadingCatalog ? (
            <div className="space-y-2 pt-2.5" aria-label="Đang tải danh sách bài học">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-11 animate-pulse rounded-xl bg-slate-200/70" />
              ))}
            </div>
          ) : groupedLessons.length > 0 ? (
            <div>
              {groupedLessons.map((group, groupIndex) => (
                <div key={group.key} className={groupIndex > 0 ? "mt-2" : ""}>
                  <div className="sticky top-0 z-10 -mx-2.5 mb-1.5 flex items-center justify-between border-y border-slate-200/60 bg-slate-100/95 px-3 py-1.5 backdrop-blur-sm">
                    <span className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-600">
                      {group.label}
                    </span>
                    <span className="ml-2 shrink-0 text-[10px] font-semibold text-slate-400 tabular-nums">
                      {group.items.length} bài
                    </span>
                  </div>
                  <div className="space-y-1">
                    {group.items.map((lesson) => {
                      const isSelected = selectedLessonId === lesson.id;
                      const isThisLoading = loadingLessonId === lesson.id;
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          disabled={isBusy || Boolean(loadingLessonId && !isThisLoading)}
                          onClick={() => void handleSelectLesson(lesson)}
                          className={`group flex min-h-[44px] w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left transition-all active:scale-[0.99] disabled:opacity-55 ${
                            isSelected
                              ? "bg-brand-50 text-brand-900 shadow-xs ring-1 ring-brand-500/50"
                              : "bg-white text-slate-800 hover:bg-brand-50/40 hover:ring-1 hover:ring-brand-200 ring-1 ring-slate-900/5"
                          }`}
                        >
                          <p className={`min-w-0 flex-1 text-xs leading-snug ${isSelected ? "font-bold text-brand-900" : "font-semibold text-slate-800 group-hover:text-brand-800"}`}>
                            {lesson.title}
                          </p>
                          <div className="shrink-0">
                            {isThisLoading ? (
                              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-brand-300 border-t-brand-600" />
                            ) : isSelected ? (
                              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-white">
                                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                </svg>
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold text-brand-600 opacity-0 transition group-hover:opacity-100">
                                Chọn →
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center px-4 py-8 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 1010.5 18a7.5 7.5 0 006.15-3.35z" />
                </svg>
              </div>
              <p className="mt-2 text-xs font-semibold text-slate-700">
                {searchQuery ? `Không tìm thấy bài nào khớp "${searchQuery}"` : "Chưa có mục lục tự động cho môn này"}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {searchQuery
                  ? "Thử từ khóa ngắn hơn hoặc xóa bộ lọc tìm kiếm."
                  : "Bạn có thể bấm chọn trang SGK thủ công bên dưới."}
              </p>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="mt-3 min-h-[38px] rounded-xl bg-white px-3.5 py-1.5 text-xs font-semibold text-brand-700 ring-1 ring-brand-200 transition hover:bg-brand-50"
                >
                  Xóa từ khóa
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer: Secondary/Ghost Manual Actions */}
        <div className="border-t border-slate-100 bg-white px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {currentBook && (
              <button
                type="button"
                onClick={onOpenManualPicker}
                disabled={uploadedCount >= 10 || isBusy || Boolean(loadingLessonId)}
                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-100 hover:text-slate-900 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <svg className="h-3.5 w-3.5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
                </svg>
                <span>Đổi trang thủ công</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadedCount >= 10 || isBusy || Boolean(loadingLessonId)}
              className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
              </svg>
              <span>Tải ảnh từ máy</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,.jpg,.jpeg,.jfif,.png"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  onUploadFromDevice(e.target.files);
                }
                e.target.value = "";
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
