"use client";

import React, { useEffect, useRef, useState } from "react";

export interface GuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type GuideStepItem = {
  num: string;
  badge: string;
  shortTitle: string;
  title: string;
  points: string[];
};

export const GUIDE_STEPS_V2: GuideStepItem[] = [
  {
    num: "01",
    badge: "Bước 1 · Khởi đầu",
    shortTitle: "Đăng nhập nhanh 1 chạm",
    title: "Đăng nhập nhanh trong 1 chạm",
    points: [
      "Chọn Tiếp tục với Google để vào thẳng Studio không cần nhớ mật khẩu.",
      "Hoặc đăng ký bằng Số điện thoại (ghi nhớ Mã khôi phục 6 số để tự đặt lại mật khẩu bất cứ lúc nào) hoặc Email.",
    ],
  },
  {
    num: "02",
    badge: "Bước 2 · Nạp bài tự động",
    shortTitle: "Chọn Lớp, Môn & Bài học",
    title: "Chọn Lớp, Môn & Bài học từ danh mục 1.438 bài",
    points: [
      "Chọn Lớp (1–5) và Môn học: toàn bộ danh sách bài dạy trong SGK hiện ra ngay lập tức.",
      "Bấm chọn bài cần soạn: hệ thống tự động nạp đủ trang SGK và Sách giáo viên (không cần gõ số trang thủ công).",
    ],
  },
  {
    num: "03",
    badge: "Bước 3 · Tinh chỉnh 1 thẻ",
    shortTitle: "Bật SGV & Năng lực số",
    title: "Bật tùy chọn Sách giáo viên & Năng lực số TT 02/2025",
    points: [
      "Mọi tùy chọn nằm gọn trên 1 thẻ duy nhất: gạt công tắc Bám sát Sách giáo viên và Tích hợp Năng lực số (TT 02/2025).",
      "Có thể ghi thêm yêu cầu riêng của lớp học rồi nhấn Tạo giáo án ngay.",
    ],
  },
  {
    num: "04",
    badge: "Bước 4 · Kiểm định & Xuất Word",
    shortTitle: "Đối chiếu SGK & Xuất Word",
    title: "Đối chiếu SGK gốc song song & Tải file Word (.docx)",
    points: [
      "Bật chế độ Đối chiếu SGK gốc trên thanh công cụ để xem trang SGK đối ứng song song với tờ giáo án A4.",
      "Nhấn Xuất file Word (.docx) để tải bản giáo án chuẩn lề A4, đầy đủ công thức Toán và hình cắt học liệu SGK.",
    ],
  },
];

const STEP_CYCLE_MS = 4600;

function GuideStepSimulator({ stepIndex }: { stepIndex: number }) {
  if (stepIndex === 0) {
    return (
      <div className="animate-fade-in mx-auto w-full max-w-sm space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="text-center text-sm font-extrabold text-slate-900">
          Đăng nhập vào EduPlan AI
        </div>
        <div className="rounded-xl bg-blue-600 py-2.5 text-center text-xs font-bold text-white shadow-sm">
          G &nbsp;Tiếp tục với Google (Khuyên dùng)
        </div>
        <div className="grid grid-cols-2 gap-2 text-center text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50 py-2 font-semibold text-slate-700">
            Email &amp; Mật khẩu
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 py-2 font-semibold text-slate-700">
            SĐT + Mã 6 số
          </div>
        </div>
      </div>
    );
  }

  if (stepIndex === 1) {
    return (
      <div className="animate-fade-in space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-sm">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-blue-200 bg-blue-50/50 px-3 py-2 font-bold text-slate-900">
            Lớp: Lớp 4 ▾
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50/50 px-3 py-2 font-bold text-slate-900">
            Môn: Toán ▾
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-blue-600 bg-blue-50/40 px-3 py-2">
            <div className="min-w-0">
              <div className="truncate font-bold text-slate-900">
                ✓ Bài 54. Phân số và phép chia số tự nhiên
              </div>
              <div className="text-[11px] font-semibold text-emerald-700">
                Đã tự nạp đủ trang SGK &amp; đối chiếu trang SGV
              </div>
            </div>
            <span className="shrink-0 rounded-md bg-blue-600 px-2 py-0.5 font-bold text-white tabular-nums">
              2 tiết
            </span>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-1.5 text-slate-500">
            <span className="truncate">Bài 55. Tính chất cơ bản của phân số</span>
            <span className="shrink-0 tabular-nums">2 tiết</span>
          </div>
        </div>
      </div>
    );
  }

  if (stepIndex === 2) {
    return (
      <div className="animate-fade-in space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-sm">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-slate-50 px-3.5 py-2.5">
          <span className="font-bold text-slate-800">Bám sát Sách giáo viên (SGV tự động)</span>
          <span
            aria-hidden="true"
            className="flex h-5 w-10 shrink-0 items-center justify-end rounded-full bg-blue-600 px-0.5"
          >
            <span className="h-4 w-4 rounded-full bg-white shadow" />
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-slate-50 px-3.5 py-2.5">
          <span className="font-bold text-slate-800">
            Tích hợp Năng lực số (TT 02/2025/TT-BGDĐT)
          </span>
          <span
            aria-hidden="true"
            className="flex h-5 w-10 shrink-0 items-center justify-end rounded-full bg-blue-600 px-0.5"
          >
            <span className="h-4 w-4 rounded-full bg-white shadow" />
          </span>
        </div>
        <div className="rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 py-2.5 text-center text-xs font-bold text-white shadow-sm">
          Tạo giáo án ngay &rarr;
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-700">
          ✓ Đạt kiểm định CV 2345
        </span>
        <div className="flex items-center gap-1.5">
          <span className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-bold text-blue-700">
            Đối chiếu SGK gốc
          </span>
          <span className="rounded-lg bg-blue-600 px-3 py-1 font-bold text-white shadow-sm">
            Xuất Word (.docx)
          </span>
        </div>
      </div>
      <div className="grid grid-cols-2 items-center gap-2.5">
        <img
          src="/showcase/sgk-toan4-p22.webp"
          alt="Trang SGK Toán 4 đối chiếu"
          className="h-28 w-full rounded-lg border border-slate-200 object-cover"
        />
        <div className="editorial-a4-serif h-28 rounded-lg border border-slate-300 bg-white p-2.5">
          <div className="text-center font-bold text-[#1f4e79]">KẾ HOẠCH BÀI DẠY</div>
          <div className="mt-1 grid grid-cols-2 border border-slate-800 text-[10px]">
            <div className="border-r border-slate-800 bg-[#d9eaf7] py-0.5 text-center font-bold">
              HĐ GV
            </div>
            <div className="bg-[#d9eaf7] py-0.5 text-center font-bold">HĐ HS</div>
          </div>
          <div className="mt-1.5 font-sans text-[10.5px] font-medium text-slate-500">
            Chuẩn Times New Roman 14pt...
          </div>
        </div>
      </div>
    </div>
  );
}

export function GuideModal({ isOpen, onClose }: GuideModalProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const isHoveredRef = useRef(false);
  const elapsedMsRef = useRef(0);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStepIdx(0);
    elapsedMsRef.current = 0;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || typeof window === "undefined") return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtMs = Math.min(80, Math.max(0, now - lastTs));
      lastTs = now;

      if (!isHoveredRef.current) {
        elapsedMsRef.current += dtMs;
        if (elapsedMsRef.current >= STEP_CYCLE_MS) {
          elapsedMsRef.current = 0;
          setStepIdx((prev) => (prev + 1) % GUIDE_STEPS_V2.length);
        }
      }

      if (progressBarRef.current) {
        const p = Math.min(1, Math.max(0, elapsedMsRef.current / STEP_CYCLE_MS));
        progressBarRef.current.style.transform = `scaleX(${p.toFixed(3)})`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isOpen]);

  if (!isOpen) return null;

  const currentStep = GUIDE_STEPS_V2[stepIdx];

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-3 sm:p-5 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
    >
      <section
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-slate-900/10 animate-scale-in"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <header className="flex items-center justify-between gap-4 border-b border-slate-100 bg-slate-50/80 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              Quy trình mới tinh gọn · Không cần chọn trang thủ công
            </span>
            <h2
              id="guide-modal-title"
              className="mt-0.5 text-lg sm:text-xl font-extrabold leading-tight text-slate-900"
            >
              Hướng dẫn soạn giáo án trong 4 bước
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hướng dẫn"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-xl font-bold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            &times;
          </button>
        </header>

        {/* Body */}
        <div
          onMouseEnter={() => {
            isHoveredRef.current = true;
          }}
          onMouseLeave={() => {
            isHoveredRef.current = false;
          }}
          className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6"
        >
          {/* 4-Step Interactive Stepper */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4" role="tablist" aria-label="Các bước hướng dẫn">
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
                  className={`relative min-h-[56px] overflow-hidden rounded-2xl border p-3 text-left transition-all ${
                    isCurrent
                      ? "border-blue-600 bg-blue-50/60 shadow-sm"
                      : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <div
                    className={`text-xs font-extrabold ${
                      isCurrent ? "text-blue-700" : "text-slate-400"
                    }`}
                  >
                    BƯỚC {st.num}
                  </div>
                  <div className="mt-0.5 truncate text-xs sm:text-[13px] font-bold text-slate-900">
                    {st.shortTitle}
                  </div>
                  {isCurrent ? (
                    <div className="absolute inset-x-0 bottom-0 h-[2.5px] bg-blue-100">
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

          {/* Active Step Detail + Live Simulated Studio Stage */}
          <div className="grid min-h-[270px] grid-cols-1 items-center gap-5 rounded-2xl border border-slate-200/90 bg-slate-50/80 p-5 md:grid-cols-12">
            <div className="space-y-2.5 md:col-span-5">
              <span className="inline-flex items-center rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                {currentStep.badge}
              </span>
              <h3 className="text-base sm:text-lg font-extrabold leading-snug text-slate-900">
                {currentStep.title}
              </h3>
              <ul className="space-y-2 text-xs sm:text-[13px] leading-relaxed text-slate-600">
                {currentStep.points.map((pt, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span aria-hidden="true" className="mt-0.5 font-bold text-emerald-600">
                      ✓
                    </span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="md:col-span-7">
              <GuideStepSimulator stepIndex={stepIdx} />
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/80 px-5 py-3.5 sm:px-6 text-xs text-slate-500">
          <div className="flex items-center gap-2">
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
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-blue-600 px-5 py-2 text-xs sm:text-sm font-bold text-white shadow-sm transition-all hover:bg-blue-700 active:scale-[0.98]"
          >
            Đã hiểu &amp; Đóng
          </button>
        </footer>
      </section>
    </div>
  );
}
