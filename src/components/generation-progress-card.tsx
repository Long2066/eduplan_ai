"use client";

import React from "react";
import {
  isJobBlockedByNonRetryableError,
  type ClientGenerationJob,
} from "@/lib/generation/client-orchestrator";

type GenerationProgressCardProps = {
  job: ClientGenerationJob;
  isActive: boolean;
  isCancelling: boolean;
  onResume: () => void;
  onCancel: () => void;
};

const stageLabels: Record<string, string> = {
  initialize: "Chuẩn bị dữ liệu",
  ocr: "Đọc nội dung ảnh SGK",
  "source-preparation": "Chuẩn hóa dữ liệu nguồn",
  "source-facts": "Trích xuất sự kiện & ngữ cảnh nguồn",
  blueprint: "Thiết kế khung giáo án",
  "lesson-map": "Lập bản đồ bài học",
  "section-outcomes": "Xác định mục tiêu & yêu cầu cần đạt",
  "section-materials": "Soạn thiết bị & học liệu",
  "period-blueprint": "Thiết kế khung từng tiết",
  "period-phase": "Soạn chi tiết hoạt động từng tiết",
  "period-generation": "Soạn từng tiết học",
  "section-assessment": "Soạn hồ sơ đánh giá",
  assembly: "Ghép toàn bộ giáo án",
  "subject-validation": "Kiểm tra chất lượng theo môn",
  repair: "Sửa các nội dung chưa đạt",
  "phase-repair": "Tinh chỉnh từng hoạt động chưa đạt",
  "final-validation": "Kiểm tra cuối",
  persistence: "Lưu giáo án",
  "quota-settlement": "Xác nhận lượt sử dụng",
  completed: "Hoàn tất",
};

const PIPELINE_MILESTONES = [
  { id: 0, label: "Đọc SGK & SGV" },
  { id: 1, label: "Khóa dữ kiện & YCCĐ" },
  { id: 2, label: "Lập tiến trình tiết" },
  { id: 3, label: "Soạn kịch bản GV–HS" },
  { id: 4, label: "Kiểm định & hoàn thiện" },
] as const;

const STAGE_TO_MILESTONE: Record<string, number> = {
  initialize: 0,
  ocr: 0,
  "source-preparation": 0,
  "source-facts": 1,
  "section-outcomes": 1,
  blueprint: 2,
  "lesson-map": 2,
  "period-blueprint": 2,
  "section-materials": 2,
  "period-phase": 3,
  "period-generation": 3,
  "section-assessment": 3,
  assembly: 4,
  "subject-validation": 4,
  repair: 4,
  "phase-repair": 4,
  "final-validation": 4,
  persistence: 4,
  "quota-settlement": 4,
  completed: 5,
};

const phaseNames: Record<string, string> = {
  warmup: "Khởi động",
  explore: "Khám phá",
  practice: "Luyện tập",
  apply: "Vận dụng",
};

const defaultPhaseIndexNames = [
  "Khởi động",
  "Khám phá",
  "Luyện tập",
  "Vận dụng",
];

function resolvePhaseLabel(job: ClientGenerationJob): string | null {
  if (job.currentStage === "period-phase" || job.currentStage === "phase-repair") {
    if (job.stageCursor.total > 0 && job.stageCursor.position < job.stageCursor.total) {
      const phaseMod = Math.abs(job.stageCursor.position % 4);
      return defaultPhaseIndexNames[phaseMod] || `Hoạt động ${phaseMod + 1}`;
    }
  }
  if (job.progress.currentPhase) {
    return phaseNames[job.progress.currentPhase] || job.progress.currentPhase;
  }
  return null;
}

function resolvePeriodIndex(job: ClientGenerationJob): number | null {
  if (job.currentStage === "period-phase" || job.currentStage === "phase-repair") {
    if (job.stageCursor.total > 0 && job.stageCursor.position < job.stageCursor.total) {
      return Math.floor(job.stageCursor.position / 4) + 1;
    }
  }
  if (typeof job.progress.currentPeriod === "number" && job.progress.currentPeriod > 0) {
    return job.progress.currentPeriod;
  }
  return null;
}

function isTerminal(job: ClientGenerationJob) {
  return job.status === "completed" || job.status === "failed" || job.status === "cancelled";
}

export function GenerationProgressCard({
  job,
  isActive,
  isCancelling,
  onResume,
  onCancel,
}: GenerationProgressCardProps) {
  const terminal = isTerminal(job);
  const percent = Math.min(100, Math.max(0, Math.round(job.progress.percent)));
  const isNonRetryable = isJobBlockedByNonRetryableError(job);
  const isFailed = job.status === "failed" || isNonRetryable;
  const isCompleted = job.status === "completed";

  const activeMilestone = isCompleted
    ? 5
    : (STAGE_TO_MILESTONE[job.currentStage] ?? 0);

  const tone = isFailed
    ? "border-red-200 bg-red-50/90"
    : job.status === "cancelled"
      ? "border-slate-200 bg-slate-50"
      : isCompleted
        ? "border-emerald-200 bg-emerald-50/50"
        : "border-slate-200/90 bg-white";

  const periodIndex = resolvePeriodIndex(job);
  const phaseLabel = resolvePhaseLabel(job);
  const stageName = stageLabels[job.currentStage] || job.currentStage;
  const isOcrPending = job.currentStage === "ocr" && job.stageCursor.position < job.stageCursor.total;

  return (
    <section
      className={"mb-2.5 shrink-0 rounded-2xl border px-4 py-3.5 shadow-sm ring-1 ring-slate-900/5 " + tone}
      aria-live="polite"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-700 ring-1 ring-brand-200/80">
              {!terminal && isActive ? (
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-600" />
              ) : null}
              Quy trình soạn nhiều bước
            </span>
            <span className="text-xs font-bold text-slate-900">{stageName}</span>
            {periodIndex ? (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
                Tiết {periodIndex}{job.progress.totalPeriods ? `/${job.progress.totalPeriods}` : ""}
              </span>
            ) : null}
            {phaseLabel ? (
              <span className="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700 ring-1 ring-brand-200/70">
                {phaseLabel}
              </span>
            ) : null}
          </div>

          <p className="mt-1.5 text-xs sm:text-[13px] font-semibold leading-5 text-slate-700">
            {job.progress.message}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className={`text-lg font-extrabold tabular-nums ${isFailed ? "text-red-700" : isCompleted ? "text-emerald-700" : "text-brand-700"}`}>
            {percent}%
          </span>
        </div>
      </div>

      {/* 5-Stage Visual Pipeline Stepper */}
      <div className="mt-3 grid grid-cols-5 gap-1.5">
        {PIPELINE_MILESTONES.map((step) => {
          const isDone = activeMilestone > step.id;
          const isCurrent = activeMilestone === step.id && !isCompleted;
          return (
            <div key={step.id} className="min-w-0">
              <div
                className={`h-1.5 w-full rounded-full transition-all duration-300 ${
                  isDone
                    ? "bg-emerald-500"
                    : isCurrent
                      ? isFailed
                        ? "bg-red-500"
                        : "bg-brand-600 animate-pulse"
                      : "bg-slate-200"
                }`}
              />
              <div className="mt-1.5 flex items-center gap-1">
                {isDone ? (
                  <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <svg className="h-2.5 w-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </span>
                ) : (
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      isCurrent ? (isFailed ? "bg-red-500" : "bg-brand-600") : "bg-slate-300"
                    }`}
                  />
                )}
                <span
                  className={`truncate text-[10px] leading-tight ${
                    isDone
                      ? "font-semibold text-emerald-800"
                      : isCurrent
                        ? "font-bold text-slate-900"
                        : "font-medium text-slate-400"
                  }`}
                  title={step.label}
                >
                  {step.label}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Error Detail */}
      {job.error ? (
        <div className="mt-2.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
          <span className="font-bold">Lỗi ({job.error.code}): </span>
          <span>{job.error.message}</span>
          {isNonRetryable ? (
            <span className="mt-1 block text-[11px] text-red-700">
              Bước này đã đạt giới hạn thử lại tự động hoặc gặp lỗi chặn. Bạn có thể hủy yêu cầu để điểm lưu hoàn trả lượt sử dụng đã đặt trước nếu chưa hoàn thành giáo án.
            </span>
          ) : null}
        </div>
      ) : null}

      {/* Progress Bar & Actions */}
      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            isFailed ? "bg-red-500" : isCompleted ? "bg-emerald-500" : "bg-brand-600"
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>

      {!terminal ? (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 flex-1 text-[11px] leading-4 text-slate-500">
            Lưu ý: Đóng tab trình duyệt sẽ ngắt lượt gửi yêu cầu từ máy của bạn. Khi mở lại, tiến trình sẽ tiếp tục từ trạm lưu hợp lệ gần nhất.
            {isOcrPending ? " Nếu đang xử lý ảnh SGK, có thể cần giữ nguyên hoặc tải lại ảnh SGK tương ứng." : ""}
          </p>

          <div className="flex shrink-0 items-center gap-2">
            {!isActive && !isNonRetryable ? (
              <button
                type="button"
                onClick={onResume}
                className="min-h-[38px] rounded-xl bg-brand-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-brand-700 active:scale-[0.98]"
              >
                Tiếp tục tiến trình
              </button>
            ) : null}
            <button
              type="button"
              disabled={isCancelling}
              onClick={onCancel}
              className="min-h-[38px] rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:bg-red-50 hover:text-red-700 hover:ring-red-200 disabled:opacity-50"
            >
              {isCancelling ? "Đang hủy..." : "Hủy yêu cầu"}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
