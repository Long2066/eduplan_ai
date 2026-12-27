"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { ensureNonEmptyOutcomes, lessonHeadingTitle, sanitizeMaterialList } from "@/lib/lesson-format";
import { isSpecificLessonTitle } from "@/lib/lesson-title";
import { activityDocumentBlock, lessonDocumentHeading, normalizedPeriods } from "@/lib/lesson-document-model";
import { lessonNeedsAdjustment, lessonValidationLabel } from "@/lib/lesson-validation-status";
import { assetPreviewUrl } from "@/lib/client-image-processing";
import { MathText } from "@/components/math-text";
import { StudioEmptyPreview, type SelectedLessonSummary } from "@/components/studio-empty-preview";
import { LiveGenerationPipeline } from "@/components/live-generation-pipeline";
import type { LiveGenerationProgressEvent } from "@/lib/generation/live-progress";
import type { LessonActivity, LessonInput, LessonPlan, PeriodPlan, UploadedAsset } from "@/types/lesson";

type ActivityDisplayMode = { compact: boolean; concise?: boolean };

type LessonPreviewProps = {
  lesson: LessonPlan | null;
  isGenerating?: boolean;
  lessonInput?: Partial<LessonInput>;
  liveProgress?: LiveGenerationProgressEvent | null;
  liveProgressHistory?: Array<LiveGenerationProgressEvent & { elapsedSeconds: number }>;
  uploadedAssets?: UploadedAsset[];
  selectedLesson?: SelectedLessonSummary | null;
  useTeacherGuide?: boolean;
  onLoadSampleLesson?: () => void;
  showSgkComparison?: boolean;
  onCloseSgkComparison?: () => void;
  onCancelGeneration?: () => void;
  isCancellingGeneration?: boolean;
  stagedGenerationNote?: string;
};

const blank = "................................";

function List({ items }: { items: string[] }) {
  return (
    <ul className="a4-list">
      {items.map((item, index) => (
        <li key={`${item}-${index}`}>- <MathText>{item}</MathText></li>
      ))}
    </ul>
  );
}

function SectionList({ title, items, className = "" }: { title: string; items: string[]; className?: string }) {
  if (!items?.length) return null;
  return (
    <div className={`a4-section ${className}`.trim()}>
      <h2>{title}</h2>
      <ul className="a4-list">
        {items.map((item, index) => (
          <li key={`${title}-${index}`}>- <MathText>{item}</MathText></li>
        ))}
      </ul>
    </div>
  );
}

function ActivityDetailLines({ details }: { details: ReturnType<typeof activityDocumentBlock>["details"] }) {
  if (!details.length) return null;
  return (
    <div className="activity-detail-list">
      {details.map((detail) => (
        <p key={`${detail.label}-${detail.text}`} className={`activity-detail activity-detail-${detail.tone}`}>
          <strong>{detail.label}:</strong> <MathText>{detail.text}</MathText>
        </p>
      ))}
    </div>
  );
}

function A4Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="a4-section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function ActivityRow({ activity, index, displayMode }: { activity: LessonActivity; index: number; displayMode: ActivityDisplayMode }) {
  const block = activityDocumentBlock(activity, index, displayMode);
  const hasActionPairs = block.actionPairs.length > 0;

  return (
    <>
      <tr className={hasActionPairs ? "activity-heading-row" : "activity-heading-row activity-end-row"}>
        <td className="activity-heading-cell">
          <p className="activity-title">
            <MathText>{block.heading}</MathText>
          </p>
          <p><strong>* Mục tiêu:</strong> <em><MathText>{block.objective}</MathText></em></p>
          {block.products ? (
            <p className="learning-product"><strong>* Sản phẩm/đánh giá:</strong> <em><MathText>{block.products}</MathText></em></p>
          ) : null}
          <ActivityDetailLines details={block.details} />
          {block.unplacedVisuals && block.unplacedVisuals.length > 0 ? (
            <div className="my-2 space-y-2">
              {block.unplacedVisuals.map((vis, visIdx) => (
                <div key={vis.id || visIdx} className="p-1.5 bg-slate-50 border border-slate-200 rounded text-center">
                  <p className="text-xs font-semibold text-sky-800 mb-1">
                    {vis.caption?.includes("Mẫu chữ")
                      ? `* ${vis.caption}`
                      : `* Ảnh học liệu minh họa: ${vis.caption || "Hình ảnh minh họa"}`}
                  </p>
                  {vis.dataUrl ? (
                    <img
                      src={vis.dataUrl}
                      alt={vis.caption || "Ảnh SGK"}
                      className="max-w-[260px] mx-auto rounded shadow-sm border border-slate-200/60"
                    />
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
          <p>
            <strong className="blue-italic">* Cách tiến hành:</strong>
          </p>
        </td>
        <td className="activity-heading-cell activity-heading-empty" />
      </tr>
      {block.actionPairs.map((pair, pairIndex) => (
        <tr
          key={`${activity.phase}-${activity.title}-${pairIndex}`}
          className={`paired-action-row ${pairIndex === block.actionPairs.length - 1 ? "activity-end-row" : ""}`}
        >
          <td>
            <p style={{ whiteSpace: "pre-wrap" }}>- <MathText>{pair.teacher}</MathText></p>
            {pair.visual?.dataUrl ? (
              <div className="my-2.5 p-2 bg-slate-50/80 rounded-lg border border-slate-200/70 text-center shadow-xs">
                <img
                  src={pair.visual.dataUrl}
                  alt={pair.visual.caption || "Ảnh SGK"}
                  className="max-w-[300px] w-auto h-auto max-h-[200px] mx-auto rounded object-contain border border-slate-200 shadow-sm"
                />
                {pair.visual.caption ? (
                  <p className="mt-1 text-[11px] italic text-slate-500 font-sans">
                    {pair.visual.caption}
                  </p>
                ) : null}
              </div>
            ) : null}
          </td>
          <td>
            <p style={{ whiteSpace: "pre-wrap" }}>- <MathText>{pair.student}</MathText></p>
          </td>
        </tr>
      ))}
    </>
  );
}

function ActivityTable({ activities, displayMode, periodBanner }: { activities: LessonActivity[]; displayMode: ActivityDisplayMode; periodBanner?: string }) {
  return (
    <table className="lesson-table">
      {periodBanner ? (
        <thead>
          <tr>
            <th colSpan={2} className="bg-slate-100 text-center font-bold text-red-600 py-2 border border-slate-300">
              {periodBanner}
            </th>
          </tr>
        </thead>
      ) : null}
      <thead>
        <tr>
          <th>Hoạt động của giáo viên</th>
          <th>Hoạt động của học sinh</th>
        </tr>
      </thead>
      <tbody>
        {activities.map((activity, index) => (
          <ActivityRow key={`${activity.phase}-${activity.title}-${index}`} activity={activity} index={index} displayMode={displayMode} />
        ))}
      </tbody>
    </table>
  );
}

function LessonPeriodPage({
  lesson,
  period,
  isFirst = true,
  isLast = true,
  totalPeriods = 1,
}: {
  lesson: LessonPlan;
  period: PeriodPlan;
  isFirst?: boolean;
  isLast?: boolean;
  totalPeriods?: number;
}) {
  const heading = lessonDocumentHeading(lesson, period);
  const isMultiPeriod = totalPeriods > 1;
  const outcomes = ensureNonEmptyOutcomes(
    isMultiPeriod ? lesson.outcomes || period.outcomes : period.outcomes || lesson.outcomes,
    heading.lessonTitle,
  );
  const compact = lesson.meta?.plan === "free";
  const displayMode = {
    compact,
    concise: true,
  };

  if (!isFirst) {
    return (
      <article id={`period-page-${period.periodNumber}`} className="a4-page period-lesson">
        <header className="lesson-heading avoid-break text-center mb-6">
          <h3 className="text-center">
            {lessonHeadingTitle(heading.lessonTitle)}
          </h3>
        </header>

        <A4Section title="III. TIẾN TRÌNH DẠY HỌC (TIẾP THEO)">
          <ActivityTable activities={period.activities} displayMode={displayMode} periodBanner={`(TIẾT ${period.periodNumber})${period.focus ? `: ${period.focus.toUpperCase()}` : ""}`} />
        </A4Section>

        {isLast ? (
          <A4Section title="IV. ĐIỀU CHỈNH SAU BÀI DẠY">
            <div className="adjustment-lines">
              <p>........................................................................................................................................</p>
              <p>........................................................................................................................................</p>
              <p>........................................................................................................................................</p>
              <p>........................................................................................................................................</p>
            </div>
          </A4Section>
        ) : null}
      </article>
    );
  }

  return (
    <article id={`period-page-${period.periodNumber}`} className="a4-page period-lesson">
      <header className="lesson-heading avoid-break">
        {lessonNeedsAdjustment(lesson) ? (
          <p className="lesson-validation-note">{lessonValidationLabel(lesson)}</p>
        ) : null}
        {!isSpecificLessonTitle(heading.lessonTitle, heading.subject) ? (
          <p className="lesson-validation-note">
            Tên bài của giáo án cũ chưa cụ thể. Vui lòng tạo lại hoặc nhập đúng Tên bài trước khi xuất Word.
          </p>
        ) : null}
        <h1>{heading.documentTitle}</h1>
        <div className="admin-grid">
          <p>
            <strong>{heading.schoolLabel}</strong> {blank}
          </p>
          <p>
            <strong>Lớp:</strong> {heading.grade} <strong>Sĩ số:</strong> {blank} <strong>Thời lượng:</strong> {heading.durationMinutes} phút{isMultiPeriod ? ` (${totalPeriods} tiết)` : ""}
          </p>
          <p>
            <strong>Người dạy:</strong> {blank} <strong>Môn:</strong> {heading.subject}
          </p>
        </div>
        <h3>
          {lessonHeadingTitle(heading.lessonTitle)}
          <br />
          <span>{isMultiPeriod ? `(TIẾT 1)` : heading.periodLabel}</span>
        </h3>
        <p className="date-line">{heading.dateLabel}</p>
      </header>

      <A4Section title="I. YÊU CẦU CẦN ĐẠT">
        <p className="sub-title">1. Kiến thức, kĩ năng:</p>
        <List items={outcomes.knowledgeAndSkills} />
        <p className="sub-title">2. Năng lực chung:</p>
        <List items={outcomes.generalCompetencies} />
        <p className="sub-title">3. Năng lực đặc thù môn học:</p>
        <List items={outcomes.specificCompetencies} />
        {outcomes.digitalCompetencies && outcomes.digitalCompetencies.length > 0 ? (
          <>
            <p className="sub-title">4. Năng lực số:</p>
            <List items={outcomes.digitalCompetencies} />
            <p className="sub-title">5. Phẩm chất:</p>
          </>
        ) : (
          <p className="sub-title">4. Phẩm chất:</p>
        )}
        <List items={outcomes.qualities} />
      </A4Section>

      <A4Section title="II. THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU">
        <p className="sub-title">1. Giáo viên:</p>
        <List items={sanitizeMaterialList(lesson.materials?.teacher)} />
        <p className="sub-title">2. Học sinh:</p>
        <List items={sanitizeMaterialList(lesson.materials?.students)} />
      </A4Section>

      <A4Section title="III. TIẾN TRÌNH DẠY HỌC">
        <ActivityTable
          activities={period.activities}
          displayMode={displayMode}
          periodBanner={isMultiPeriod ? `(TIẾT 1)${period.focus ? `: ${period.focus.toUpperCase()}` : ""}` : undefined}
        />
      </A4Section>

      {isLast ? (
        <A4Section title="IV. ĐIỀU CHỈNH SAU BÀI DẠY">
          <div className="adjustment-lines">
            <p>........................................................................................................................................</p>
            <p>........................................................................................................................................</p>
            <p>........................................................................................................................................</p>
            <p>........................................................................................................................................</p>
          </div>
        </A4Section>
      ) : null}
    </article>
  );
}

function AiLoadingPreview() {
  return (
    <section className="a4-loading-preview animate-fade-in flex flex-col rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/10 xl:h-full xl:min-h-0 xl:overflow-hidden">
      <div className="mb-3 flex shrink-0 items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 ring-1 ring-slate-900/5">
        <div className="flex items-center gap-2.5">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
          <span className="text-xs font-bold text-slate-800">
            Đang soạn thảo bản Kế hoạch bài dạy A4 chuẩn CV 2345...
          </span>
        </div>
        <span className="hidden sm:inline text-[11px] font-semibold text-slate-500">
          Đối chiếu SGK + SGV · Kiểm định tự động
        </span>
      </div>
      <div className="a4-preview-shell min-h-0 flex-1">
        <article className="a4-page">
          <div className="skeleton-line animate-shimmer-slow w-1/3" />
          <div className="skeleton-line animate-shimmer-slow w-1/2" />
          <div className="mx-auto mt-7 space-y-3 text-center">
            <div className="skeleton-line animate-shimmer-slow mx-auto h-6 w-2/3" />
            <div className="skeleton-line animate-shimmer-slow mx-auto h-4 w-1/3" />
          </div>
          <div className="mt-8 space-y-3">
            <div className="skeleton-line animate-shimmer-slow h-4 w-1/4" />
            <div className="skeleton-line animate-shimmer-slow w-full" />
            <div className="skeleton-line animate-shimmer-slow w-5/6" />
          </div>
          {/* Simulated 2-column GV-HS Table */}
          <div className="mt-8 overflow-hidden rounded-lg border border-slate-200">
            <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 p-3 gap-4">
              <div className="skeleton-line animate-shimmer-slow h-3.5 w-2/3" />
              <div className="skeleton-line animate-shimmer-slow h-3.5 w-2/3" />
            </div>
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="grid grid-cols-2 gap-4 border-b border-slate-100 p-3 last:border-b-0">
                <div className="space-y-2">
                  <div className="skeleton-line animate-shimmer-slow w-full" />
                  <div className="skeleton-line animate-shimmer-slow w-4/5" />
                </div>
                <div className="space-y-2">
                  <div className="skeleton-line animate-shimmer-slow w-11/12" />
                  <div className="skeleton-line animate-shimmer-slow w-3/4" />
                </div>
              </div>
            ))}
          </div>
        </article>
      </div>
    </section>
  );
}

export function LessonPreview({
  lesson,
  isGenerating = false,
  lessonInput,
  liveProgress = null,
  liveProgressHistory = [],
  uploadedAssets = [],
  selectedLesson,
  useTeacherGuide = true,
  onLoadSampleLesson,
  showSgkComparison = false,
  onCloseSgkComparison,
  onCancelGeneration,
  isCancellingGeneration = false,
  stagedGenerationNote,
}: LessonPreviewProps) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const [previewZoom, setPreviewZoom] = useState(0.7);
  const [zoomMode, setZoomMode] = useState<"fit" | "full" | "custom">("fit");
  const [comparePageIndex, setComparePageIndex] = useState(0);

  useEffect(() => {
    setComparePageIndex(0);
  }, [uploadedAssets.length]);

  useEffect(() => {
    if (!lesson || !shellRef.current) return;
    const shell = shellRef.current;
    const updateZoom = () => {
      if (zoomMode === "full") {
        setPreviewZoom(1);
        return;
      }
      if (zoomMode === "custom") return;
      const availableWidth = Math.max(shell.clientWidth - 20, 260);
      const a4Width = 794;
      const nextZoom = Math.min(1, Math.max(0.32, availableWidth / a4Width));
      setPreviewZoom(Number(nextZoom.toFixed(3)));
    };
    updateZoom();
    const observer = new ResizeObserver(updateZoom);
    observer.observe(shell);
    return () => observer.disconnect();
  }, [lesson, zoomMode, showSgkComparison]);

  if (isGenerating) {
    return (
      <LiveGenerationPipeline
        progress={liveProgress}
        history={liveProgressHistory}
        input={lessonInput}
        uploadedAssets={uploadedAssets}
        useTeacherGuide={useTeacherGuide}
        onCancel={onCancelGeneration}
        isCancelling={isCancellingGeneration}
        stagedNote={stagedGenerationNote}
      />
    );
  }

  if (!lesson) {
    return (
      <StudioEmptyPreview
        uploadedAssets={uploadedAssets}
        selectedLesson={selectedLesson}
        useTeacherGuide={useTeacherGuide}
        onLoadSampleLesson={onLoadSampleLesson}
      />
    );
  }

  const periods = normalizedPeriods(lesson);
  const previewStyle = { "--a4-preview-zoom": String(previewZoom) } as CSSProperties;
  const canShowSplitSgk = showSgkComparison && uploadedAssets.length > 0;
  const safeCompareIdx = Math.min(comparePageIndex, Math.max(0, uploadedAssets.length - 1));
  const compareAsset = canShowSplitSgk ? uploadedAssets[safeCompareIdx] : null;
  const compareSrc = compareAsset ? assetPreviewUrl(compareAsset) : "";

  function stepZoom(delta: number) {
    setZoomMode("custom");
    setPreviewZoom((prev) => Number(Math.min(1.25, Math.max(0.4, prev + delta)).toFixed(2)));
  }

  return (
    <div className={`flex h-full min-h-0 gap-3 ${canShowSplitSgk ? "flex-col lg:flex-row" : "flex-col"}`}>
      {/* Side-by-Side Original SGK Reference Panel */}
      {canShowSplitSgk && compareAsset ? (
        <aside className="flex max-h-[380px] lg:max-h-none lg:w-[38%] lg:min-w-[290px] shrink-0 flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/10">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
                SGK gốc đối chiếu
              </p>
              <p className="truncate text-xs font-semibold text-slate-700">
                {compareAsset.name}
              </p>
            </div>
            {onCloseSgkComparison ? (
              <button
                type="button"
                onClick={onCloseSgkComparison}
                aria-label="Đóng khung đối chiếu SGK"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            ) : null}
          </div>

          {uploadedAssets.length > 1 ? (
            <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-100 bg-white px-2.5 py-1.5">
              {uploadedAssets.map((asset, idx) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => setComparePageIndex(idx)}
                  className={`min-h-[30px] shrink-0 rounded-lg px-2.5 py-0.5 text-[11px] font-semibold transition tabular-nums ${
                    idx === safeCompareIdx
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                  }`}
                >
                  {asset.taphuanPage ? `Tr. ${asset.taphuanPage}` : `#${idx + 1}`}
                </button>
              ))}
            </div>
          ) : null}

          <div className="min-h-0 flex-1 overflow-auto bg-slate-100/70 p-2.5">
            {compareSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={compareSrc}
                alt={compareAsset.name}
                className="mx-auto w-full rounded-lg bg-white shadow-sm ring-1 ring-slate-900/10"
              />
            ) : null}
          </div>
        </aside>
      ) : null}

      {/* Main A4 Document Preview Shell */}
      <div ref={shellRef} className="a4-preview-shell animate-fade-in relative min-w-0 flex-1" style={previewStyle}>
        <div className="sticky top-2 z-20 mb-1.5 flex justify-end px-2 pointer-events-none">
          <div className="pointer-events-auto inline-flex items-center gap-0.5 rounded-full bg-slate-900/90 p-1 text-xs font-semibold text-white shadow-md backdrop-blur-sm ring-1 ring-white/10">
            <button
              type="button"
              onClick={() => stepZoom(-0.1)}
              aria-label="Thu nhỏ"
              className="flex h-7 w-7 items-center justify-center rounded-full text-slate-200 transition hover:bg-white/15 hover:text-white"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => setZoomMode((m) => (m === "fit" ? "full" : "fit"))}
              className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 transition hover:bg-white/15"
              title="Bấm để chuyển giữa Vừa màn hình và 100%"
            >
              <span>{zoomMode === "fit" ? "Vừa khung" : zoomMode === "full" ? "100%" : "Tùy chỉnh"}</span>
              <span className="font-mono text-[11px] text-sky-300 tabular-nums">{Math.round(previewZoom * 100)}%</span>
            </button>
            <button
              type="button"
              onClick={() => stepZoom(0.1)}
              aria-label="Phóng to"
              className="flex h-7 w-7 items-center justify-center rounded-full text-slate-200 transition hover:bg-white/15 hover:text-white"
            >
              +
            </button>
          </div>
        </div>
        <div className="a4-document">
          {periods.map((period, index) => (
            <LessonPeriodPage
              key={period.periodNumber}
              lesson={lesson}
              period={period}
              isFirst={index === 0}
              isLast={index === periods.length - 1}
              totalPeriods={periods.length}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
