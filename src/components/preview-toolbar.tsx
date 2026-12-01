"use client";

import { useState } from "react";

type PreviewToolbarProps = {
  onExportWord: () => void;
  inline?: boolean;
};

export function PreviewToolbar({ onExportWord, inline = false }: PreviewToolbarProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleConfirmExport = () => {
    setConfirmOpen(false);
    onExportWord();
  };

  return (
    <>
      <div className={inline ? "flex shrink-0 justify-end" : "mt-3 flex shrink-0 justify-end"}>
        <div className="flex w-full sm:w-auto items-center justify-between sm:justify-end gap-2.5 rounded-xl border border-emerald-100 bg-emerald-50/50 p-2 sm:px-3 sm:py-1.5 shadow-sm">
          <span className="hidden sm:inline px-1 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            Xuất tệp
          </span>
          <button
            id="export-word-button"
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="flex min-h-[44px] sm:min-h-[38px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-[13px] font-bold text-white shadow-sm shadow-emerald-600/25 transition-all duration-200 hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 active:scale-[0.98]"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
            </svg>
            <span>Xuất Word (.docx)</span>
          </button>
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
