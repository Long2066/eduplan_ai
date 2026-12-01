import { activityMinutes, canonicalLessonTitle, pairedActivityActions, safeStringArray } from "@/lib/lesson-format";
import type { LessonActivity, LessonActivityErrorFeedback, LessonActivityVisual, LessonPlan, PeriodPlan } from "@/types/lesson";

export type ActivityDocumentDetail = {
  label: string;
  text: string;
  tone: "neutral" | "success" | "support" | "extension";
};

export type ActivityDocumentBlock = {
  heading: string;
  objective: string;
  products: string;
  details: ActivityDocumentDetail[];
  actionPairs: Array<{ teacher: string; student: string; visual?: LessonActivityVisual }>;
  unplacedVisuals: LessonActivityVisual[];
};

export type ActivityDocumentOptions = {
  compact?: boolean;
  concise?: boolean;
};

export function gradeLabel(grade: string) {
  return /^lớp\s+/i.test(grade.trim()) ? grade.trim() : `LỚP ${grade}`;
}

export function normalizedPeriods(lesson: LessonPlan): PeriodPlan[] {
  if (lesson.periodPlans?.length) return lesson.periodPlans;
  return [{ periodNumber: 1, focus: "Tiến trình dạy học", activities: lesson.activities }];
}

export type LessonDocumentHeading = {
  documentTitle: string;
  schoolLabel: string;
  grade: string;
  durationMinutes: number;
  subject: string;
  lessonTitle: string;
  periodLabel: string;
  dateLabel: string;
};

export function lessonDocumentHeading(lesson: LessonPlan, period: PeriodPlan): LessonDocumentHeading {
  const periodsCount = Math.max(1, lesson.generalInfo.periods || 1);
  const rawDuration = lesson.generalInfo.duration || 35;
  const durationMinutes = periodsCount > 1 && rawDuration <= 45 ? rawDuration * periodsCount : rawDuration;

  return {
    documentTitle: "KẾ HOẠCH BÀI DẠY",
    schoolLabel: "TRƯỜNG:",
    grade: gradeLabel(lesson.generalInfo.grade),
    durationMinutes,
    subject: lesson.generalInfo.subject,
    lessonTitle: canonicalLessonTitle(lesson.generalInfo.lessonTitle),
    periodLabel: `(TIẾT ${period.periodNumber})`,
    dateLabel: "Ngày ........ tháng ........ năm ........",
  };
}

function clean(value?: string) {
  return (value || "").trim().replace(/\s+/g, " ");
}

function firstClean(value: unknown) {
  return safeStringArray(value).map(clean).find(Boolean) || "";
}

function safeMathCutIndex(text: string, rawCut: number): number {
  let cut = Math.min(text.length, Math.max(0, rawCut));
  const slice = text.slice(0, cut);
  const lastInlineOpen = slice.lastIndexOf(String.raw`\(`);
  const lastInlineClose = slice.lastIndexOf(String.raw`\)`);
  if (lastInlineOpen > lastInlineClose) {
    const matchingClose = text.indexOf(String.raw`\)`, lastInlineOpen + 2);
    if (matchingClose >= 0 && matchingClose + 2 <= cut + 32) {
      cut = matchingClose + 2;
    } else {
      cut = lastInlineOpen;
    }
  }
  const slice2 = text.slice(0, cut);
  const lastDisplayOpen = slice2.lastIndexOf(String.raw`\[`);
  const lastDisplayClose = slice2.lastIndexOf(String.raw`\]`);
  if (lastDisplayOpen > lastDisplayClose) {
    const matchingClose = text.indexOf(String.raw`\]`, lastDisplayOpen + 2);
    if (matchingClose >= 0 && matchingClose + 2 <= cut + 40) {
      cut = matchingClose + 2;
    } else {
      cut = lastDisplayOpen;
    }
  }
  return cut;
}

function compactText(value: string, maxLength = 180) {
  const text = clean(value);
  if (text.length <= maxLength) return text;
  const sentenceEnd = text.search(/[.!?](\s|$)/);
  if (sentenceEnd >= 60 && sentenceEnd + 1 <= maxLength) {
    const safeSentenceCut = safeMathCutIndex(text, sentenceEnd + 1);
    if (safeSentenceCut >= 40) return text.slice(0, safeSentenceCut).trim();
  }
  const cut = safeMathCutIndex(text, maxLength - 1);
  return `${text.slice(0, cut).trim().replace(/[;,:\-–—]+$/, "")}…`;
}

function compactProducts(activity: LessonActivity) {
  const products = safeStringArray(activity.learningProducts).map(clean).filter(Boolean);
  const first = products[0] || "";
  const digital = products.slice(1).find((p) => /công cụ số|học liệu số|sản phẩm số|ghi âm|tra cứu số/i.test(p));
  const combined = digital ? `${first}; ${digital}` : first;
  if (combined) return compactText(combined, 200);
  return compactText(firstClean(activity.successCriteria), 160);
}

function conciseProducts(activity: LessonActivity) {
  const products = safeStringArray(activity.learningProducts).map(clean).filter(Boolean);
  const first = products[0] || "";
  const digital = products.slice(1).find((p) => /công cụ số|học liệu số|sản phẩm số|ghi âm|tra cứu số/i.test(p));
  const product = digital ? `${first}; ${digital}` : first;
  const criteria = safeStringArray(activity.successCriteria).map(clean).filter(Boolean).join("; ");
  if (product && criteria) return compactText(`${product}; đánh giá: ${criteria}`, 260);
  if (product) return compactText(product, 200);
  return compactText(criteria, 180);
}

function activityName(activity: LessonActivity) {
  const phase = clean(activity.phase);
  const title = clean(activity.title);
  if (!phase) return title || "Hoạt động";
  if (!title || title.toLowerCase() === phase.toLowerCase()) return phase;
  if (title.toLowerCase().includes(phase.toLowerCase())) return title;
  return `${phase}: ${title}`;
}

function organizationLabel(value: LessonActivity["organization"]) {
  const labels = {
    individual: "Cá nhân",
    pair: "Cặp đôi",
    group: "Nhóm",
    whole_class: "Toàn lớp",
  } as const;
  return value ? labels[value] : "";
}

function detail(
  label: string,
  values: unknown,
  tone: ActivityDocumentDetail["tone"] = "neutral",
): ActivityDocumentDetail | null {
  const text = safeStringArray(values).map(clean).filter(Boolean).join("; ");
  return text ? { label, text, tone } : null;
}

function activityDetails(activity: LessonActivity, options: ActivityDocumentOptions = {}) {
  if (options.compact || options.concise) return [];
  const errorFeedback = Array.isArray(activity.errorFeedback)
    ? activity.errorFeedback
        .map((item: LessonActivityErrorFeedback) => {
          const feedback = safeStringArray(item.feedback).map(clean).filter(Boolean).join("; ");
          return clean(item.error) && feedback ? `${clean(item.error)} → ${feedback}` : "";
        })
        .filter(Boolean)
    : safeStringArray(activity.errorFeedback);
  return [
    detail("Học liệu/đầu vào", activity.inputOrMaterials),
    detail("Cách tổ chức", [organizationLabel(activity.organization)]),
    detail("Tiêu chí thành công", activity.successCriteria, "success"),
    detail("Đáp án dự kiến", [activity.expectedAnswer, ...safeStringArray(activity.acceptableResponses)]),
    detail("Lỗi thường gặp", activity.commonErrors),
    detail("Phản hồi của GV", [...safeStringArray(activity.teacherFeedback), ...errorFeedback]),
    detail("Hỗ trợ HS cần giúp đỡ", activity.supportForStudentsNeedingHelp, "support"),
    detail("Mở rộng cho HS hoàn thành sớm", activity.extensionForEarlyFinishers, "extension"),
  ].filter((item): item is ActivityDocumentDetail => Boolean(item));
}

export function activityDocumentBlock(activity: LessonActivity, index: number, options: ActivityDocumentOptions = {}): ActivityDocumentBlock {
  const minutes = activityMinutes(activity, index);
  const pairs = pairedActivityActions(activity);
  const visuals = Array.isArray(activity.teacherVisuals) ? activity.teacherVisuals : [];

  const actionPairs = pairs.map((pair, pIdx) => {
    const visual = visuals.find((v) => v.targetStepIndex === pIdx);
    return visual ? { ...pair, visual } : pair;
  });

  const unplacedVisuals = visuals.filter(
    (v) => v.targetStepIndex === undefined || v.targetStepIndex < 0 || v.targetStepIndex >= pairs.length,
  );

  return {
    heading: `${index + 1}. ${activityName(activity)} (${minutes} phút)`,
    objective: clean(activity.objective) || "Giúp học sinh hoàn thành mục tiêu học tập của hoạt động.",
    products: options.compact
      ? compactProducts(activity)
      : options.concise
        ? conciseProducts(activity)
      : safeStringArray(activity.learningProducts).map(clean).filter(Boolean).join("; ") || "",
    details: activityDetails(activity, options),
    actionPairs,
    unplacedVisuals,
  };
}
