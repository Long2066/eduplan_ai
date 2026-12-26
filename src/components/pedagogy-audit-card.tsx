"use client";

import { useState } from "react";
import {
  auditPeriodPresentations,
  confidenceLabel,
  groupAuditIssues,
  lessonTypeLabel,
  visibleAuditChecks,
} from "@/lib/pedagogy-audit-presentation";
import type { PedagogyAudit } from "@/types/lesson";

type PedagogyAuditCardProps = {
  audit: PedagogyAudit | null;
  sgkPageCount?: number;
  sgvRange?: string;
  isSample?: boolean;
};

export function PedagogyAuditCard({
  audit,
  sgkPageCount = 0,
  sgvRange,
  isSample = false,
}: PedagogyAuditCardProps) {
  const [expanded, setExpanded] = useState(false);

  if (!audit) return null;

  const checks = visibleAuditChecks(audit.checks);
  const issueGroups = groupAuditIssues(audit.issues);
  const totalIssues = issueGroups.reduce((sum, g) => sum + g.issues.length, 0);
  const periods = auditPeriodPresentations(audit);
  const confidence = confidenceLabel(audit.classificationConfidence);
  const isCleanPass = (audit.status === "passed" || audit.status === "repaired") && totalIssues === 0;
  const hasBlockingErrors = (audit.findings || []).some((finding) => finding.severity === "error");
  const isAdvisoryOnly = !isCleanPass && !hasBlockingErrors;
  const hasDetails = checks.length > 0 || totalIssues > 0 || periods.length > 0;

  return (
    <section
      id="pedagogy-audit-card"
      className={`mb-2.5 shrink-0 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 transition-all ${
        isCleanPass
          ? "ring-emerald-200/90"
          : isAdvisoryOnly
            ? "ring-sky-200/90"
            : "ring-amber-200/90"
      }`}
      role="status"
      aria-live="polite"
    >
      {/* Compact Executive Summary Row */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 ${
          isCleanPass
            ? "bg-gradient-to-r from-emerald-50/80 via-white to-slate-50/50"
            : isAdvisoryOnly
              ? "bg-gradient-to-r from-sky-50/75 via-white to-slate-50/50"
              : "bg-gradient-to-r from-amber-50/70 via-white to-slate-50/50"
        }`}
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          {/* Status Icon + Label */}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${
              isCleanPass
                ? "bg-emerald-600 text-white shadow-xs"
                : isAdvisoryOnly
                  ? "bg-sky-600 text-white shadow-xs"
                  : "bg-amber-600 text-white shadow-xs"
            }`}
          >
            {isCleanPass || isAdvisoryOnly ? (
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.6}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
            )}
            <span>
              {isSample
                ? "Hồ sơ kiểm định mẫu"
                : isCleanPass
                  ? "Đạt kiểm định sư phạm CV 2345"
                  : isAdvisoryOnly
                    ? `Đã kiểm định CV 2345 · ${totalIssues} gợi ý cho GV`
                    : `Đã kiểm định · ${totalIssues} điểm GV nên rà soát`}
            </span>
          </span>

          {/* Trust Evidence Pills */}
          {audit.repairApplied ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-700 ring-1 ring-brand-200/80">
              Đã tự sửa lỗi cục bộ
            </span>
          ) : null}

          {sgkPageCount > 0 ? (
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums">
              SGK: {sgkPageCount} trang
            </span>
          ) : null}

          {sgvRange ? (
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/70">
              Đối chiếu SGV ({sgvRange})
            </span>
          ) : null}

          {audit.lessonType ? (
            <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
              <span>{lessonTypeLabel(audit.lessonType)}</span>
              {confidence ? <span className="text-slate-400">· {confidence}</span> : null}
            </span>
          ) : null}
        </div>

        {/* Expand / Collapse Button */}
        {hasDetails ? (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <span>
              {expanded
                ? "Thu gọn"
                : `Chi tiết kiểm định${checks.length > 0 ? ` (${checks.length})` : ""}`}
            </span>
            <svg
              className={`h-3.5 w-3.5 text-slate-500 transition-transform ${expanded ? "rotate-180" : ""}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
            </svg>
          </button>
        ) : null}
      </div>

      {/* Expandable Verification Drawer */}
      {expanded && hasDetails ? (
        <div className="space-y-3 border-t border-slate-100 bg-slate-50/50 px-4 py-3 text-xs">
          {checks.length > 0 ? (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Tiêu chí sư phạm đã đối chiếu
              </p>
              <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                {checks.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 rounded-lg bg-white px-2.5 py-1.5 text-slate-700 ring-1 ring-slate-900/5">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                      <svg className="h-2.5 w-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    </span>
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {periods.length > 0 ? (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Phân loại chuyên môn từng tiết
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {periods.map((p) => (
                  <span
                    key={p.periodNumber}
                    className="rounded-lg bg-white px-2.5 py-1 font-semibold text-slate-700 ring-1 ring-slate-200 tabular-nums"
                  >
                    Tiết {p.periodNumber}: {p.lessonTypeLabel}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {totalIssues > 0 ? (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                Điểm gợi ý giáo viên rà soát trước khi dạy thật
              </p>
              <div className="mt-1.5 space-y-1.5">
                {issueGroups.map((group) => (
                  <div key={group.label} className="rounded-xl bg-amber-50/70 p-2.5 ring-1 ring-amber-200/70">
                    <p className="font-bold text-amber-900">{group.label}</p>
                    <ul className="mt-1 space-y-0.5 text-amber-900/90">
                      {group.issues.map((issue, idx) => (
                        <li key={idx} className="leading-relaxed">• {issue}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <p className="text-[11px] text-slate-500">
            Lưu ý chuyên môn: Giáo viên luôn rà soát ngữ liệu, nhịp độ thời gian và điều chỉnh phù hợp đặc điểm học sinh lớp mình trước khi giảng dạy.
          </p>
        </div>
      ) : null}
    </section>
  );
}
