"use client";

import React, { useEffect, useRef, useState } from "react";

export type ArchitectureStageItem = {
  id: string;
  stepTag: string;
  metric: string;
  title: string;
  detail: string;
  accentTagClass: string;
  accentMetricClass: string;
  activeBorderClass: string;
  activeBarClass: string;
  activeArrowClass: string;
};

export const ARCHITECTURE_PIPELINE_STAGES: ArchitectureStageItem[] = [
  {
    id: "ingest-textbooks",
    stepTag: "01 · NẠP SÁCH",
    metric: "56 SGK/SGV",
    title: "1.438 bài có sẵn",
    detail: "OCR · Cắt tranh SGK",
    accentTagClass: "text-blue-600",
    accentMetricClass: "text-slate-900",
    activeBorderClass: "border-blue-600 ring-1 ring-blue-600/15 shadow-md",
    activeBarClass: "bg-blue-600",
    activeArrowClass: "text-blue-600",
  },
  {
    id: "compose-cv2345",
    stepTag: "02 · SOẠN BÀI",
    metric: "35 phút",
    title: "4 Pha · Bảng 2 cột",
    detail: "CV 2345 · GDPT 2018",
    accentTagClass: "text-indigo-600",
    accentMetricClass: "text-indigo-700",
    activeBorderClass: "border-indigo-600 ring-1 ring-indigo-600/15 shadow-md",
    activeBarClass: "bg-indigo-600",
    activeArrowClass: "text-indigo-600",
  },
  {
    id: "audit-236-rules",
    stepTag: "03 · HẬU KIỂM",
    metric: "236 mã",
    title: "Quét & Tự sửa lỗi",
    detail: "5 ô li · NLS TT 02",
    accentTagClass: "text-emerald-700",
    accentMetricClass: "text-emerald-700",
    activeBorderClass: "border-emerald-600 ring-1 ring-emerald-600/15 shadow-md",
    activeBarClass: "bg-emerald-600",
    activeArrowClass: "text-emerald-600",
  },
  {
    id: "export-docx-a4",
    stepTag: "04 · ĐẦU RA",
    metric: ".DOCX A4",
    title: "Xuất Word chuẩn in",
    detail: "Soát SGK · Toán OMML",
    accentTagClass: "text-amber-700",
    accentMetricClass: "text-blue-700",
    activeBorderClass: "border-blue-600 ring-1 ring-blue-600/15 shadow-md",
    activeBarClass: "bg-blue-600",
    activeArrowClass: "text-blue-600",
  },
];

// Keep backwards-compatible export alias for any external test references
export const EDITORIAL_SHOWCASE_CARDS = ARCHITECTURE_PIPELINE_STAGES;

const ARROW_CYCLE_MS = 1400;
const ARROW_COUNT = ARCHITECTURE_PIPELINE_STAGES.length - 1;

/**
 * Style 1B: Minimalist 4-Station Live Architecture Strip.
 * Communicates EduPlan AI's complete end-to-end workflow at a glance
 * (56 SGK/SGV -> CV 2345 35' -> 236-rule audit -> Word .DOCX A4)
 * right above the live frameless A4 KHBD preview.
 * Clean static cards with animated color flow exclusively on the connecting arrows.
 */
export function EditorialPaperShowcase() {
  const [activeArrowIndex, setActiveArrowIndex] = useState(0);
  const elapsedMsRef = useRef(0);

  // Continuous 60fps arrow color progression (immune to Windows reduced-motion lock, never pauses on hover)
  useEffect(() => {
    if (typeof window === "undefined") return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtMs = Math.min(80, Math.max(0, now - lastTs));
      lastTs = now;

      elapsedMsRef.current += dtMs;
      if (elapsedMsRef.current >= ARROW_CYCLE_MS) {
        elapsedMsRef.current = 0;
        setActiveArrowIndex((prev) => (prev + 1) % ARROW_COUNT);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <section
      aria-label="Cấu trúc và quy trình hoạt động 4 bước của EduPlan AI"
      className="w-full min-w-0 space-y-2.5"
    >
      {/* 4-Station Minimalist Architecture Pipeline (2x2 on mobile/laptop, 4-col connected strip on xl) */}
      <div className="grid grid-cols-2 items-center gap-x-1 gap-y-2.5 xl:grid-cols-[1fr_18px_1fr_18px_1fr_18px_1fr]">
        {ARCHITECTURE_PIPELINE_STAGES.map((stage, idx) => {
          const isLast = idx === ARCHITECTURE_PIPELINE_STAGES.length - 1;
          const isArrowActive = !isLast && idx === activeArrowIndex;

          return (
            <React.Fragment key={stage.id}>
              <div className="relative min-h-[84px] overflow-hidden rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-left shadow-sm transition-colors hover:border-slate-300">
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={`text-[10.5px] font-extrabold tracking-wider ${stage.accentTagClass}`}
                  >
                    {stage.stepTag}
                  </span>
                  <span
                    className={`font-mono text-[11.5px] font-black tabular-nums ${stage.accentMetricClass}`}
                  >
                    {stage.metric}
                  </span>
                </div>

                <div className="mt-1.5 truncate text-[13px] font-extrabold leading-snug text-slate-900">
                  {stage.title}
                </div>
                <div className="mt-0.5 truncate text-[11px] font-semibold text-slate-600">
                  {stage.detail}
                </div>
              </div>

              {!isLast ? (
                <div
                  aria-hidden="true"
                  className={`hidden xl:flex items-center justify-center text-[13px] font-black transition-all duration-500 ${
                    isArrowActive
                      ? `${stage.activeArrowClass} scale-125 drop-shadow-[0_0_6px_rgba(37,99,235,0.4)]`
                      : "scale-100 text-slate-300"
                  }`}
                >
                  ➔
                </div>
              ) : null}
            </React.Fragment>
          );
        })}
      </div>

      {/* Quiet Bridge Linking Pipeline Directly to the Live A4 KHBD Output Below */}
      <div className="flex items-center gap-2.5 px-1">
        <span className="h-px flex-1 bg-slate-200/80" />
        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-700">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          Bản Kế hoạch bài dạy A4 thực tế sinh ra từ quy trình trên
        </span>
        <span className="h-px flex-1 bg-slate-200/80" />
      </div>
    </section>
  );
}
