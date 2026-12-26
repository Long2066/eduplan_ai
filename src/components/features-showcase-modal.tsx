"use client";

import React, { useEffect, useRef, useState } from "react";
import { MathText } from "@/components/math-text";

export interface FeaturesShowcaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenGuide?: () => void;
}

type FeaturePillar = {
  num: string;
  tag: string;
  title: string;
  desc: string;
};

export const FEATURE_PILLARS: FeaturePillar[] = [
  {
    num: "01",
    tag: "56 SGK & 56 SGV",
    title: "Kho học liệu tự động (1.438 bài dạy)",
    desc: "Chỉ cần chọn Lớp, Môn và bấm tên bài — hệ thống tự động nạp đúng trang SGK và đối chiếu ngầm trang Sách giáo viên tương ứng.",
  },
  {
    num: "02",
    tag: "CÔNG VĂN 2345",
    title: "Tiến trình 4 hoạt động & Bảng 2 cột GV–HS",
    desc: "Thiết kế kịch bản Khởi động → Khám phá → Luyện tập → Vận dụng khớp đúng 35 phút/tiết, rõ câu hỏi dẫn dắt, thao tác học sinh và sản phẩm.",
  },
  {
    num: "03",
    tag: "236 QUY TẮC AI",
    title: "Kiểm định sư phạm & Năng lực số TT 02/2025",
    desc: "Tự động rà soát chéo Yêu cầu cần đạt, chống suy diễn ngoài SGK, nhúng mẫu chữ 5 ô li chuẩn và tích hợp chỉ báo Năng lực số thực chất.",
  },
  {
    num: "04",
    tag: "WORD .DOCX A4",
    title: "Đối chiếu SGK song song & Xuất Word chuẩn in",
    desc: "Soát trực tiếp trang SGK gốc bên cạnh bản KHBD, tải file .docx phông Times New Roman 14pt kèm công thức Toán chỉnh sửa được.",
  },
];

const CYCLE_DURATION_MS = 4400;

function PillarStageVisual({ index }: { index: number }) {
  if (index === 0) {
    return (
      <div className="animate-fade-in flex flex-1 flex-col justify-between bg-slate-900 p-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="rounded-lg border border-blue-400/30 bg-blue-500/20 px-2.5 py-1 font-bold text-blue-300">
            Lớp 1 · Tiếng Việt · Tập một
          </span>
          <span className="rounded-full border border-emerald-400/30 bg-emerald-500/20 px-2.5 py-1 font-bold text-emerald-300">
            ✓ Tự động khớp 100% SGV
          </span>
        </div>

        <div className="my-3 flex items-center justify-center gap-4 sm:gap-5">
          <div className="space-y-1.5 text-center">
            <img
              src="/showcase/sgk-tv1-p14.webp"
              alt="Trang SGK Tiếng Việt 1"
              className="mx-auto h-40 sm:h-44 -rotate-2 rounded-lg border border-white/20 object-cover shadow-lg"
            />
            <span className="inline-block text-xs font-semibold text-slate-300">
              SGK trang 14–15
            </span>
          </div>
          <span aria-hidden="true" className="text-sm font-extrabold text-amber-300">
            ⇄
          </span>
          <div className="space-y-1.5 text-center">
            <img
              src="/showcase/sgv-tv1-p31.webp"
              alt="Trang Sách giáo viên Tiếng Việt 1"
              className="mx-auto h-40 sm:h-44 rotate-2 rounded-lg border border-white/20 object-cover shadow-lg"
            />
            <span className="inline-block text-xs font-semibold text-emerald-300">
              SGV trang 31–33
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl bg-white/10 px-4 py-2.5 text-xs">
          <span>56 cuốn SGK + 56 cuốn SGV Bộ sách Thống nhất</span>
          <span className="font-mono font-bold text-amber-300 tabular-nums">1.438 bài dạy</span>
        </div>
      </div>
    );
  }

  if (index === 1) {
    return (
      <div className="animate-fade-in flex flex-1 flex-col justify-between bg-white p-5 text-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-extrabold text-[#1f4e79]">
            CẤU TRÚC KẾ HOẠCH BÀI DẠY CÔNG VĂN 2345
          </span>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-700 tabular-nums">
            Tổng: 35 / 35 phút
          </span>
        </div>

        <div className="my-2 grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-2.5">
            <div className="font-extrabold text-blue-800">1. Khởi động</div>
            <div className="mt-0.5 font-mono font-semibold text-slate-600 tabular-nums">5 phút</div>
          </div>
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-2.5">
            <div className="font-extrabold text-indigo-800">2. Khám phá</div>
            <div className="mt-0.5 font-mono font-semibold text-slate-600 tabular-nums">15 phút</div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
            <div className="font-extrabold text-emerald-800">3. Luyện tập</div>
            <div className="mt-0.5 font-mono font-semibold text-slate-600 tabular-nums">10 phút</div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5">
            <div className="font-extrabold text-amber-800">4. Vận dụng</div>
            <div className="mt-0.5 font-mono font-semibold text-slate-600 tabular-nums">5 phút</div>
          </div>
        </div>

        <div className="editorial-a4-serif overflow-hidden rounded-xl border border-slate-800 text-xs">
          <div className="grid grid-cols-2 border-b border-slate-800 bg-[#d9eaf7] text-center font-bold">
            <div className="border-r border-slate-800 py-1.5">Hoạt động của giáo viên</div>
            <div className="py-1.5">Hoạt động của học sinh</div>
          </div>
          <div className="grid grid-cols-2 bg-white">
            <div className="space-y-1 border-r border-slate-800 p-2.5">
              <div className="font-bold">Hoạt động 2: Khám phá (15 phút)</div>
              <div>
                <strong>* Mục tiêu:</strong>{" "}
                <em>Nhận biết mối quan hệ giữa phép chia và phân số.</em>
              </div>
              <div>- GV tổ chức thảo luận nhóm 4 chia đều 3 hình tròn giấy...</div>
            </div>
            <div className="space-y-1 p-2.5">
              <div>- Nhóm 4 thao tác chia đều 3 hình tròn cho 4 bạn.</div>
              <div>
                - Đại diện nhóm nêu kết quả: Mỗi bạn nhận{" "}
                <MathText>{"\\(\\frac{3}{4}\\)"}</MathText> cái bánh.
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (index === 2) {
    return (
      <div className="animate-fade-in flex flex-1 flex-col justify-between bg-white p-5 text-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Hậu kiểm tự động &amp; Tự sửa lỗi cục bộ
          </span>
          <span className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white">
            ✓ 236 Quy tắc Sư phạm
          </span>
        </div>

        <div className="my-2 grid grid-cols-1 sm:grid-cols-12 items-center gap-3">
          <div className="sm:col-span-5 rounded-xl border border-slate-200 bg-slate-50 p-2 text-center">
            <img
              src="/showcase/handwriting-5oli.webp"
              alt="Mẫu chữ viết 5 ô li chuẩn tiểu học"
              className="mx-auto h-28 w-full object-contain"
            />
            <div className="mt-1 text-[11px] font-semibold text-slate-600">
              Mẫu chữ viết 5 ô li kiểm chứng
            </div>
          </div>
          <div className="sm:col-span-7 space-y-2 text-xs">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 font-semibold text-emerald-950">
              ✓ Chuỗi Mục tiêu → Nhiệm vụ → Sản phẩm → Đánh giá
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 font-semibold text-emerald-950">
              ✓ Chống suy diễn ngữ liệu ngoài trang SGK đã nạp
            </div>
            <div className="rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-2 font-semibold text-blue-950">
              ✓ Năng lực số TT 02/2025: Học sinh trực tiếp thao tác
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-slate-100 px-3.5 py-2 text-xs text-slate-600">
          Mỗi giáo án xuất ra đều đính kèm <strong>Báo cáo thẩm định sư phạm</strong> minh bạch từng tiêu chí.
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in flex flex-1 flex-col justify-between bg-slate-900 p-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-slate-300">
          Chế độ Đối chiếu SGK gốc song song &amp; Xuất Word
        </span>
        <span className="rounded-lg bg-blue-600 px-2.5 py-1 font-bold text-white">
          Tải .DOCX chuẩn in
        </span>
      </div>

      <div className="my-2 grid grid-cols-1 sm:grid-cols-2 items-center gap-3">
        <div className="rounded-xl bg-white/10 p-2 text-center">
          <img
            src="/showcase/sgk-toan4-p22.webp"
            alt="Trang SGK Toán 4 gốc"
            className="mx-auto h-36 sm:h-40 rounded border border-white/20 object-cover"
          />
          <div className="mt-1 text-[11px] text-slate-300">Trang SGK gốc đối chiếu</div>
        </div>

        <div className="editorial-a4-serif space-y-2 rounded-xl bg-white p-3.5 text-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 pb-1.5 font-sans text-xs">
            <span className="font-extrabold text-blue-700">Microsoft Word</span>
            <span className="font-mono text-slate-400">Times New Roman 14pt</span>
          </div>
          <div className="text-xs font-bold text-[#1f4e79]">BÀI 54: PHÂN SỐ (TIẾT 1)</div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 py-2 text-center text-sm font-bold">
            <MathText>{"\\(3 : 4 = \\frac{3}{4}\\; ; \\; 5 : 4 = \\frac{5}{4}\\)"}</MathText>
          </div>
          <div className="font-sans text-xs font-semibold text-emerald-700">
            ✓ Công thức OMML &amp; Ảnh học liệu nhúng sẵn
          </div>
        </div>
      </div>

      <div className="text-xs text-slate-300">
        Chuẩn khổ giấy A4, sẵn sàng chỉnh sửa tên trường / giáo viên và in nộp tổ chuyên môn.
      </div>
    </div>
  );
}

export function FeaturesShowcaseModal({
  isOpen,
  onClose,
  onOpenGuide,
}: FeaturesShowcaseModalProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const isHoveredRef = useRef(false);
  const elapsedMsRef = useRef(0);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveIdx(0);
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
        if (elapsedMsRef.current >= CYCLE_DURATION_MS) {
          elapsedMsRef.current = 0;
          setActiveIdx((prev) => (prev + 1) % FEATURE_PILLARS.length);
        }
      }

      if (progressBarRef.current) {
        const p = Math.min(1, Math.max(0, elapsedMsRef.current / CYCLE_DURATION_MS));
        progressBarRef.current.style.transform = `scaleX(${p.toFixed(3)})`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="features-showcase-title"
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-3 sm:p-5 backdrop-blur-sm animate-fade-in"
    >
      <section
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-slate-900/10 animate-scale-in"
      >
        {/* Header */}
        <header className="flex items-center justify-between gap-4 border-b border-slate-100 bg-slate-50/80 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-600">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
              EduPlan AI · Hệ sinh thái công nghệ sư phạm
            </span>
            <h2
              id="features-showcase-title"
              className="mt-0.5 text-lg sm:text-xl font-extrabold leading-tight text-slate-900"
            >
              4 Trụ cột tạo Kế hoạch bài dạy Tiểu học chuẩn xác
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tính năng"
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
          className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 sm:p-6 md:grid-cols-12 items-stretch"
        >
          {/* Left Interactive Pillar Selector */}
          <div className="flex flex-col justify-between gap-2.5 md:col-span-5">
            {FEATURE_PILLARS.map((pillar, idx) => {
              const isCurrent = idx === activeIdx;
              return (
                <button
                  key={pillar.num}
                  type="button"
                  onClick={() => {
                    setActiveIdx(idx);
                    elapsedMsRef.current = 0;
                  }}
                  className={`relative overflow-hidden rounded-2xl border p-3.5 text-left transition-all ${
                    isCurrent
                      ? "border-blue-600 bg-blue-50/50 shadow-sm"
                      : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <span
                    className={`block text-xs font-extrabold uppercase tracking-wider ${
                      isCurrent ? "text-blue-700" : "text-slate-400"
                    }`}
                  >
                    {pillar.num} · {pillar.tag}
                  </span>
                  <h3 className="mt-1 text-sm font-bold leading-snug text-slate-900">
                    {pillar.title}
                  </h3>
                  {isCurrent ? (
                    <>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{pillar.desc}</p>
                      <div className="absolute inset-x-0 bottom-0 h-[2.5px] bg-blue-100">
                        <div
                          ref={progressBarRef}
                          className="h-full origin-left bg-blue-600 will-change-transform"
                          style={{ transform: "scaleX(0)" }}
                        />
                      </div>
                    </>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Right Live Visual Stage */}
          <div className="flex min-h-[320px] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-50 md:col-span-7">
            <PillarStageVisual index={activeIdx} />
          </div>
        </div>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/80 px-5 py-3.5 sm:px-6 text-xs text-slate-500">
          <span className="hidden sm:inline">
            Rê chuột lên tính năng bất kỳ để giữ màn hình minh họa · Tự động chuyển cảnh mượt
          </span>
          <div className="flex w-full sm:w-auto items-center justify-end gap-2">
            {onOpenGuide ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenGuide();
                }}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 shadow-sm transition-all hover:bg-slate-50 active:scale-[0.98]"
              >
                Xem Hướng dẫn 4 bước &rarr;
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-blue-600 px-5 py-2 text-xs sm:text-sm font-bold text-white shadow-sm transition-all hover:bg-blue-700 active:scale-[0.98]"
            >
              Bắt đầu trải nghiệm
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
