"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { GUIDE_STEPS_V2 } from "@/components/guide-modal";
import { MathText } from "@/components/math-text";
import { gradeOptions, subjectOptions } from "@/lib/defaults";
import { exportLessonToDocx } from "@/lib/export-docx";
import { activityDocumentBlock } from "@/lib/lesson-document-model";
import { SAMPLE_DEMO_AUDIT, SAMPLE_DEMO_LESSON } from "@/lib/sample-lesson";
import {
  getLessonsForGradeSubject,
  type TaphuanLessonEntry,
} from "@/lib/taphuan-lesson-index";

export type PublicLandingSection = "home" | "features" | "guide" | "intro";

export const PUBLIC_SECTION_PATHS: Record<PublicLandingSection, string> = {
  home: "/",
  features: "/tinh-nang",
  guide: "/huong-dan",
  intro: "/gioi-thieu",
};

export const PUBLIC_SECTION_TITLES: Record<PublicLandingSection, string> = {
  home: "EduPlan AI — Soạn kế hoạch bài dạy Tiểu học chuẩn CV 2345 & GDPT 2018",
  features: "Tính năng nổi bật — EduPlan AI",
  guide: "Hướng dẫn sử dụng 4 bước — EduPlan AI",
  intro: "Giới thiệu hệ thống — EduPlan AI",
};

export function resolvePublicSectionFromPathname(pathname: string): PublicLandingSection {
  const clean = (pathname || "/").replace(/\/+$/, "") || "/";
  if (clean === "/tinh-nang") return "features";
  if (clean === "/huong-dan") return "guide";
  if (clean === "/gioi-thieu") return "intro";
  return "home";
}

/* ───────────────────────── 1. FULL-SCREEN TÍNH NĂNG (/tinh-nang) — 100% REAL PRODUCT ENGINE ───────────────────────── */

const FEATURE_CYCLE_MS = 5600;

const VISUAL_PIPELINE_STAGES = [
  {
    num: "01",
    badge: "NẠP HỌC LIỆU",
    metric: "1.438 bài",
    title: "Tự rút trang SGK & SGV thật",
  },
  {
    num: "02",
    badge: "CÔNG VĂN 2345",
    metric: "35 phút",
    title: "4 Hoạt động & Bảng 2 cột A4",
  },
  {
    num: "03",
    badge: "HẬU KIỂM AI",
    metric: "236 mã",
    title: "Quét lỗi, 5 Ô li & TT 02/2025",
  },
  {
    num: "04",
    badge: "ĐẦU RA CHUẨN",
    metric: ".DOCX",
    title: "Đối chiếu SGK & Xuất Word thật",
  },
] as const;

const PHASE_BAR_COLORS = [
  "bg-blue-600 hover:bg-blue-700",
  "bg-indigo-600 hover:bg-indigo-700",
  "bg-emerald-600 hover:bg-emerald-700",
  "bg-amber-500 hover:bg-amber-600",
];

/**
 * Stage 01: Real Live Textbook (SGK) & Teacher Guide (SGV) Explorer powered directly by
 * the real 1,438-lesson index and `/api/taphuan/page-image`.
 */
function RealCatalogBookExplorerStage({ onUserInteract }: { onUserInteract: () => void }) {
  const [grade, setGrade] = useState<string>("Lớp 1");
  const [subject, setSubject] = useState<string>("Tiếng Việt");
  const [selectedLessonId, setSelectedLessonId] = useState<string>("");
  const [sgkPageIdx, setSgkPageIdx] = useState<number>(0);
  const [sgvPageIdx, setSgvPageIdx] = useState<number>(0);

  const lessons = useMemo<TaphuanLessonEntry[]>(() => {
    const entries = getLessonsForGradeSubject(grade, subject);
    return entries.flatMap((e) => e.lessons);
  }, [grade, subject]);

  const activeLesson = useMemo<TaphuanLessonEntry | null>(() => {
    if (!lessons.length) return null;
    return lessons.find((l) => l.id === selectedLessonId) || lessons[0];
  }, [lessons, selectedLessonId]);

  useEffect(() => {
    setSgkPageIdx(0);
    setSgvPageIdx(0);
  }, [activeLesson?.id]);

  const activeSgkReaderPage = activeLesson?.sgkPages?.[sgkPageIdx] ?? activeLesson?.sgkPages?.[0];
  const activeSgvReaderPage = activeLesson?.sgvPages?.[sgvPageIdx] ?? activeLesson?.sgvPages?.[0];

  const sgkImgUrl =
    activeLesson && activeSgkReaderPage
      ? `/api/taphuan/page-image?bookKey=${encodeURIComponent(activeLesson.bookKey)}&page=${activeSgkReaderPage}&kind=sgk`
      : "/showcase/sgk-tv1-p14.webp";

  const sgvImgUrl =
    activeLesson && activeSgvReaderPage
      ? `/api/taphuan/page-image?bookKey=${encodeURIComponent(activeLesson.bookKey)}&page=${activeSgvReaderPage}&kind=sgv`
      : "/showcase/sgv-tv1-p31.webp";

  return (
    <div className="animate-fade-in grid min-h-[430px] w-full grid-cols-1 items-stretch gap-5 bg-slate-900 p-5 sm:p-6 text-white lg:grid-cols-12">
      {/* Left Interactive Real Catalog Picker */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm lg:col-span-5">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-extrabold uppercase tracking-wider text-blue-300">
              Chọn thử bài học thật ({lessons.length} bài)
            </span>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
              56 SGK + 56 SGV
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs font-bold">
            <select
              aria-label="Chọn khối lớp"
              value={grade}
              onChange={(e) => {
                onUserInteract();
                setGrade(e.target.value);
                setSelectedLessonId("");
              }}
              className="min-h-[40px] rounded-xl border border-white/20 bg-slate-800 px-3 py-2 text-white focus:border-blue-400 focus:outline-none"
            >
              {gradeOptions.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>

            <select
              aria-label="Chọn môn học"
              value={subject}
              onChange={(e) => {
                onUserInteract();
                setSubject(e.target.value);
                setSelectedLessonId("");
              }}
              className="min-h-[40px] rounded-xl border border-white/20 bg-slate-800 px-3 py-2 text-white focus:border-blue-400 focus:outline-none"
            >
              {subjectOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Real Clickable Lessons List */}
        <div className="max-h-[250px] flex-1 space-y-1.5 overflow-y-auto pr-1 text-xs">
          {lessons.slice(0, 24).map((item) => {
            const isSelected = activeLesson?.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onUserInteract();
                  setSelectedLessonId(item.id);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition-all ${
                  isSelected
                    ? "bg-blue-600 font-bold text-white shadow-md ring-1 ring-blue-300/60"
                    : "bg-white/5 text-slate-200 hover:bg-white/15"
                }`}
              >
                <span className="truncate">
                  {isSelected ? "✓ " : ""}
                  {item.title}
                </span>
                <span className="shrink-0 rounded bg-black/25 px-2 py-0.5 font-mono text-[10.5px] tabular-nums">
                  {item.defaultPeriods} tiết
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between rounded-xl bg-black/25 px-3 py-2 text-[11px] font-semibold text-emerald-300">
          <span>Tự động nạp trang SGK &amp; SGV tương ứng</span>
          <span className="font-mono tabular-nums">0 gõ số trang</span>
        </div>
      </div>

      {/* Right Dual Live SGK + SGV Page Viewer */}
      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-white/10 bg-white/5 p-4 sm:grid-cols-2 lg:col-span-7">
        {/* Real SGK Page */}
        <div className="flex flex-col items-center justify-between rounded-xl bg-slate-950/45 p-3">
          <div className="mb-2 flex w-full items-center justify-between text-xs">
            <span className="rounded-md bg-blue-500/25 px-2.5 py-0.5 font-bold text-blue-200">
              Trang SGK thật
            </span>
            {activeLesson && activeLesson.sgkPages.length > 1 ? (
              <div className="flex items-center gap-1 font-mono text-[11px]">
                <button
                  type="button"
                  aria-label="Trang SGK trước"
                  onClick={() => {
                    onUserInteract();
                    setSgkPageIdx((p) => (p - 1 + activeLesson.sgkPages.length) % activeLesson.sgkPages.length);
                  }}
                  className="h-6 w-6 rounded bg-white/10 hover:bg-white/20"
                >
                  &lsaquo;
                </button>
                <span className="px-1 tabular-nums">
                  {sgkPageIdx + 1}/{activeLesson.sgkPages.length}
                </span>
                <button
                  type="button"
                  aria-label="Trang SGK sau"
                  onClick={() => {
                    onUserInteract();
                    setSgkPageIdx((p) => (p + 1) % activeLesson.sgkPages.length);
                  }}
                  className="h-6 w-6 rounded bg-white/10 hover:bg-white/20"
                >
                  &rsaquo;
                </button>
              </div>
            ) : (
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                tr. {activeLesson?.sgkPrintedStart ?? 14}
              </span>
            )}
          </div>

          <img
            key={sgkImgUrl}
            src={sgkImgUrl}
            alt={activeLesson ? `SGK ${activeLesson.title}` : "Trang SGK"}
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.src.endsWith("/showcase/sgk-tv1-p14.webp")) {
                img.src = "/showcase/sgk-tv1-p14.webp";
              }
            }}
            className="h-64 sm:h-72 w-auto rounded-lg border border-white/20 bg-white object-contain shadow-2xl"
          />
        </div>

        {/* Real SGV Page */}
        <div className="flex flex-col items-center justify-between rounded-xl bg-slate-950/45 p-3">
          <div className="mb-2 flex w-full items-center justify-between text-xs">
            <span className="rounded-md bg-emerald-500/25 px-2.5 py-0.5 font-bold text-emerald-200">
              Sách giáo viên (SGV)
            </span>
            {activeLesson && activeLesson.sgvPages.length > 1 ? (
              <div className="flex items-center gap-1 font-mono text-[11px]">
                <button
                  type="button"
                  aria-label="Trang SGV trước"
                  onClick={() => {
                    onUserInteract();
                    setSgvPageIdx((p) => (p - 1 + activeLesson.sgvPages.length) % activeLesson.sgvPages.length);
                  }}
                  className="h-6 w-6 rounded bg-white/10 hover:bg-white/20"
                >
                  &lsaquo;
                </button>
                <span className="px-1 tabular-nums">
                  {sgvPageIdx + 1}/{activeLesson.sgvPages.length}
                </span>
                <button
                  type="button"
                  aria-label="Trang SGV sau"
                  onClick={() => {
                    onUserInteract();
                    setSgvPageIdx((p) => (p + 1) % activeLesson.sgvPages.length);
                  }}
                  className="h-6 w-6 rounded bg-white/10 hover:bg-white/20"
                >
                  &rsaquo;
                </button>
              </div>
            ) : (
              <span className="font-mono text-[11px] text-emerald-300 tabular-nums">
                {activeLesson?.sgvPrintedStart ? `tr. ${activeLesson.sgvPrintedStart}` : "Tự đối chiếu"}
              </span>
            )}
          </div>

          <img
            key={sgvImgUrl}
            src={sgvImgUrl}
            alt={activeLesson ? `SGV ${activeLesson.title}` : "Trang SGV"}
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.src.endsWith("/showcase/sgv-tv1-p31.webp")) {
                img.src = "/showcase/sgv-tv1-p31.webp";
              }
            }}
            className="h-64 sm:h-72 w-auto rounded-lg border border-emerald-400/30 bg-white object-contain shadow-2xl"
          />
        </div>
      </div>
    </div>
  );
}

/**
 * Stage 02: Real A4 2-Column KHBD Document + Interactive Proportional 35-Minute Timeline
 * rendered directly from `SAMPLE_DEMO_LESSON` via `activityDocumentBlock` + KaTeX `MathText`.
 */
function RealCv2345TwoColumnA4Stage({ onUserInteract }: { onUserInteract: () => void }) {
  const activities = SAMPLE_DEMO_LESSON.activities;
  const totalMinutes = activities.reduce((acc, a) => acc + (Number(a.durationMinutes) || 0), 0);
  const [selectedActIdx, setSelectedActIdx] = useState<number>(1); // Default to Hoạt động 2: Khám phá

  const activeActivity = activities[selectedActIdx] || activities[0];
  const block = useMemo(
    () => activityDocumentBlock(activeActivity, selectedActIdx, { compact: false, concise: false }),
    [activeActivity, selectedActIdx],
  );

  return (
    <div className="animate-fade-in flex min-h-[430px] w-full flex-col justify-between gap-4 bg-white p-5 sm:p-6 text-slate-900">
      {/* Proportional 35-Minute Interactive Timeline Bar */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-extrabold uppercase tracking-wider text-slate-500">
            Bấm từng hoạt động để xem kịch bản A4 thật ({SAMPLE_DEMO_LESSON.generalInfo.subject} ·{" "}
            {SAMPLE_DEMO_LESSON.generalInfo.grade} · {SAMPLE_DEMO_LESSON.generalInfo.lessonTitle})
          </span>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 font-mono font-extrabold text-emerald-700 tabular-nums">
            ✓ Tổng: {totalMinutes} / 35 phút
          </span>
        </div>

        <div className="flex h-11 w-full overflow-hidden rounded-2xl p-0.5 bg-slate-100 gap-1">
          {activities.map((act, idx) => {
            const mins = Number(act.durationMinutes) || 5;
            const widthPct = Math.max(13, Math.round((mins / Math.max(1, totalMinutes)) * 100));
            const isCurrent = idx === selectedActIdx;
            return (
              <button
                key={act.id || idx}
                type="button"
                style={{ width: `${widthPct}%` }}
                onClick={() => {
                  onUserInteract();
                  setSelectedActIdx(idx);
                }}
                className={`flex flex-col items-center justify-center rounded-xl px-2 text-white transition-all ${
                  PHASE_BAR_COLORS[idx % PHASE_BAR_COLORS.length]
                } ${isCurrent ? "ring-2 ring-slate-900 shadow-md scale-[1.01]" : "opacity-80 hover:opacity-100"}`}
              >
                <span className="truncate text-[11px] sm:text-xs font-extrabold">
                  {idx + 1}. {act.phase}
                </span>
                <span className="font-mono text-[10px] font-semibold opacity-95 tabular-nums">
                  {mins} phút
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Genuine Rendered A4 2-Column KHBD Table (Exact Production Engine Output) */}
      <div className="max-h-[305px] flex-1 overflow-y-auto rounded-2xl border border-slate-300 bg-white p-4 shadow-inner">
        <table className="lesson-table w-full text-[13px] leading-snug">
          <thead>
            <tr>
              <th>Hoạt động của giáo viên</th>
              <th>Hoạt động của học sinh</th>
            </tr>
          </thead>
          <tbody>
            <tr className="activity-heading-row">
              <td className="activity-heading-cell">
                <p className="activity-title">
                  <MathText>{block.heading}</MathText>
                </p>
                <p>
                  <strong>* Mục tiêu:</strong>{" "}
                  <em>
                    <MathText>{block.objective}</MathText>
                  </em>
                </p>
                {block.products ? (
                  <p className="learning-product">
                    <strong>* Sản phẩm/đánh giá:</strong>{" "}
                    <em>
                      <MathText>{block.products}</MathText>
                    </em>
                  </p>
                ) : null}
                {block.details.length > 0 ? (
                  <div className="activity-detail-list">
                    {block.details.map((d) => (
                      <p
                        key={`${d.label}-${d.text.slice(0, 18)}`}
                        className={`activity-detail activity-detail-${d.tone}`}
                      >
                        <strong>{d.label}:</strong> <MathText>{d.text}</MathText>
                      </p>
                    ))}
                  </div>
                ) : null}
                <p>
                  <strong className="blue-italic">* Cách tiến hành:</strong>
                </p>
              </td>
              <td className="activity-heading-cell activity-heading-empty" />
            </tr>
            {block.actionPairs.map((pair, pIdx) => (
              <tr
                key={pIdx}
                className={`paired-action-row ${
                  pIdx === block.actionPairs.length - 1 ? "activity-end-row" : ""
                }`}
              >
                <td>
                  <p style={{ whiteSpace: "pre-wrap" }}>
                    - <MathText>{pair.teacher}</MathText>
                  </p>
                </td>
                <td>
                  <p style={{ whiteSpace: "pre-wrap" }}>
                    - <MathText>{pair.student}</MathText>
                  </p>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Stage 03: Real Pedagogy Audit Report (`SAMPLE_DEMO_AUDIT`) + Real 5-Ô-Li Handwriting Reference
 * + Direct Visual Contrast between Generic AI and EduPlan AI's 236-Rule Engine.
 */
function RealPedagogyAuditStage() {
  const laserRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let rafId = 0;
    let y = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(80, Math.max(0, now - lastTs));
      lastTs = now;
      y = (y + dt * 0.095) % 210;
      if (laserRef.current) {
        laserRef.current.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="animate-fade-in grid min-h-[430px] w-full grid-cols-1 items-center gap-6 bg-white p-5 sm:p-6 text-slate-900 lg:grid-cols-12">
      {/* Left: Real 5-Ô-Li Stroke Diagram + Live Scanner */}
      <div className="relative overflow-hidden rounded-2xl border-2 border-emerald-200 bg-slate-50 p-4 text-center shadow-sm lg:col-span-5">
        <div
          ref={laserRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-emerald-500 to-transparent shadow-[0_0_16px_#10b981]"
        />
        <div className="mb-2.5 flex items-center justify-between text-xs font-bold">
          <span className="text-slate-600">MẪU CHỮ 5 Ô LI KIỂM CHỨNG</span>
          <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 font-mono text-[11px] text-white tabular-nums">
            236 quy tắc
          </span>
        </div>
        <img
          src="/showcase/handwriting-5oli.webp"
          alt="Mẫu chữ viết 5 ô li chuẩn tiểu học"
          className="mx-auto h-48 w-full rounded-xl border border-slate-200 bg-white object-contain p-2"
        />
        <div className="mt-3 flex flex-wrap justify-center gap-2 text-[11px] font-bold">
          <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-800">
            ✓ Nhúng thẳng cột GV Lớp 1
          </span>
          <span className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-blue-800">
            ✓ Năng lực số TT 02/2025
          </span>
        </div>
      </div>

      {/* Right: Real Verified Audit Checks + Visual Fault-Fix Matrix */}
      <div className="space-y-3.5 lg:col-span-7">
        {/* Authentic PedagogyAuditCard Header Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white">
            ✓ Đạt kiểm định sư phạm CV 2345
          </span>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
            <span className="rounded-full bg-white px-2.5 py-0.5 text-blue-700 ring-1 ring-blue-200">
              Tự sửa lỗi cục bộ
            </span>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-emerald-700 ring-1 ring-emerald-200">
              Đối chiếu SGV (tr. 208–210)
            </span>
          </div>
        </div>

        {/* Direct Visual Comparison: Generic AI vs EduPlan AI */}
        <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-semibold text-rose-600 line-through">
              ✕ AI thường: Tự bịa câu ngoài SGK
            </div>
            <div className="mt-1 font-bold text-emerald-900">
              ✓ Khóa 100% ngữ liệu trang SGK
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-semibold text-rose-600 line-through">
              ✕ AI thường: Chiếu TV gắn mác NLS
            </div>
            <div className="mt-1 font-bold text-emerald-900">
              ✓ HS thao tác thật (TT 02/2025)
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-semibold text-rose-600 line-through">
              ✕ AI thường: Sai nét chữ &amp; lệch phút
            </div>
            <div className="mt-1 font-bold text-emerald-900">
              ✓ Khớp 35 phút &amp; chuẩn 5 ô li
            </div>
          </div>
        </div>

        {/* Real Verified Criteria from SAMPLE_DEMO_AUDIT */}
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            Biên bản tiêu chí hậu kiểm thực tế trên hệ thống
          </div>
          <ul className="space-y-1.5 text-xs text-slate-700">
            {SAMPLE_DEMO_AUDIT.checks.slice(0, 4).map((chk, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="font-bold text-emerald-600">✓</span>
                <span className="font-medium">{chk}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/**
 * Stage 04: Real 1:1 Parallel SGK-vs-A4 Comparison + Genuine Working `.DOCX` Word Export Button!
 */
function RealParallelCompareAndDocxStage({ onUserInteract }: { onUserInteract: () => void }) {
  const [isExporting, setIsExporting] = useState(false);
  const [exportedDone, setExportedDone] = useState(false);

  const exploreBlock = useMemo(
    () => activityDocumentBlock(SAMPLE_DEMO_LESSON.activities[1], 1, { compact: false, concise: true }),
    [],
  );

  const handleRealDocxDownload = async () => {
    onUserInteract();
    if (isExporting) return;
    setIsExporting(true);
    try {
      await exportLessonToDocx(SAMPLE_DEMO_LESSON, "KHBD-Toan-Lop-4-Bai-54-Phan-so-EduPlan-AI");
      setExportedDone(true);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="animate-fade-in flex min-h-[430px] w-full flex-col justify-between gap-4 bg-slate-900 p-5 sm:p-6 text-white">
      {/* Top Toolbar: Real Parallel Mirror Header + REAL Working .DOCX Download Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-lg border border-blue-400/30 bg-blue-500/20 px-3 py-1 font-bold text-blue-200">
            Chế độ Đối chiếu SGK gốc song song 1:1
          </span>
          <span className="font-mono text-slate-300">
            Times New Roman 14pt · Toán OMML chỉnh sửa được
          </span>
        </div>

        <button
          type="button"
          onClick={() => void handleRealDocxDownload()}
          disabled={isExporting}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs sm:text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 transition-all hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-60"
        >
          <span>
            {isExporting
              ? "Đang xuất file Word thật..."
              : exportedDone
                ? "✓ Đã tải file .DOCX thật (Tải lại)"
                : "⬇ Tải thử file Word (.docx) thật"}
          </span>
        </button>
      </div>

      {/* Real Side-by-Side SGK Page vs Real A4 KHBD Document */}
      <div className="grid flex-1 grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
        {/* Left: Real Textbook Page */}
        <div className="flex flex-col items-center justify-between rounded-2xl border border-white/15 bg-white/5 p-3.5 lg:col-span-5">
          <div className="mb-2 flex w-full items-center justify-between text-xs">
            <span className="font-bold text-blue-200">Trang SGK Toán 4 đối chiếu</span>
            <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[11px] text-slate-300">
              SGK gốc
            </span>
          </div>
          <img
            src="/showcase/sgk-toan4-p22.webp"
            alt="Trang SGK Toán 4 gốc"
            className="h-64 w-auto rounded-lg border border-white/20 bg-white object-contain shadow-xl"
          />
        </div>

        {/* Right: Real A4 KHBD Sheet with KaTeX Fractions */}
        <div className="max-h-[320px] overflow-y-auto rounded-2xl bg-white p-4 text-slate-900 shadow-2xl lg:col-span-7">
          <div className="editorial-a4-serif mb-2 text-center">
            <div className="text-sm font-bold uppercase text-[#1f4e79]">KẾ HOẠCH BÀI DẠY</div>
            <div className="text-xs font-bold uppercase text-[#0070c0]">
              BÀI 54. PHÂN SỐ VÀ PHÉP CHIA SỐ TỰ NHIÊN{" "}
              <span className="text-[#c00000]">(TIẾT 1)</span>
            </div>
          </div>

          <table className="lesson-table w-full text-xs leading-snug">
            <thead>
              <tr>
                <th>Hoạt động của giáo viên</th>
                <th>Hoạt động của học sinh</th>
              </tr>
            </thead>
            <tbody>
              <tr className="activity-heading-row">
                <td className="activity-heading-cell">
                  <p className="activity-title">
                    <MathText>{exploreBlock.heading}</MathText>
                  </p>
                  <p>
                    <strong>* Mục tiêu:</strong>{" "}
                    <em>
                      <MathText>{exploreBlock.objective}</MathText>
                    </em>
                  </p>
                </td>
                <td className="activity-heading-cell activity-heading-empty" />
              </tr>
              {exploreBlock.actionPairs.slice(0, 2).map((pair, idx) => (
                <tr
                  key={idx}
                  className={`paired-action-row ${idx === 1 ? "activity-end-row" : ""}`}
                >
                  <td>
                    <p style={{ whiteSpace: "pre-wrap" }}>
                      - <MathText>{pair.teacher}</MathText>
                    </p>
                  </td>
                  <td>
                    <p style={{ whiteSpace: "pre-wrap" }}>
                      - <MathText>{pair.student}</MathText>
                    </p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function FeaturesFullScreenSection({
  onNavigate,
}: {
  onNavigate: (section: PublicLandingSection) => void;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const elapsedMsRef = useRef(0);
  const userInteractedRef = useRef(false);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  // Continuous 60fps auto-cycle until the visitor directly interacts with a real textbook/lesson/export control
  useEffect(() => {
    if (typeof window === "undefined") return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtMs = Math.min(80, Math.max(0, now - lastTs));
      lastTs = now;

      if (!userInteractedRef.current) {
        elapsedMsRef.current += dtMs;
        if (elapsedMsRef.current >= FEATURE_CYCLE_MS) {
          elapsedMsRef.current = 0;
          setActiveIdx((prev) => (prev + 1) % VISUAL_PIPELINE_STAGES.length);
        }
      }

      if (progressBarRef.current) {
        const p = userInteractedRef.current
          ? 1
          : Math.min(1, Math.max(0, elapsedMsRef.current / FEATURE_CYCLE_MS));
        progressBarRef.current.style.transform = `scaleX(${p.toFixed(3)})`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const markUserInteracted = () => {
    userInteractedRef.current = true;
  };

  return (
    <section
      aria-labelledby="public-features-heading"
      className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-center px-4 py-5 sm:px-6 lg:px-7 animate-fade-in"
    >
      {/* Compact Visual Header (Zero paragraph clutter) */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1
          id="public-features-heading"
          className="text-xl sm:text-2xl lg:text-[28px] font-extrabold tracking-tight text-slate-900 leading-tight"
        >
          Từ 1 chạm chọn bài đến Giáo án Word A4 chuẩn in
        </h1>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate("guide")}
            className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 shadow-sm transition-all hover:bg-slate-50 active:scale-[0.98]"
          >
            Hướng dẫn 4 bước
          </button>
          <button
            type="button"
            onClick={() => onNavigate("home")}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-xs sm:text-sm font-bold text-white shadow-sm shadow-blue-600/20 transition-all hover:bg-blue-700 active:scale-[0.98]"
          >
            <span>Đăng nhập &amp; Soạn bài ngay</span>
            <span>&rarr;</span>
          </button>
        </div>
      </div>

      {/* Horizontal 4-Stage Metric Bar (Replaces the 4 text-heavy paragraph cards) */}
      <div
        className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3.5"
        role="tablist"
        aria-label="4 chặng năng lực thực tế của EduPlan AI"
      >
        {VISUAL_PIPELINE_STAGES.map((stage, idx) => {
          const isCurrent = idx === activeIdx;
          return (
            <button
              key={stage.num}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              onClick={() => {
                userInteractedRef.current = false;
                elapsedMsRef.current = 0;
                setActiveIdx(idx);
              }}
              className={`relative overflow-hidden rounded-2xl border p-3.5 text-left transition-all ${
                isCurrent
                  ? "border-blue-600 bg-white shadow-md ring-1 ring-blue-600/15"
                  : "border-slate-200/90 bg-white/85 shadow-sm hover:bg-white"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`rounded-md px-2 py-0.5 text-[10.5px] font-extrabold tracking-wider ${
                    isCurrent ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {stage.num} · {stage.badge}
                </span>
                <span className="font-mono text-sm sm:text-base font-black text-slate-900 tabular-nums">
                  {stage.metric}
                </span>
              </div>
              <div className="mt-1.5 truncate text-xs sm:text-sm font-extrabold text-slate-900">
                {stage.title}
              </div>
              {isCurrent ? (
                <div className="absolute inset-x-0 bottom-0 h-[3px] bg-blue-100">
                  <div
                    ref={progressBarRef}
                    className="h-full origin-left bg-blue-600 will-change-transform"
                    style={{ transform: "scaleX(0)" }}
                  />
                </div>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Full-Width Real Engine Stage */}
      <div className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm ring-1 ring-slate-900/5">
        {activeIdx === 0 ? (
          <RealCatalogBookExplorerStage onUserInteract={markUserInteracted} />
        ) : activeIdx === 1 ? (
          <RealCv2345TwoColumnA4Stage onUserInteract={markUserInteracted} />
        ) : activeIdx === 2 ? (
          <RealPedagogyAuditStage />
        ) : (
          <RealParallelCompareAndDocxStage onUserInteract={markUserInteracted} />
        )}
      </div>
    </section>
  );
}

/* ───────────────────────── 2. FULL-SCREEN HƯỚNG DẪN (/huong-dan) ───────────────────────── */

const GUIDE_CYCLE_MS = 4600;

function FullPageGuideSimulator({ stepIndex }: { stepIndex: number }) {
  if (stepIndex === 0) {
    return (
      <div className="animate-fade-in mx-auto w-full max-w-md space-y-3 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm ring-1 ring-slate-900/5">
        <div className="text-center">
          <div className="text-base font-extrabold text-slate-900">Đăng nhập vào EduPlan AI</div>
          <div className="mt-0.5 text-xs text-slate-500">
            Hệ thống soạn kế hoạch bài dạy thông minh
          </div>
        </div>
        <div className="rounded-xl bg-blue-600 py-3 text-center text-xs sm:text-sm font-bold text-white shadow-sm">
          G &nbsp;Tiếp tục với Google (Khuyên dùng — 1 chạm)
        </div>
        <div className="grid grid-cols-2 gap-2.5 text-center text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50 py-2.5 font-semibold text-slate-700">
            Email &amp; Mật khẩu
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 py-2.5 font-semibold text-slate-700">
            Số điện thoại + Mã 6 số
          </div>
        </div>
      </div>
    );
  }

  if (stepIndex === 1) {
    return (
      <div className="animate-fade-in space-y-3 rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 text-xs sm:text-sm shadow-sm ring-1 ring-slate-900/5">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-blue-200 bg-blue-50/60 px-3.5 py-2.5 font-bold text-slate-900">
            Lớp: Lớp 4 ▾
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50/60 px-3.5 py-2.5 font-bold text-slate-900">
            Môn: Toán ▾
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-blue-600 bg-blue-50/40 px-4 py-3">
            <div className="min-w-0">
              <div className="truncate font-bold text-slate-900">
                ✓ Bài 54. Phân số và phép chia số tự nhiên
              </div>
              <div className="mt-0.5 text-xs font-semibold text-emerald-700">
                Đã tự động nạp đủ trang SGK &amp; đối chiếu ngầm trang Sách giáo viên
              </div>
            </div>
            <span className="shrink-0 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-bold text-white tabular-nums">
              2 tiết
            </span>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5 text-slate-500">
            <span className="truncate">Bài 55. Tính chất cơ bản của phân số</span>
            <span className="shrink-0 text-xs tabular-nums">2 tiết</span>
          </div>
        </div>
      </div>
    );
  }

  if (stepIndex === 2) {
    return (
      <div className="animate-fade-in space-y-3 rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 text-xs sm:text-sm shadow-sm ring-1 ring-slate-900/5">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50 px-4 py-3">
          <span className="font-bold text-slate-800">Bám sát Sách giáo viên (SGV tự động)</span>
          <span
            aria-hidden="true"
            className="flex h-6 w-11 shrink-0 items-center justify-end rounded-full bg-blue-600 px-0.5"
          >
            <span className="h-5 w-5 rounded-full bg-white shadow" />
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50 px-4 py-3">
          <span className="font-bold text-slate-800">
            Tích hợp Năng lực số (TT 02/2025/TT-BGDĐT)
          </span>
          <span
            aria-hidden="true"
            className="flex h-6 w-11 shrink-0 items-center justify-end rounded-full bg-blue-600 px-0.5"
          >
            <span className="h-5 w-5 rounded-full bg-white shadow" />
          </span>
        </div>
        <div className="rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 py-3 text-center text-sm font-bold text-white shadow-sm">
          Tạo giáo án ngay &rarr;
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in space-y-3 rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 text-xs sm:text-sm shadow-sm ring-1 ring-slate-900/5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
          ✓ Đạt kiểm định CV 2345
        </span>
        <div className="flex items-center gap-2">
          <span className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
            Đối chiếu SGK gốc
          </span>
          <span className="rounded-lg bg-blue-600 px-3.5 py-1 text-xs font-bold text-white shadow-sm">
            Xuất Word (.docx)
          </span>
        </div>
      </div>
      <div className="grid grid-cols-2 items-center gap-3.5">
        <img
          src="/showcase/sgk-toan4-p22.webp"
          alt="Trang SGK Toán 4 đối chiếu"
          className="h-36 w-full rounded-xl border border-slate-200 object-cover"
        />
        <div className="editorial-a4-serif flex h-36 flex-col justify-between rounded-xl border border-slate-300 bg-white p-3.5">
          <div>
            <div className="text-center text-xs sm:text-sm font-bold text-[#1f4e79]">
              KẾ HOẠCH BÀI DẠY
            </div>
            <div className="mt-1.5 grid grid-cols-2 border border-slate-800 text-[11px]">
              <div className="border-r border-slate-800 bg-[#d9eaf7] py-1 text-center font-bold">
                Hoạt động GV
              </div>
              <div className="bg-[#d9eaf7] py-1 text-center font-bold">Hoạt động HS</div>
            </div>
          </div>
          <div className="font-sans text-[11px] font-medium text-slate-500">
            Chuẩn Times New Roman 14pt · Công thức Toán OMML
          </div>
        </div>
      </div>
    </div>
  );
}

export function GuideFullScreenSection({
  onNavigate,
}: {
  onNavigate: (section: PublicLandingSection) => void;
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const elapsedMsRef = useRef(0);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  // Continuous 60fps step progression (never freezes on mouse hover)
  useEffect(() => {
    if (typeof window === "undefined") return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtMs = Math.min(80, Math.max(0, now - lastTs));
      lastTs = now;

      elapsedMsRef.current += dtMs;
      if (elapsedMsRef.current >= GUIDE_CYCLE_MS) {
        elapsedMsRef.current = 0;
        setStepIdx((prev) => (prev + 1) % GUIDE_STEPS_V2.length);
      }

      if (progressBarRef.current) {
        const p = Math.min(1, Math.max(0, elapsedMsRef.current / GUIDE_CYCLE_MS));
        progressBarRef.current.style.transform = `scaleX(${p.toFixed(3)})`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const currentStep = GUIDE_STEPS_V2[stepIdx];

  return (
    <section
      aria-labelledby="public-guide-heading"
      className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-center px-4 py-6 sm:px-6 lg:px-7 lg:py-7 animate-fade-in"
    >
      {/* Top Full-Page Header Row */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
            Quy trình mới tinh gọn · Không cần chọn trang thủ công
          </span>
          <h1
            id="public-guide-heading"
            className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 leading-tight"
          >
            Hướng dẫn soạn giáo án chuẩn trong 4 bước
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setStepIdx((prev) => (prev - 1 + GUIDE_STEPS_V2.length) % GUIDE_STEPS_V2.length);
              elapsedMsRef.current = 0;
            }}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 shadow-sm transition-all hover:bg-slate-50 active:scale-[0.98]"
          >
            &larr; Bước trước
          </button>
          <button
            type="button"
            onClick={() => {
              setStepIdx((prev) => (prev + 1) % GUIDE_STEPS_V2.length);
              elapsedMsRef.current = 0;
            }}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 shadow-sm transition-all hover:bg-slate-50 active:scale-[0.98]"
          >
            Bước tiếp &rarr;
          </button>
          <button
            type="button"
            onClick={() => onNavigate("home")}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm shadow-blue-600/20 transition-all hover:bg-blue-700 active:scale-[0.98]"
          >
            <span>Bắt đầu tại Trang chủ</span>
            <span>&rarr;</span>
          </button>
        </div>
      </div>

      {/* 4-Step Full-Width Horizontal Selector */}
      <div
        className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        role="tablist"
        aria-label="Các bước hướng dẫn sử dụng"
      >
        {GUIDE_STEPS_V2.map((st, idx) => {
          const isCurrent = idx === stepIdx;
          return (
            <button
              key={st.num}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              onClick={() => {
                setStepIdx(idx);
                elapsedMsRef.current = 0;
              }}
              className={`relative min-h-[72px] overflow-hidden rounded-2xl border p-4 text-left transition-all ${
                isCurrent
                  ? "border-blue-600 bg-white shadow-md ring-1 ring-blue-600/15"
                  : "border-slate-200/90 bg-white/80 hover:bg-white shadow-sm"
              }`}
            >
              <div
                className={`text-xs font-extrabold uppercase tracking-wider ${
                  isCurrent ? "text-blue-700" : "text-slate-400"
                }`}
              >
                BƯỚC {st.num}
              </div>
              <div className="mt-1 text-sm font-bold text-slate-900">{st.shortTitle}</div>
              {isCurrent ? (
                <div className="absolute inset-x-0 bottom-0 h-[3px] bg-blue-100">
                  <div
                    ref={progressBarRef}
                    className="h-full origin-left bg-blue-600 will-change-transform"
                    style={{ transform: "scaleX(0)" }}
                  />
                </div>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Full-Width Active Step Stage */}
      <div className="grid min-h-[330px] grid-cols-1 items-center gap-6 rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-sm ring-1 ring-slate-900/5 lg:grid-cols-12">
        <div className="space-y-3.5 lg:col-span-5">
          <span className="inline-flex items-center rounded-full bg-emerald-100 px-3.5 py-1 text-xs font-bold text-emerald-800">
            {currentStep.badge}
          </span>
          <h2 className="text-xl sm:text-2xl font-extrabold leading-snug text-slate-900">
            {currentStep.title}
          </h2>
          <ul className="space-y-2.5 text-sm leading-relaxed text-slate-600">
            {currentStep.points.map((pt, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span aria-hidden="true" className="mt-0.5 font-bold text-emerald-600">
                  ✓
                </span>
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-7">
          <FullPageGuideSimulator stepIndex={stepIdx} />
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── 3. FULL-SCREEN GIỚI THIỆU (/gioi-thieu) ───────────────────────── */

export function IntroFullScreenSection({
  onNavigate,
}: {
  onNavigate: (section: PublicLandingSection) => void;
}) {
  return (
    <section
      aria-labelledby="public-intro-heading"
      className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-center px-4 py-6 sm:px-6 lg:px-7 lg:py-7 animate-fade-in"
    >
      {/* Top Full-Page Header Row */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
            Tổng quan hệ thống &amp; định hướng chuyên môn
          </span>
          <h1
            id="public-intro-heading"
            className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 leading-tight"
          >
            Giới thiệu về EduPlan AI
          </h1>
        </div>

        <button
          type="button"
          onClick={() => onNavigate("home")}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm shadow-blue-600/20 transition-all hover:bg-blue-700 active:scale-[0.98]"
        >
          <span>Về Trang chủ Đăng nhập</span>
          <span>&rarr;</span>
        </button>
      </div>

      <div className="space-y-5">
        {/* 2x2 Editorial Bento Grid */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <article className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm ring-1 ring-slate-900/5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-blue-600">
              01 · Đặt vấn đề &amp; Mục tiêu
            </span>
            <h2 className="mt-1 text-lg font-bold text-slate-900">
              Tối ưu hóa thời gian chuẩn bị bài giảng Tiểu học
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 text-justify">
              EduPlan AI là công cụ công nghệ hỗ trợ chuyên môn dành riêng cho giáo viên tiểu học. Công cụ giải quyết bài toán tối ưu hóa thời gian chuẩn bị bài giảng, hỗ trợ giáo viên xây dựng Kế hoạch bài dạy (KHBD) đúng định hướng đổi mới giáo dục, tuân thủ cấu trúc{" "}
              <strong className="text-red-600">Công văn 2345/BGDĐT-GDTH</strong> và{" "}
              <strong className="text-red-600">Chương trình Giáo dục phổ thông 2018</strong>.
            </p>
          </article>

          <article className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm ring-1 ring-slate-900/5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">
              02 · Nguyên lý &amp; Cấu trúc sư phạm
            </span>
            <h2 className="mt-1 text-lg font-bold text-slate-900">
              Mạch 4 hoạt động &amp; Kịch bản 2 cột minh bạch
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 text-justify">
              Hệ thống kết hợp trí tuệ nhân tạo (AI), nhận diện quang học (OCR) và kho dữ liệu học liệu để phân tích trang sách giáo khoa và sách giáo viên, khởi tạo tiến trình dạy học gồm 4 hoạt động cốt lõi: <em>Khởi động, Khám phá, Luyện tập và Vận dụng</em> dưới dạng bảng 2 cột phân định rõ Hoạt động của Giáo viên và Hoạt động của Học sinh.
            </p>
          </article>

          <article className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm ring-1 ring-slate-900/5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
              03 · Phạm vi áp dụng &amp; Đầu ra tài liệu
            </span>
            <h2 className="mt-1 text-lg font-bold text-slate-900">
              Hỗ trợ 12 môn Lớp 1–5 &amp; Xuất Word (.docx) chuẩn A4
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 text-justify">
              Tích hợp bộ kiểm định chất lượng sư phạm cho trọn bộ 12 môn học từ Lớp 1 đến Lớp 5. Kế hoạch bài dạy được xuất ra trực tiếp dưới dạng tệp Microsoft Word (<code>.docx</code>) chuẩn khổ giấy A4, phông chữ Times New Roman, lề tiêu chuẩn và bảng biểu native để giáo viên chỉnh sửa và lưu trữ thuận tiện.
            </p>
          </article>

          <article className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm ring-1 ring-slate-900/5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-amber-700">
              04 · Định hướng &amp; Phạm vi sử dụng
            </span>
            <h2 className="mt-1 text-lg font-bold text-slate-900">
              Trợ lý chuyên môn đồng hành cùng giáo viên đứng lớp
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 text-justify">
              EduPlan AI đóng vai trò là công cụ trợ lý chuyên môn, cung cấp kịch bản gợi ý và khung cấu trúc tham khảo có đối chiếu chứng cứ học liệu. Giáo viên căn cứ vào đối tượng học sinh, điều kiện cơ sở vật chất thực tế của nhà trường và phương pháp giảng dạy cá nhân để chủ động rà soát, tinh chỉnh trước khi đưa vào giảng dạy.
            </p>
          </article>
        </div>

        <div className="rounded-2xl border border-red-200/80 bg-red-50/70 px-5 py-3.5 text-center text-sm font-semibold italic text-red-700">
          EduPlan AI là công cụ hỗ trợ chuyên môn, không thay thế vai trò sư phạm của giáo viên trong công tác soạn bài.
        </div>
      </div>
    </section>
  );
}
