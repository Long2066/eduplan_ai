"use client";

import React, { useEffect, useRef, useState } from "react";
import { MathText } from "@/components/math-text";
import { activityDocumentBlock, lessonDocumentHeading } from "@/lib/lesson-document-model";
import { ensureNonEmptyOutcomes, lessonHeadingTitle, sanitizeMaterialList } from "@/lib/lesson-format";
import {
  CURATED_SHOWCASE_LESSONS,
  type ShowcaseLessonItem,
} from "@/lib/lesson-showcase";
import type { LessonActivity, LessonPlan } from "@/types/lesson";

const BLANK_DOTS = "................................";
const A4_NATURAL_WIDTH_PX = 794; // 210mm at 96dpi
const SCROLL_SPEED_PX_PER_SEC = 58;
const SHEET_GAP_PX = 28;

function A4List({ items }: { items: string[] }) {
  return (
    <ul className="a4-list">
      {items.map((item, index) => (
        <li key={`${item.slice(0, 24)}-${index}`}>
          - <MathText>{item}</MathText>
        </li>
      ))}
    </ul>
  );
}

function ActivityDetailLines({
  details,
}: {
  details: ReturnType<typeof activityDocumentBlock>["details"];
}) {
  if (!details.length) return null;
  return (
    <div className="activity-detail-list">
      {details.map((detail) => (
        <p
          key={`${detail.label}-${detail.text.slice(0, 24)}`}
          className={`activity-detail activity-detail-${detail.tone}`}
        >
          <strong>{detail.label}:</strong> <MathText>{detail.text}</MathText>
        </p>
      ))}
    </div>
  );
}

function ShowcaseActivityRow({
  activity,
  index,
}: {
  activity: LessonActivity;
  index: number;
}) {
  const block = activityDocumentBlock(activity, index, { compact: false, concise: true });
  const hasActionPairs = block.actionPairs.length > 0;

  return (
    <>
      <tr className={hasActionPairs ? "activity-heading-row" : "activity-heading-row activity-end-row"}>
        <td className="activity-heading-cell">
          <p className="activity-title">
            <MathText>{block.heading}</MathText>
          </p>
          <p>
            <strong>* Mục tiêu:</strong>{" "}
            <em>
              <MathText>{block.objective}</MathText>
            </em>
          </p>
          {block.products ? (
            <p className="learning-product">
              <strong>* Sản phẩm/đánh giá:</strong>{" "}
              <em>
                <MathText>{block.products}</MathText>
              </em>
            </p>
          ) : null}
          <ActivityDetailLines details={block.details} />
          <p>
            <strong className="blue-italic">* Cách tiến hành:</strong>
          </p>
        </td>
        <td className="activity-heading-cell activity-heading-empty" />
      </tr>
      {block.actionPairs.map((pair, pairIndex) => (
        <tr
          key={`${activity.phase}-${index}-${pairIndex}`}
          className={`paired-action-row ${pairIndex === block.actionPairs.length - 1 ? "activity-end-row" : ""}`}
        >
          <td>
            <p style={{ whiteSpace: "pre-wrap" }}>
              - <MathText>{pair.teacher}</MathText>
            </p>
          </td>
          <td>
            <p style={{ whiteSpace: "pre-wrap" }}>
              - <MathText>{pair.student}</MathText>
            </p>
          </td>
        </tr>
      ))}
    </>
  );
}

/**
 * Renders the exact same A4 document layout as LessonPreview after generation,
 * from the document heading through the end of Hoạt động 2 (Khám phá).
 */
function ShowcaseA4ExcerptSheet({ lesson }: { lesson: LessonPlan }) {
  const activities = (
    lesson.periodPlans?.[0]?.activities?.length
      ? lesson.periodPlans[0].activities
      : lesson.activities
  ).slice(0, 2);

  const period = {
    periodNumber: 1,
    focus: lesson.periodPlans?.[0]?.focus || lesson.generalInfo.lessonTitle,
    outcomes: lesson.outcomes,
    activities,
  };

  const totalPeriods = Math.max(1, Number(lesson.generalInfo.periods) || 1);
  const isMultiPeriod = totalPeriods > 1;
  const heading = lessonDocumentHeading(lesson, period);
  const outcomes = ensureNonEmptyOutcomes(lesson.outcomes, heading.lessonTitle);

  return (
    <article className="a4-page a4-showcase-excerpt">
      <header className="lesson-heading avoid-break">
        <h1>{heading.documentTitle}</h1>
        <div className="admin-grid">
          <p>
            <strong>{heading.schoolLabel}</strong> {BLANK_DOTS}
          </p>
          <p>
            <strong>Lớp:</strong> {heading.grade} <strong>Sĩ số:</strong> {BLANK_DOTS}{" "}
            <strong>Thời lượng:</strong> {heading.durationMinutes} phút
            {isMultiPeriod ? ` (${totalPeriods} tiết)` : ""}
          </p>
          <p>
            <strong>Người dạy:</strong> {BLANK_DOTS} <strong>Môn:</strong> {heading.subject}
          </p>
        </div>
        <h3>
          {lessonHeadingTitle(heading.lessonTitle)}
          <br />
          <span>{isMultiPeriod ? "(TIẾT 1)" : heading.periodLabel}</span>
        </h3>
        <p className="date-line">{heading.dateLabel}</p>
      </header>

      <section className="a4-section">
        <h2>I. YÊU CẦU CẦN ĐẠT</h2>
        <p className="sub-title">1. Kiến thức, kĩ năng:</p>
        <A4List items={outcomes.knowledgeAndSkills} />
        <p className="sub-title">2. Năng lực chung:</p>
        <A4List items={outcomes.generalCompetencies} />
        <p className="sub-title">3. Năng lực đặc thù môn học:</p>
        <A4List items={outcomes.specificCompetencies} />
        {outcomes.digitalCompetencies && outcomes.digitalCompetencies.length > 0 ? (
          <>
            <p className="sub-title">4. Năng lực số:</p>
            <A4List items={outcomes.digitalCompetencies} />
            <p className="sub-title">5. Phẩm chất:</p>
          </>
        ) : (
          <p className="sub-title">4. Phẩm chất:</p>
        )}
        <A4List items={outcomes.qualities} />
      </section>

      <section className="a4-section">
        <h2>II. THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU</h2>
        <p className="sub-title">1. Giáo viên:</p>
        <A4List items={sanitizeMaterialList(lesson.materials?.teacher)} />
        <p className="sub-title">2. Học sinh:</p>
        <A4List items={sanitizeMaterialList(lesson.materials?.students)} />
      </section>

      <section className="a4-section">
        <h2>III. TIẾN TRÌNH DẠY HỌC</h2>
        <table className="lesson-table">
          {isMultiPeriod ? (
            <thead>
              <tr>
                <th
                  colSpan={2}
                  className="border border-slate-300 bg-slate-100 py-2 text-center font-bold text-red-600"
                >
                  (TIẾT 1){period.focus ? `: ${period.focus.toUpperCase()}` : ""}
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
            {activities.map((activity, idx) => (
              <ShowcaseActivityRow
                key={`${activity.id || activity.phase}-${idx}`}
                activity={activity}
                index={idx}
              />
            ))}
          </tbody>
        </table>
      </section>
    </article>
  );
}

/**
 * GPU-scaled wrapper for a 794px A4 sheet so layout measurements use pure CSS pixels
 * without Chromium CSS `zoom` reflow or wrap-around seam glitches.
 */
function ScaledA4Sheet({
  lesson,
  scale,
}: {
  lesson: LessonPlan;
  scale: number;
}) {
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [naturalHeight, setNaturalHeight] = useState(1180);

  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const measure = () => {
      if (el.offsetHeight > 80) {
        setNaturalHeight(el.offsetHeight);
      }
    };
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [lesson]);

  const scaledWidth = Math.round(A4_NATURAL_WIDTH_PX * scale);
  const scaledHeight = Math.round(naturalHeight * scale);

  return (
    <div className="flex flex-col items-center shrink-0">
      <div
        className="relative overflow-hidden"
        style={{ width: `${scaledWidth}px`, height: `${scaledHeight}px` }}
      >
        <div
          ref={innerRef}
          style={{
            width: `${A4_NATURAL_WIDTH_PX}px`,
            zoom: scale,
          }}
        >
          <ShowcaseA4ExcerptSheet lesson={lesson} />
        </div>
      </div>

      {/* Quiet hairline divider between consecutive lesson plans (zero extra text) */}
      <div
        aria-hidden="true"
        className="flex items-center justify-center select-none"
        style={{ height: `${SHEET_GAP_PX}px` }}
      >
        <span className="h-px w-24 bg-slate-200/80" />
      </div>
    </div>
  );
}

export function LessonShowcaseTicker() {
  const [items, setItems] = useState<ShowcaseLessonItem[]>(CURATED_SHOWCASE_LESSONS);
  const [scale, setScale] = useState(0.84);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const firstBatchRef = useRef<HTMLDivElement | null>(null);

  const offsetRef = useRef(0);

  // Hydrate with anonymized live verified A4 lessons from Firestore
  useEffect(() => {
    let cancelled = false;
    fetch("/api/lessons/showcase?v=a4-reel", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: ShowcaseLessonItem[] } | null) => {
        if (cancelled || !Array.isArray(data?.items) || !data.items.length) return;
        const valid = data.items.filter((it) => Boolean(it?.lesson?.generalInfo));
        if (valid.length >= 2) {
          offsetRef.current = 0;
          setItems(valid);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // Dynamically scale the genuine 210mm (794px) A4 sheet to fit the frameless stage naturally
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateScale = () => {
      const available = Math.max(el.clientWidth - 8, 260);
      const nextScale = Math.min(0.92, Math.max(0.38, available / A4_NATURAL_WIDTH_PX));
      setScale(Number(nextScale.toFixed(3)));
    };
    updateScale();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(updateScale);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, []);

  // Continuous 60/120fps upward glide (never pauses on mouse hover)
  useEffect(() => {
    if (typeof window === "undefined") return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.06, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const firstBatchEl = firstBatchRef.current;
      const trackEl = trackRef.current;

      if (firstBatchEl && trackEl) {
        const batchHeight = firstBatchEl.offsetHeight;
        if (batchHeight > 80) {
          offsetRef.current += SCROLL_SPEED_PX_PER_SEC * dt;
          if (offsetRef.current >= batchHeight) {
            offsetRef.current %= batchHeight;
          }
          trackEl.style.transform = `translateY(-${Math.round(offsetRef.current)}px)`;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [items, scale]);

  return (
    <div
      className="relative w-full overflow-hidden"
      aria-label="Trình chiếu trực tiếp Kế hoạch bài dạy A4 các môn học"
    >
      {/* ── Frameless Rolling A4 Paper Stage (Bottom-to-Top Glide + Top & Bottom Alpha Dissolve) ── */}
      <div
        ref={stageRef}
        className="khbd-reel-stage relative h-[330px] sm:h-[360px] lg:h-[384px] xl:h-[410px] w-full overflow-hidden"
      >
        <div ref={trackRef} className="flex flex-col items-center">
          {/* Batch A */}
          <div ref={firstBatchRef} className="relative flex flex-col items-center">
            {items.map((item) => (
              <ScaledA4Sheet key={`a-${item.id}`} lesson={item.lesson} scale={scale} />
            ))}
          </div>

          {/* Batch B (Exact 1:1 clone for seamless infinite loop) */}
          <div aria-hidden="true" className="flex flex-col items-center">
            {items.map((item) => (
              <ScaledA4Sheet key={`b-${item.id}`} lesson={item.lesson} scale={scale} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
