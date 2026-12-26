"use client";

import React, { useEffect, useRef } from "react";

const VERTICAL_SCROLL_PX_PER_SEC = 30;

type StandardAccent = "brand" | "sky" | "emerald" | "indigo";

type PedagogyStandardCard = {
  id: string;
  code: string;
  category: string;
  title: string;
  summary: string;
  metric: string;
  accent: StandardAccent;
  icon: React.ReactNode;
};

const ACCENT_STYLES: Record<
  StandardAccent,
  { surface: string; iconBg: string; codeBadge: string; metricText: string }
> = {
  brand: {
    surface: "from-brand-50/90 via-white to-sky-50/50 ring-brand-200/70",
    iconBg: "bg-brand-600 text-white shadow-xs",
    codeBadge: "bg-brand-100/90 text-brand-800",
    metricText: "text-brand-700",
  },
  sky: {
    surface: "from-sky-50/90 via-white to-brand-50/40 ring-sky-200/70",
    iconBg: "bg-sky-600 text-white shadow-xs",
    codeBadge: "bg-sky-100/90 text-sky-800",
    metricText: "text-sky-700",
  },
  emerald: {
    surface: "from-emerald-50/85 via-white to-teal-50/40 ring-emerald-200/70",
    iconBg: "bg-emerald-600 text-white shadow-xs",
    codeBadge: "bg-emerald-100/90 text-emerald-800",
    metricText: "text-emerald-700",
  },
  indigo: {
    surface: "from-indigo-50/85 via-white to-brand-50/40 ring-indigo-200/70",
    iconBg: "bg-indigo-600 text-white shadow-xs",
    codeBadge: "bg-indigo-100/90 text-indigo-800",
    metricText: "text-indigo-700",
  },
};

const PEDAGOGY_STANDARD_ITEMS: PedagogyStandardCard[] = [
  {
    id: "std-cv2345",
    code: "CV 2345/BGDĐT-GDTH",
    category: "Cơ sở pháp lý",
    title: "Chuẩn cấu trúc Kế hoạch bài dạy Tiểu\u00A0học",
    summary:
      "Thiết kế đủ 4 pha Khởi động – Khám phá – Luyện tập – Vận dụng với bảng 2 cột Hoạt động GV và Hoạt động HS song\u00A0hành.",
    metric: "4 pha · 2 cột GV–HS",
    accent: "brand",
    icon: (
      <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
    ),
  },
  {
    id: "std-tt02",
    code: "TT 02/2025/TT-BGDĐT",
    category: "Năng lực số",
    title: "Tích hợp Khung Năng lực số Bậc 1 – Tiểu\u00A0học",
    summary:
      "Gắn mã năng lực số với nhiệm vụ thao tác thực tế, học liệu số và sản phẩm đánh giá được của học\u00A0sinh.",
    metric: "Khung NLS Bậc 1",
    accent: "sky",
    icon: (
      <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
      </svg>
    ),
  },
  {
    id: "std-thinking",
    code: "PHÁT TRIỂN TƯ DUY",
    category: "Năng lực đặc thù 13 môn",
    title: "Tích hợp phát triển tư duy bậc cao theo từng\u00A0môn",
    summary:
      "Thích ứng theo đặc thù 13 môn Tiểu học; chuyên sâu Toán với chuỗi trực quan CPA, đa cách giải, bắt lỗi sai & bài toán\u00A0mở.",
    metric: "13 môn · Chuyên sâu Toán CPA",
    accent: "indigo",
    icon: (
      <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 18v-5.25m0 0a6.01 6.01 0 001.5-.189m-1.5.189a6.01 6.01 0 01-1.5-.189m3.75 7.478a12.06 12.06 0 01-4.5 0m3.75 2.383a14.406 14.406 0 01-3 0M14.25 18v-.192c0-.983.658-1.823 1.508-2.316a7.5 7.5 0 10-7.517 0c.85.493 1.509 1.333 1.509 2.316V18" />
      </svg>
    ),
  },
  {
    id: "std-tt27",
    code: "TT 27/2020/TT-BGDĐT",
    category: "Đánh giá học sinh",
    title: "Đánh giá thường xuyên vì sự tiến\u00A0bộ",
    summary:
      "Xác định rõ sản phẩm học tập, tiêu chí thành công, dự kiến lỗi sai phổ biến và cách GV phản hồi hỗ trợ ngay tại\u00A0lớp.",
    metric: "Đánh giá thường xuyên",
    accent: "emerald",
    icon: (
      <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  {
    id: "std-gdpt2018",
    code: "CT GDPT 2018",
    category: "Kho ngữ liệu gốc",
    title: "Hệ thống hóa 56 SGK & 56 SGV lớp\u00A01–5",
    summary:
      "Phủ đủ 13 môn Tiểu học; chọn bài là tự động nạp đúng trang SGK gốc và đối chiếu SGV, giữ sát mạch kiến\u00A0thức.",
    metric: "13 môn · 56 SGK + 56 SGV",
    accent: "indigo",
    icon: (
      <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
      </svg>
    ),
  },
  {
    id: "std-audit",
    code: "KIỂM ĐỊNH SƯ PHẠM",
    category: "Hậu kiểm tự động",
    title: "Rà soát logic mục tiêu & thời lượng 35\u00A0phút",
    summary:
      "Tự động kiểm tra chéo 236 tiêu chí sư phạm, tính ăn khớp cặp hành động GV–HS và cân đối quỹ thời gian từng\u00A0tiết.",
    metric: "236 tiêu chí hậu kiểm",
    accent: "brand",
    icon: (
      <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
      </svg>
    ),
  },
  {
    id: "std-docx",
    code: "XUẤT WORD (.DOCX)",
    category: "Học liệu trực quan",
    title: "Cắt ảnh SGK sắc nét & đóng gói bản in\u00A0A4",
    summary:
      "Trích xuất tranh minh họa, mô hình toán, mẫu chữ ô li vào đúng bước GV trong file Word chuẩn Times New\u00A0Roman.",
    metric: "A4 chuẩn in · Ảnh High-DPI",
    accent: "emerald",
    icon: (
      <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    ),
  },
];

function StandardItemCard({ item }: { item: PedagogyStandardCard }) {
  const style = ACCENT_STYLES[item.accent];
  return (
    <article className="mb-4">
      <div
        className={`rounded-2xl bg-gradient-to-br p-3.5 shadow-2xs ring-1 transition-colors ${style.surface}`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${style.iconBg}`}
              aria-hidden="true"
            >
              {item.icon}
            </span>
            <div className="min-w-0">
              <span
                className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${style.codeBadge}`}
              >
                {item.code}
              </span>
              <p className="mt-0.5 truncate text-[10.5px] font-semibold text-slate-600">
                {item.category}
              </p>
            </div>
          </div>
        </div>

        <h4 className="mt-2.5 text-[13px] font-bold leading-snug text-slate-900 [text-wrap:balance]">
          {item.title}
        </h4>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-700 [text-wrap:pretty]">
          {item.summary}
        </p>

        <div className="mt-2.5 flex items-center gap-1.5 pt-1 text-[11px] font-bold">
          <span className="h-1.5 w-1.5 rounded-full bg-current opacity-75" aria-hidden="true" />
          <span className={style.metricText}>{item.metric}</span>
        </div>
      </div>
    </article>
  );
}

/**
 * Frameless, zero-chrome vertical Legal & Pedagogy Standards stream (strictly 2/3 width of Login card).
 * Flows smoothly upward from the bottom toward the top announcement bar with alpha fade mask,
 * presenting the verified regulatory & pedagogical foundations of EduPlan AI without off-topic web news.
 */
export function EducationNewsReel() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const batchARef = useRef<HTMLDivElement | null>(null);
  const offsetYRef = useRef(0);

  // Continuous 60fps upward stream (never pauses on mouse hover)
  useEffect(() => {
    if (typeof window === "undefined") return;

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtSec = Math.min(0.08, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const trackEl = trackRef.current;
      const batchAEl = batchARef.current;
      if (trackEl && batchAEl) {
        const batchHeight = batchAEl.offsetHeight;
        if (batchHeight > 40) {
          offsetYRef.current += VERTICAL_SCROLL_PX_PER_SEC * dtSec;
          if (offsetYRef.current >= batchHeight) {
            offsetYRef.current %= batchHeight;
          }
          trackEl.style.transform = `translateY(-${Math.round(offsetYRef.current)}px)`;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <aside
      aria-label="Cơ sở pháp lý và chuẩn sư phạm tích hợp EduPlan AI"
      className="auth-editorial-news edu-news-vertical-mask relative mx-auto h-[340px] w-full max-w-[340px] overflow-hidden lg:h-[calc(100dvh-134px)] lg:min-h-[480px] lg:max-h-[820px] lg:max-w-none"
    >
      <div ref={trackRef} className="pt-2">
        <div ref={batchARef}>
          {PEDAGOGY_STANDARD_ITEMS.map((item) => (
            <StandardItemCard key={`std-a-${item.id}`} item={item} />
          ))}
        </div>

        <div aria-hidden="true">
          {PEDAGOGY_STANDARD_ITEMS.map((item) => (
            <StandardItemCard key={`std-b-${item.id}`} item={item} />
          ))}
        </div>
      </div>
    </aside>
  );
}
