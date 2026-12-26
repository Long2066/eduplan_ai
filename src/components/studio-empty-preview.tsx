"use client";

import { useEffect, useState } from "react";
import { assetPreviewUrl } from "@/lib/client-image-processing";
import type { UploadedAsset } from "@/types/lesson";

export type SelectedLessonSummary = {
  title: string;
  bookTitle?: string;
  sgkRange?: string;
  sgvRange?: string;
  sgvPageCount?: number;
  periods?: number;
};

type StudioEmptyPreviewProps = {
  uploadedAssets?: UploadedAsset[];
  selectedLesson?: SelectedLessonSummary | null;
  useTeacherGuide?: boolean;
  onLoadSampleLesson?: () => void;
};

export function StudioEmptyPreview({
  uploadedAssets = [],
  selectedLesson,
  useTeacherGuide = true,
  onLoadSampleLesson,
}: StudioEmptyPreviewProps) {
  const [activeAssetIndex, setActiveAssetIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setActiveAssetIndex(0);
    setZoomed(false);
  }, [uploadedAssets.length, selectedLesson?.title]);

  // STATE A: Lesson / SGK pages are already loaded → Live Textbook & SGV Inspector
  if (uploadedAssets.length > 0) {
    const safeIdx = Math.min(activeAssetIndex, uploadedAssets.length - 1);
    const activeAsset = uploadedAssets[safeIdx]!;
    const previewSrc = assetPreviewUrl(activeAsset);

    return (
      <section className="flex h-full min-h-[460px] flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/10">
        {/* Top Inspector Bar */}
        <div className="shrink-0 border-b border-slate-100 bg-slate-50/90 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Đã nạp {uploadedAssets.length} trang SGK
                </span>
                {selectedLesson?.sgvPageCount && selectedLesson.sgvPageCount > 0 && useTeacherGuide ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700 ring-1 ring-brand-200">
                    SGV tự động đối chiếu ({selectedLesson.sgvRange || `${selectedLesson.sgvPageCount} trang`})
                  </span>
                ) : null}
              </div>
              <h2 className="mt-1.5 truncate text-sm font-bold text-slate-900">
                {selectedLesson?.title || "Tài liệu SGK đã nạp sẵn sàng cho AI"}
              </h2>
              {selectedLesson?.bookTitle ? (
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {selectedLesson.bookTitle}
                  {selectedLesson.sgkRange ? ` · SGK ${selectedLesson.sgkRange}` : ""}
                </p>
              ) : null}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 hover:text-slate-900"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 1010.5 18a7.5 7.5 0 006.15-3.35z" />
                </svg>
                <span>{zoomed ? "Thu vừa khung" : "Phóng to đọc chữ"}</span>
              </button>
            </div>
          </div>

          {/* Page Tabs */}
          {uploadedAssets.length > 1 ? (
            <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {uploadedAssets.map((asset, idx) => {
                const active = idx === safeIdx;
                const label = asset.taphuanPage ? `Trang ${asset.taphuanPage}` : `Ảnh ${idx + 1}`;
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => setActiveAssetIndex(idx)}
                    className={`min-h-[36px] shrink-0 rounded-lg px-3 py-1 text-xs font-semibold transition tabular-nums ${
                      active
                        ? "bg-slate-900 text-white shadow-xs"
                        : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Crisp Textbook Canvas */}
        <div className="min-h-0 flex-1 overflow-auto bg-slate-100/80 p-4">
          <div className="mx-auto flex justify-center">
            {previewSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewSrc}
                alt={activeAsset.name}
                onClick={() => setZoomed((z) => !z)}
                className={`cursor-zoom-in rounded-xl bg-white shadow-md ring-1 ring-slate-900/10 transition-all duration-200 ${
                  zoomed ? "w-full max-w-[920px] cursor-zoom-out" : "max-h-[540px] w-auto max-w-full object-contain"
                }`}
              />
            ) : (
              <div className="flex h-64 w-full max-w-md items-center justify-center rounded-xl bg-white text-sm text-slate-400 ring-1 ring-slate-200">
                Không hiển thị được ảnh xem trước
              </div>
            )}
          </div>
        </div>

        {/* Ready Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-white px-4 py-2.5 text-xs">
          <span className="text-slate-600">
            Đang xem <strong className="text-slate-900">{activeAsset.name}</strong> ({safeIdx + 1}/{uploadedAssets.length})
          </span>
          <span className="font-semibold text-brand-700">
            Bấm &ldquo;Tạo giáo án ngay&rdquo; ở cột trái để AI soạn KHBD chuẩn CV 2345 →
          </span>
        </div>
      </section>
    );
  }

  // STATE B: Fresh Workspace → Authoritative EduPlan AI Studio Overview
  return (
    <section className="flex h-full min-h-[460px] flex-col justify-between overflow-y-auto rounded-2xl bg-white p-5 sm:p-7 shadow-sm ring-1 ring-slate-900/10">
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center">
        {/* Institutional Badge */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-brand-700 ring-1 ring-brand-200/80">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-600" />
            EduPlan AI · Studio KHBD Tiểu học
          </span>
          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/70">
            Chuẩn CV 2345 &amp; GDPT 2018
          </span>
        </div>

        <h2 className="mt-4 text-xl sm:text-[24px] lg:text-[26px] lg:whitespace-nowrap font-extrabold tracking-tight text-slate-900 leading-tight [text-wrap:balance]">
          Soạn Kế hoạch bài dạy bám sát SGK &amp; Sách giáo&nbsp;viên
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-slate-600 [text-wrap:pretty]">
          Không còn phải tìm và chụp từng trang sách. Chỉ cần chọn <strong>Lớp</strong> và <strong>Môn học</strong> bên trái, toàn bộ bài học sẽ hiện ra — bấm chọn bài để nạp tự động đúng trang SGK + SGV và kiểm định sư phạm trước khi xuất&nbsp;Word.
        </p>

        {/* 3 Real KPI Trust Cards */}
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-slate-50/90 p-4 ring-1 ring-slate-900/5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Kho học liệu số</p>
            <p className="mt-1.5 whitespace-nowrap text-xl font-extrabold text-slate-900 tabular-nums">56 SGK + 56 SGV</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 [text-wrap:pretty]">
              1.438 bài học Lớp 1–5 tự động định vị trang&nbsp;sách.
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50/90 p-4 ring-1 ring-slate-900/5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Kiểm định tự động</p>
            <p className="mt-1.5 whitespace-nowrap text-xl font-extrabold text-brand-700 tabular-nums">CV 2345 · 4 pha</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 [text-wrap:pretty]">
              Khớp mục tiêu, thời lượng 35&apos;/tiết &amp; đối thoại 1:1&nbsp;GV–HS.
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50/90 p-4 ring-1 ring-slate-900/5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Đầu ra chuẩn in</p>
            <p className="mt-1.5 whitespace-nowrap text-xl font-extrabold text-emerald-700">Word (.docx)</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 [text-wrap:pretty]">
              Bảng 2 cột GV–HS, công thức toán &amp; minh họa&nbsp;SGK.
            </p>
          </div>
        </div>

        {/* 3-Step Visual Workflow Strip */}
        <div className="mt-5 rounded-2xl bg-slate-50/70 p-4 ring-1 ring-slate-900/5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Quy trình 3 bước nhanh</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {[
              { num: "01", title: "Chọn Lớp & Môn", desc: "Danh mục toàn bộ bài học tự động tải\u00A0ngay." },
              { num: "02", title: "Bấm chọn 1 bài", desc: "Tự nạp đúng trang SGK và gắn trang\u00A0SGV." },
              { num: "03", title: "Tạo & Xuất Word", desc: "Kiểm định sư phạm, đối chiếu SGK rồi tải\u00A0.docx." },
            ].map((step) => (
              <div key={step.num} className="flex items-start gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-[11px] font-extrabold text-white tabular-nums">
                  {step.num}
                </span>
                <div className="min-w-0">
                  <p className="whitespace-nowrap text-xs font-bold text-slate-900">{step.title}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 [text-wrap:pretty]">{step.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Interactive Sample Lesson CTA */}
        {onLoadSampleLesson ? (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-brand-50/90 via-white to-emerald-50/70 p-4 ring-1 ring-brand-200/70">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-900 [text-wrap:balance]">
                Muốn kiểm chứng chất lượng giáo án A4 trước khi&nbsp;soạn?
              </p>
              <p className="mt-0.5 text-xs text-slate-600 [text-wrap:pretty]">
                Mở nhanh bản mẫu <strong>Toán Lớp 4 — Bài 54. Phân số và phép chia số tự&nbsp;nhiên</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={onLoadSampleLesson}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.98]"
            >
              <svg className="h-4 w-4 text-sky-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <span>Xem thử giáo án mẫu</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* Subtle Academic Attribution Footer */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-400">
        <span>Học liệu tham chiếu từ cổng tập huấn NXBGDVN (taphuan.nxbgd.vn)</span>
        <span>Hỗ trợ tích hợp Năng lực số TT 02/2025/TT-BGDĐT</span>
      </div>
    </section>
  );
}
