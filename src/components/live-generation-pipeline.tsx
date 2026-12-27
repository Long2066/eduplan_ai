"use client";

import { useEffect, useMemo, useState } from "react";
import { assetPreviewUrl } from "@/lib/client-image-processing";
import type { LiveGenerationProgressEvent, LiveGenerationStageId } from "@/lib/generation/live-progress";
import type { LessonInput, UploadedAsset } from "@/types/lesson";

type LiveGenerationPipelineProps = {
  progress: LiveGenerationProgressEvent | null;
  history: Array<LiveGenerationProgressEvent & { elapsedSeconds: number }>;
  input?: Partial<LessonInput>;
  uploadedAssets?: UploadedAsset[];
  useTeacherGuide?: boolean;
  onCancel?: () => void;
  isCancelling?: boolean;
  stagedNote?: string;
};

type StationDef = {
  id: number;
  code: string;
  title: string;
  subtitle: string;
};

const STAGE_TO_STATION: Record<LiveGenerationStageId, number> = {
  ocr: 0,
  sgv: 1,
  blueprint: 2,
  draft: 3,
  audit: 4,
  repair: 4,
  save: 4,
  completed: 5,
};

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function subjectFeatureTag(subject?: string, grade?: string): string {
  const s = (subject || "").trim();
  const g = (grade || "").trim();
  if (/tiếng việt/i.test(s) && /1/.test(g)) return "Âm vần & Mẫu chữ 5 ô li";
  if (/tiếng việt/i.test(s)) return "Mạch đọc – viết – nói nghe";
  if (/toán/i.test(s)) return "Công thức Toán chuẩn Word";
  if (/tự nhiên và xã hội|khoa học/i.test(s)) return "Khám phá & Thực hành";
  if (/lịch sử và địa lí/i.test(s)) return "Tư liệu & Lược đồ";
  if (/tin học|công nghệ/i.test(s)) return "Thực hành & Sản phẩm số";
  if (/đạo đức|hoạt động trải nghiệm/i.test(s)) return "Tình huống & Trải nghiệm";
  return "Chuẩn CV 2345 · GDPT 2018";
}

export function LiveGenerationPipeline({
  progress,
  history,
  input,
  uploadedAssets = [],
  useTeacherGuide = true,
  onCancel,
  isCancelling = false,
  stagedNote,
}: LiveGenerationPipelineProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [scanPageIndex, setScanPageIndex] = useState(0);

  useEffect(() => {
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (uploadedAssets.length <= 1) return;
    const interval = window.setInterval(() => {
      setScanPageIndex((prev) => (prev + 1) % uploadedAssets.length);
    }, 2800);
    return () => window.clearInterval(interval);
  }, [uploadedAssets.length]);

  const activeStage: LiveGenerationStageId = progress?.stage || "ocr";
  const activeStation = STAGE_TO_STATION[activeStage] ?? 0;

  // Smooth subtle micro-creep inside current stage without jumping ahead of real backend progress
  const targetPercent = progress?.percent ?? 6;
  const maxCreepPercent = Math.min(98, targetPercent + 3);
  const displayedPercent = useMemo(() => {
    if (activeStage === "completed") return 100;
    const bonus = Math.min(maxCreepPercent - targetPercent, Math.floor((elapsedSeconds % 24) * 0.15));
    return Math.min(99, Math.max(targetPercent, targetPercent + bonus));
  }, [activeStage, elapsedSeconds, maxCreepPercent, targetPercent]);

  const subject = progress?.subject || input?.subject || "Tiểu học";
  const grade = input?.grade || "";
  const lessonTitle = progress?.lessonTitle || input?.lessonTitle || "Kế hoạch bài dạy chuẩn CV 2345";
  const totalPeriods = progress?.totalPeriods || input?.periods || 1;
  const duration = input?.duration || 35;

  const stations: StationDef[] = useMemo(
    () => [
      {
        id: 0,
        code: "01",
        title: "Quét OCR SGK",
        subtitle: uploadedAssets.length > 0 ? `${uploadedAssets.length} trang ảnh gốc` : "Chuẩn hóa ngữ liệu",
      },
      {
        id: 1,
        code: "02",
        title: useTeacherGuide ? "Đối chiếu SGV" : "Khóa ngữ liệu",
        subtitle: useTeacherGuide ? "Mục tiêu & gợi ý tổ chức" : "Bám sát trang SGK",
      },
      {
        id: 2,
        code: "03",
        title: "Tiến trình CV 2345",
        subtitle: `${totalPeriods} tiết × ${duration} phút`,
      },
      {
        id: 3,
        code: "04",
        title: "Soạn bảng GV–HS",
        subtitle:
          progress?.periodNumber && totalPeriods > 1
            ? `Đang viết Tiết ${progress.periodNumber}/${totalPeriods}`
            : "4 pha · đối thoại 1:1",
      },
      {
        id: 4,
        code: "05",
        title: "Hậu kiểm & Tối ưu",
        subtitle:
          activeStage === "repair"
            ? "Đang tự sửa lỗi cục bộ"
            : activeStage === "save"
              ? "Đóng gói bản in A4"
              : "236 quy tắc sư phạm",
      },
    ],
    [activeStage, duration, progress?.periodNumber, totalPeriods, uploadedAssets.length, useTeacherGuide],
  );

  const safeScanIdx = Math.min(scanPageIndex, Math.max(0, uploadedAssets.length - 1));
  const activeScanAsset = uploadedAssets[safeScanIdx];
  const activeScanUrl = activeScanAsset ? assetPreviewUrl(activeScanAsset) : "";
  const isScanningBook = activeStation <= 2;

  const recentLogs = history.slice(-4).reverse();

  return (
    <section
      className="flex h-full min-h-[480px] flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/10"
      aria-live="polite"
      aria-label="Tiến trình AI đang soạn Kế hoạch bài dạy"
    >
      {/* ── TOP HEADER: LIVE STATUS + CLOCK + PERCENT ── */}
      <div className="shrink-0 border-b border-slate-100 bg-gradient-to-r from-slate-50/90 via-white to-blue-50/50 px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-xs">
                <span className="h-1.5 w-1.5 animate-ping rounded-full bg-sky-200" />
                <span>AI đang xử lý trực tiếp</span>
              </span>
              {grade ? (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                  {grade} · {subject}
                </span>
              ) : null}
              <span className="hidden sm:inline-flex rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                {subjectFeatureTag(subject, grade)}
              </span>
              {progress?.periodNumber && totalPeriods > 1 ? (
                <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                  Tiết {progress.periodNumber}/{totalPeriods}
                </span>
              ) : null}
              {progress?.phaseLabel ? (
                <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
                  {progress.phaseLabel}
                </span>
              ) : null}
              {input?.enableDigitalCompetency ? (
                <span className="hidden md:inline-flex rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                  Năng lực số TT 02/2025
                </span>
              ) : null}
            </div>

            <h2 className="mt-1.5 truncate text-sm sm:text-[15px] font-extrabold tracking-tight text-slate-900">
              {progress?.label || "Đang khởi động quy trình soạn Kế hoạch bài dạy..."}
            </h2>
            <p className="mt-0.5 truncate text-xs text-slate-600">
              {progress?.detail || `Đang chuẩn bị ngữ liệu cho bài ${lessonTitle}...`}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Thời gian</p>
              <p className="font-mono text-sm font-bold text-slate-700 tabular-nums">
                {formatClock(elapsedSeconds)}
              </p>
            </div>
            <div className="h-8 w-px bg-slate-200" />
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Tiến độ</p>
              <p className="font-mono text-lg font-extrabold text-blue-600 tabular-nums">
                {displayedPercent}%
              </p>
            </div>
            {onCancel ? (
              <>
                <div className="hidden sm:block h-8 w-px bg-slate-200" />
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={onCancel}
                  className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:bg-red-50 hover:text-red-700 hover:ring-red-200 disabled:opacity-50"
                >
                  {isCancelling ? "Đang hủy..." : "Hủy yêu cầu"}
                </button>
              </>
            ) : null}
          </div>
        </div>

        {/* Continuous Shimmer Progress Bar */}
        <div className="relative mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="relative h-full rounded-full bg-gradient-to-r from-blue-600 via-sky-500 to-blue-600 transition-all duration-700 ease-out"
            style={{ width: `${displayedPercent}%` }}
          >
            <span className="eduplan-bar-shimmer absolute inset-0" />
          </div>
        </div>

        {/* 5-STATION LIVE PIPELINE STEPPER */}
        <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {stations.map((station) => {
            const isDone = activeStation > station.id;
            const isCurrent = activeStation === station.id;
            return (
              <div
                key={station.id}
                className={`relative overflow-hidden rounded-xl px-2.5 py-2 transition-all duration-300 ${
                  isCurrent
                    ? "bg-white shadow-sm ring-2 ring-blue-600"
                    : isDone
                      ? "bg-emerald-50/70 ring-1 ring-emerald-200/80"
                      : "bg-slate-50/80 ring-1 ring-slate-900/5"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`font-mono text-[10px] font-extrabold tabular-nums ${
                      isCurrent
                        ? "text-blue-600"
                        : isDone
                          ? "text-emerald-700"
                          : "text-slate-400"
                    }`}
                  >
                    BƯỚC {station.code}
                  </span>
                  {isDone ? (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-white">
                      <svg className="h-2.5 w-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    </span>
                  ) : isCurrent ? (
                    <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600" />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-slate-300" />
                  )}
                </div>
                <p
                  className={`mt-1 truncate text-xs leading-tight ${
                    isCurrent
                      ? "font-bold text-slate-900"
                      : isDone
                        ? "font-semibold text-emerald-900"
                        : "font-medium text-slate-500"
                  }`}
                >
                  {station.title}
                </p>
                <p className="mt-0.5 truncate text-[10.5px] text-slate-500">{station.subtitle}</p>
                {isCurrent ? (
                  <span className="eduplan-station-beam absolute inset-x-0 bottom-0 h-[2.5px] bg-blue-600" />
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── BODY: LEFT LIVE SGK SCANNER + LOGS  |  RIGHT PROGRESSIVE A4 BUILDER ── */}
      <div className="min-h-0 flex-1 overflow-y-auto bg-[#F8FAFC] p-4 sm:p-5">
        <div className="mx-auto grid max-w-5xl gap-4 lg:grid-cols-[248px_minmax(0,1fr)] items-start">
          {/* LEFT: REAL SGK LASER SCANNER & LIVE LOG STREAM */}
          <div className="space-y-3">
            {activeScanUrl ? (
              <div className="overflow-hidden rounded-2xl bg-white p-3 shadow-xs ring-1 ring-slate-900/5">
                <div className="mb-2 flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-700">
                    {isScanningBook ? "Đang đọc trang SGK" : "Đã khóa ngữ liệu SGK"}
                  </span>
                  <span className="font-mono font-semibold text-slate-500 tabular-nums">
                    {safeScanIdx + 1}/{uploadedAssets.length}
                  </span>
                </div>

                <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeScanUrl}
                    alt={activeScanAsset?.name || "Trang SGK"}
                    className="h-44 w-full object-cover object-top"
                  />
                  {isScanningBook ? (
                    <div className="eduplan-laser-line pointer-events-none absolute inset-x-0 h-10 bg-gradient-to-b from-transparent via-blue-500/35 to-blue-600/75 border-b-2 border-blue-500" />
                  ) : (
                    <div className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-emerald-600/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                      <span>✓</span>
                      <span>Đã đối chiếu</span>
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {/* Compact Real-Time Activity Log */}
            <div className="rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-900/5">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                Nhật ký xử lý trực tiếp
              </p>
              <div className="mt-2.5 space-y-2">
                {recentLogs.length > 0 ? (
                  recentLogs.map((item, idx) => (
                    <div
                      key={`${item.stage}-${item.elapsedSeconds}-${idx}`}
                      className={`flex items-start gap-2 rounded-xl px-2.5 py-2 text-xs transition ${
                        idx === 0
                          ? "bg-blue-50/75 text-slate-900 ring-1 ring-blue-200/70"
                          : "bg-slate-50/80 text-slate-600"
                      }`}
                    >
                      <span
                        className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${
                          idx === 0 ? "bg-blue-600 animate-pulse" : "bg-emerald-500"
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold">{item.label}</span>
                          <span className="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums">
                            {formatClock(item.elapsedSeconds)}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-500">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="flex items-center gap-2 rounded-xl bg-blue-50/75 px-2.5 py-2 text-xs text-slate-700">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-600" />
                    <span>Đang kết nối hệ thống biên soạn EduPlan AI...</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT: LIVE PROGRESSIVE A4 DOCUMENT BUILDER */}
          <div className="rounded-2xl bg-white p-5 sm:p-7 shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] ring-1 ring-slate-900/5">
            {/* Authentic A4 Header */}
            <div className="border-b border-slate-100 pb-4 text-center" style={{ fontFamily: '"Times New Roman", Times, serif' }}>
              <p className="font-sans text-[10.5px] font-bold uppercase tracking-wider text-blue-600">
                Bản dựng Kế hoạch bài dạy A4 · Chuẩn CV 2345/BGDĐT-GDTH
              </p>
              <h3 className="mt-1.5 text-base sm:text-lg font-bold uppercase text-slate-900">
                {lessonTitle}
              </h3>
              <p className="mt-0.5 text-xs sm:text-[13px] font-semibold text-slate-600">
                Môn: {subject}{grade ? ` – ${grade}` : ""} · Thời lượng: {totalPeriods} tiết ({duration} phút/tiết)
              </p>
            </div>

            {/* Progressive Document Sections */}
            <div className="mt-4 space-y-4">
              {/* Section I & II */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div
                  className={`rounded-xl p-3 transition-all ${
                    activeStation >= 3
                      ? "bg-emerald-50/50 ring-1 ring-emerald-200/70"
                      : "bg-slate-50/80 ring-1 ring-slate-900/5"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">I. Yêu cầu cần đạt</span>
                    <span
                      className={`text-[10.5px] font-bold ${
                        activeStation >= 3 ? "text-emerald-700" : "text-blue-600"
                      }`}
                    >
                      {activeStation >= 3 ? "✓ Đã khóa" : "Đang phân tích..."}
                    </span>
                  </div>
                  <div className="mt-2 space-y-1.5">
                    <div className={`h-2 w-11/12 rounded-full ${activeStation >= 3 ? "bg-emerald-200/80" : "bg-slate-200/90 animate-pulse"}`} />
                    <div className={`h-2 w-4/5 rounded-full ${activeStation >= 3 ? "bg-emerald-200/60" : "bg-slate-200/70 animate-pulse"}`} />
                  </div>
                </div>

                <div
                  className={`rounded-xl p-3 transition-all ${
                    activeStation >= 3
                      ? "bg-emerald-50/50 ring-1 ring-emerald-200/70"
                      : "bg-slate-50/80 ring-1 ring-slate-900/5"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">II. Đồ dùng &amp; Học liệu</span>
                    <span
                      className={`text-[10.5px] font-bold ${
                        activeStation >= 3 ? "text-emerald-700" : "text-slate-400"
                      }`}
                    >
                      {activeStation >= 3 ? "✓ Đã đồng bộ SGK" : "Chờ bước 03"}
                    </span>
                  </div>
                  <div className="mt-2 space-y-1.5">
                    <div className={`h-2 w-10/12 rounded-full ${activeStation >= 3 ? "bg-emerald-200/80" : "bg-slate-200/80 animate-pulse"}`} />
                    <div className={`h-2 w-3/5 rounded-full ${activeStation >= 3 ? "bg-emerald-200/60" : "bg-slate-200/60 animate-pulse"}`} />
                  </div>
                </div>
              </div>

              {/* Section III: Live 2-Column CV 2345 Table Skeleton */}
              <div className="overflow-hidden rounded-xl border border-slate-300/90">
                <div className="grid grid-cols-2 border-b border-slate-300/90 bg-[#d9eaf7]/75 text-center text-xs font-bold text-slate-800">
                  <div className="border-r border-slate-300/90 px-3 py-2">Hoạt động của giáo viên</div>
                  <div className="px-3 py-2">Hoạt động của học sinh</div>
                </div>

                <div className="divide-y divide-slate-200/80 bg-white">
                  {[
                    { name: "1. Khởi động", mins: "5'", unlockAt: 3 },
                    { name: "2. Khám phá", mins: "15'", unlockAt: 3 },
                    { name: "3. Luyện tập", mins: "10'", unlockAt: 4 },
                    { name: "4. Vận dụng", mins: "5'", unlockAt: 4 },
                  ].map((phase, idx) => {
                    const phaseReady = activeStation > phase.unlockAt || (activeStation === 4 && idx <= 2);
                    const phaseWriting = activeStation === phase.unlockAt || (activeStation === 3 && idx <= 1);
                    return (
                      <div key={phase.name} className="grid grid-cols-2 text-xs">
                        <div className="border-r border-slate-200/80 p-3 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-800">{phase.name}</span>
                            <span className="font-mono text-[10px] font-semibold text-slate-400 tabular-nums">
                              {phaseReady ? "✓ Đạt chuẩn" : phaseWriting ? "Đang soạn..." : phase.mins}
                            </span>
                          </div>
                          <div className={`h-2 w-full rounded-full ${phaseReady ? "bg-emerald-200/75" : phaseWriting ? "bg-blue-200/80 animate-pulse" : "bg-slate-100"}`} />
                          <div className={`h-2 w-4/5 rounded-full ${phaseReady ? "bg-emerald-100" : phaseWriting ? "bg-blue-100 animate-pulse" : "bg-slate-100"}`} />
                        </div>
                        <div className="p-3 space-y-1.5">
                          <div className="h-3" />
                          <div className={`h-2 w-11/12 rounded-full ${phaseReady ? "bg-emerald-200/75" : phaseWriting ? "bg-sky-200/80 animate-pulse" : "bg-slate-100"}`} />
                          <div className={`h-2 w-3/4 rounded-full ${phaseReady ? "bg-emerald-100" : phaseWriting ? "bg-sky-100 animate-pulse" : "bg-slate-100"}`} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* Subtle Staged Resume Notice Footer */}
      {stagedNote ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-white px-4 py-2 text-[11px] text-slate-500 sm:px-5">
          <span>{stagedNote}</span>
        </div>
      ) : null}
    </section>
  );
}
