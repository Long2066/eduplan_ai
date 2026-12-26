"use client";

import { useState } from "react";

type PreviewToolbarProps = {
  onExportWord: () => void;
  inline?: boolean;
  periodNumbers?: number[];
  canCompareSgk?: boolean;
  isComparingSgk?: boolean;
  onToggleCompareSgk?: () => void;
  isSamplePreview?: boolean;
  onCloseSample?: () => void;
};

export function PreviewToolbar({
  onExportWord,
  inline = false,
  periodNumbers = [],
  canCompareSgk = false,
  isComparingSgk = false,
  onToggleCompareSgk,
  isSamplePreview = false,
  onCloseSample,
}: PreviewToolbarProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleConfirmExport = () => {
    setConfirmOpen(false);
    onExportWord();
  };

  function jumpToPeriod(periodNumber: number) {
    const el = document.getElementById(`period-page-${periodNumber}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <>
      <div className={inline ? "flex shrink-0" : "mt-3 flex shrink-0"}>
        <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl bg-white px-3 py-2 shadow-sm ring-1 ring-slate-900/10">
          {/* Left: Document context + Period Quick-Jump + Compare SGK */}
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {isSamplePreview ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-700 ring-1 ring-brand-200">
                Bản mẫu minh họa
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Kế hoạch bài dạy A4
              </span>
            )}

            {periodNumbers.length > 1 ? (
              <div className="flex items-center gap-1 rounded-xl bg-slate-100/90 p-0.5">
                {periodNumbers.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => jumpToPeriod(num)}
                    className="min-h-[32px] rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-white hover:text-brand-700 hover:shadow-xs tabular-nums"
                  >
                    Tiết {num}
                  </button>
                ))}
              </div>
            ) : null}

            {canCompareSgk && onToggleCompareSgk ? (
              <button
                type="button"
                onClick={onToggleCompareSgk}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition active:scale-[0.98] ${
                  isComparingSgk
                    ? "bg-brand-600 text-white shadow-xs"
                    : "bg-slate-50 text-slate-700 ring-1 ring-slate-200 hover:bg-brand-50/60 hover:text-brand-700 hover:ring-brand-200"
                }`}
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 4.5v15m6-15v15m-10.875 0h15.75c.621 0 1.125-.504 1.125-1.125V5.625c0-.621-.504-1.125-1.125-1.125H4.125C3.504 4.5 3 5.004 3 5.625v12.75c0 .621.504 1.125 1.125 1.125z" />
                </svg>
                <span>{isComparingSgk ? "Ẩn SGK đối chiếu" : "Đối chiếu SGK gốc"}</span>
              </button>
            ) : null}
          </div>

          {/* Right: Close Sample (if sample) + Primary Export Word CTA */}
          <div className="flex w-full sm:w-auto items-center justify-end gap-2">
            {isSamplePreview && onCloseSample ? (
              <button
                type="button"
                onClick={onCloseSample}
                className="min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
              >
                Đóng bản mẫu
              </button>
            ) : null}

            <button
              id="export-word-button"
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="flex min-h-[42px] sm:min-h-[38px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-[13px] font-bold text-white shadow-sm shadow-emerald-600/20 transition-all duration-200 hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 active:scale-[0.98]"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
              </svg>
              <span>Xuất Word (.docx)</span>
            </button>
          </div>
        </div>
      </div>

      {confirmOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-confirm-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-900/10">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200">
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <h3 id="export-confirm-title" className="text-base font-semibold leading-tight text-slate-900">
                  Xác nhận xuất Kế hoạch bài dạy
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Bạn chắc chắn muốn xuất bản kế hoạch bài dạy này? Sau khi xuất, vui lòng kiểm tra lại kĩ nội dung và điều chỉnh phù hợp với đối tượng học sinh trước khi dạy thật (nếu có).
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="min-h-[44px] sm:min-h-[38px] rounded-xl bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-400"
              >
                Kiểm tra lại
              </button>
              <button
                type="button"
                onClick={handleConfirmExport}
                className="min-h-[44px] sm:min-h-[38px] rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 active:scale-[0.98]"
              >
                Xác nhận xuất Word
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
