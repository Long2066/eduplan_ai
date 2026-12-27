import "server-only";
import type { StagedAssemblyArtifact } from "@/lib/generation/assembly";
import type { StagedBlueprintArtifact } from "@/lib/generation/blueprint";
import { repairableStagedFindings } from "@/lib/lesson-repair-policy";
import {
  isSpecificLessonTitle,
  lessonTitlesEqual,
} from "@/lib/lesson-title";
import { sanitizeNaturalSocialSourceInventoryForLesson } from "@/lib/natural-social-source-inventory";
import { validateNaturalSocialTaskCoverage } from "@/lib/natural-social-task-coverage";
import {
  buildPedagogyAudit,
  mathPeriodIssues,
  naturalSocialPeriodIssues,
  periodHasRequiredPhases,
  vietnamesePeriodIssues,
} from "@/lib/subject-checkers";
import { validateVietnameseTaskCoverage } from "@/lib/vietnamese-task-coverage";
import type {
  LessonInput,
  LessonPlan,
  NaturalSocialPeriodBlueprint,
  PedagogyAudit,
  PedagogyAuditFinding,
  VietnamesePeriodBlueprint,
} from "@/types/lesson";

export type StagedValidationRepairTarget = {
  periodNumber: number;
  findingCodes: string[];
  findingCount: number;
};

export type StagedValidationArtifact = {
  subjectKind: StagedBlueprintArtifact["subjectKind"];
  checkedAt: string;
  route: "repair" | "final-validation";
  summary: {
    total: number;
    errors: number;
    warnings: number;
    suggestions: number;
    repairableErrors: number;
  };
  findings: PedagogyAuditFinding[];
  repairTargets: StagedValidationRepairTarget[];
  audit: PedagogyAudit;
};

type JsonObject = Record<string, unknown>;

function objectValue(value: unknown): JsonObject {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as JsonObject
    : {};
}

function positiveInteger(value: unknown, fallback = 1) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) && numericValue >= 1
    ? Math.floor(numericValue)
    : fallback;
}

function blueprintPeriods(artifact: StagedBlueprintArtifact) {
  const blueprint = objectValue(artifact.blueprint);
  return Array.isArray(blueprint.periods)
    ? blueprint.periods.map(objectValue)
    : [];
}

function blueprintPeriodAt(artifact: StagedBlueprintArtifact, periodNumber: number) {
  const periods = blueprintPeriods(artifact);
  return periods.find((period) => positiveInteger(period.periodNumber, 0) === periodNumber)
    || periods[periodNumber - 1]
    || {};
}

function structuralFinding(
  code: string,
  message: string,
  autoFixable: boolean,
  location: Partial<PedagogyAuditFinding> = {},
): PedagogyAuditFinding {
  return { code, severity: "error", message, autoFixable, ...location };
}

function stripVisualsForComparison(activities: LessonPlan["activities"]) {
  return (activities || []).map(({ teacherVisuals: _omitVisuals, ...rest }) => rest);
}

function structuralFindings(lesson: LessonPlan, input: LessonInput) {
  const findings: PedagogyAuditFinding[] = [];
  const expectedPeriods = positiveInteger(input.periods);
  const periods = lesson.periodPlans || [];
  if (periods.length !== expectedPeriods || lesson.generalInfo.periods !== expectedPeriods) {
    findings.push(structuralFinding(
      "STAGED-STRUCT-01",
      `Giáo án cần đủ ${expectedPeriods} tiết nhưng cấu trúc hiện tại không khớp số tiết yêu cầu.`,
      false,
    ));
  }

  const mergedActivities = periods.flatMap((period) => period.activities || []);
  if (
    JSON.stringify(stripVisualsForComparison(lesson.activities || []))
    !== JSON.stringify(stripVisualsForComparison(mergedActivities))
  ) {
    findings.push(structuralFinding(
      "STAGED-STRUCT-02",
      "Danh sách activities toàn bài chưa khớp thứ tự hoạt động trong periodPlans.",
      true,
    ));
  }

  const topLevelOutcomeCount = [
    ...(lesson.outcomes?.generalCompetencies || []),
    ...(lesson.outcomes?.specificCompetencies || []),
    ...(lesson.outcomes?.qualities || []),
    ...(lesson.outcomes?.knowledgeAndSkills || []),
  ].filter((item) => String(item || "").trim()).length;
  if (!topLevelOutcomeCount) {
    findings.push(structuralFinding(
      "STAGED-STRUCT-03",
      "Giáo án thiếu Yêu cầu cần đạt ở cấp toàn bài.",
      true,
    ));
  }

  periods.forEach((period, index) => {
    const periodNumber = positiveInteger(period.periodNumber, index + 1);
    if (!Array.isArray(period.activities) || !period.activities.length) {
      findings.push(structuralFinding(
        "STAGED-STRUCT-04",
        `Tiết ${periodNumber} chưa có hoạt động dạy học.`,
        true,
        { periodNumber },
      ));
      return;
    }
    if (!periodHasRequiredPhases(period.activities)) {
      findings.push(structuralFinding(
        "STAGED-STRUCT-05",
        `Tiết ${periodNumber} chưa đủ 4 pha Khởi động, Khám phá, Luyện tập, Vận dụng.`,
        true,
        { periodNumber },
      ));
    }
    const periodOutcomeCount = [
      ...(period.outcomes?.generalCompetencies || []),
      ...(period.outcomes?.specificCompetencies || []),
      ...(period.outcomes?.qualities || []),
      ...(period.outcomes?.knowledgeAndSkills || []),
    ].filter((item) => String(item || "").trim()).length;
    if (!periodOutcomeCount) {
      findings.push(structuralFinding(
        "STAGED-STRUCT-06",
        `Tiết ${periodNumber} thiếu Yêu cầu cần đạt riêng.`,
        true,
        { periodNumber },
      ));
    }
  });

  const lessonTitle = lesson.generalInfo?.lessonTitle;
  if (!isSpecificLessonTitle(lessonTitle, input.subject)) {
    findings.push(structuralFinding(
      "STAGED-TITLE-01",
      "Tên bài chưa được xác định cụ thể; không được dùng tiêu đề chung theo tên môn.",
      false,
    ));
  }

  return findings;
}

function lockedTitleFindings(
  lesson: LessonPlan,
  blueprint: StagedBlueprintArtifact,
) {
  const lockedTitle = blueprint.sourceTruth?.lessonTitle;
  if (!isSpecificLessonTitle(lockedTitle, lesson.generalInfo.subject)) return [];
  if (lessonTitlesEqual(lesson.generalInfo.lessonTitle, lockedTitle)) return [];
  return [structuralFinding(
    "STAGED-TITLE-02",
    "Tên bài trong giáo án không khớp tiêu đề đã khóa từ ảnh SGK/dữ liệu nguồn.",
    false,
  )];
}

function subjectFindingCode(issue: string, fallback: string) {
  return issue.trim().match(/^([A-Z][A-Z0-9-]+)(?::|\s)/)?.[1] || fallback;
}

function inferActivityIndexFromIssueMessage(message: string): number | undefined {
  const m = message.trim();
  if (/^(?:[A-Z][A-Z0-9-]+\s+)?Khởi động\b/i.test(m) || /Chuẩn LaTeX chưa đạt:\s*Khởi động\b/i.test(m)) return 0;
  if (/^(?:[A-Z][A-Z0-9-]+\s+)?Khám phá\b/i.test(m) || /Chuẩn LaTeX chưa đạt:\s*Khám phá\b/i.test(m)) return 1;
  if (/^(?:[A-Z][A-Z0-9-]+\s+)?Luyện tập\b/i.test(m) || /Chuẩn LaTeX chưa đạt:\s*Luyện tập\b/i.test(m)) return 2;
  if (/^(?:[A-Z][A-Z0-9-]+\s+)?Vận dụng\b/i.test(m) || /Chuẩn LaTeX chưa đạt:\s*Vận dụng\b/i.test(m)) return 3;
  return undefined;
}

function subjectPeriodValidation(
  lesson: LessonPlan,
  input: LessonInput,
  blueprint: StagedBlueprintArtifact,
): { issues: string[]; findings: PedagogyAuditFinding[] } {
  const issues: string[] = [];
  const findings: PedagogyAuditFinding[] = [];
  const addIssues = (periodNumber: number, activities: LessonPlan["activities"], scopedIssues: string[], fallbackCode: string) => {
    scopedIssues.forEach((issue) => {
      issues.push(`Tiết ${periodNumber}: ${issue}`);
      const activityIndex = inferActivityIndexFromIssueMessage(issue);
      const activityId = typeof activityIndex === "number" ? activities?.[activityIndex]?.id : undefined;
      findings.push({
        code: subjectFindingCode(issue, fallbackCode),
        severity: "error",
        message: issue,
        periodNumber,
        ...(typeof activityIndex === "number" ? { activityIndex } : {}),
        ...(activityId ? { activityId } : {}),
        autoFixable: true,
      });
    });
  };
  if (blueprint.subjectKind === "math") {
    (lesson.periodPlans || []).forEach((period) => {
      addIssues(period.periodNumber, period.activities || [], mathPeriodIssues(period), "MATH-PERIOD");
    });
  } else if (blueprint.subjectKind === "vietnamese") {
    (lesson.periodPlans || []).forEach((period) => {
      const descriptor = blueprintPeriodAt(blueprint, period.periodNumber) as VietnamesePeriodBlueprint;
      addIssues(period.periodNumber, period.activities || [], vietnamesePeriodIssues(period, descriptor, input), "TV-PERIOD");
    });
  } else if (blueprint.subjectKind === "natural-social") {
    (lesson.periodPlans || []).forEach((period) => {
      const descriptor = blueprintPeriodAt(blueprint, period.periodNumber) as NaturalSocialPeriodBlueprint;
      addIssues(period.periodNumber, period.activities || [], naturalSocialPeriodIssues(period, descriptor, input), "NSXH-PERIOD");
    });
  }
  return { issues, findings };
}

function normalizeCoverageText(value: string) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\\\(|\\\)|\\\[|\\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function expandMentionedFigureNumbers(text: string): number[] {
  const nums = new Set<number>();
  const normalized = normalizeCoverageText(text);
  // Match "hinh 1", "hinh 1, 2, 3, 4", "hinh 6-9", "hinh 6 den 9", "tranh 1, 2"
  const groupPattern = /(?:hinh|tranh)\s+(\d{1,2}(?:\s*(?:[-–—]|den|,|va|&)\s*\d{1,2})*)/g;
  for (const match of normalized.matchAll(groupPattern)) {
    const seq = match[1] || "";
    const rangePattern = /(\d{1,2})\s*(?:[-–—]|den)\s*(\d{1,2})/g;
    let matchedRange = false;
    for (const r of seq.matchAll(rangePattern)) {
      matchedRange = true;
      const a = Number(r[1]);
      const b = Number(r[2]);
      if (a >= 1 && b >= a && b - a <= 15) {
        for (let k = a; k <= b; k += 1) nums.add(k);
      }
    }
    if (!matchedRange) {
      for (const n of seq.matchAll(/\d{1,2}/g)) {
        const val = Number(n[0]);
        if (val >= 1 && val <= 30) nums.add(val);
      }
    }
  }
  return Array.from(nums).sort((a, b) => a - b);
}

function extractMathPlaceholderEquations(text: string): Array<{ raw: string; nums: string[] }> {
  const cleaned = String(text || "").replace(/\\\(|\\\)|\\\[|\\\]/g, " ");
  const results: Array<{ raw: string; nums: string[] }> = [];
  const pattern = /(?:\?\s*[+\-−–—×÷:]\s*(\d+)\s*=\s*(\d+)|(\d+)\s*[+\-−–—×÷:]\s*\?\s*=\s*(\d+))/g;
  for (const match of cleaned.matchAll(pattern)) {
    const n1 = match[1] || match[3];
    const n2 = match[2] || match[4];
    if (n1 && n2) {
      results.push({ raw: match[0].trim(), nums: [n1, n2] });
    }
  }
  return results;
}

function sourceFactsCoverageFindings(
  lesson: LessonPlan,
  blueprint: StagedBlueprintArtifact,
): PedagogyAuditFinding[] {
  const sourceFactsObj = objectValue(blueprint.sourceFacts);
  const rawEvidence = Array.isArray(sourceFactsObj.sourceEvidence) ? sourceFactsObj.sourceEvidence : [];
  if (!rawEvidence.length) return [];

  const lessonMapObj = objectValue(blueprint.lessonMap);
  const mapPeriods = Array.isArray(lessonMapObj.periods) ? lessonMapObj.periods.map(objectValue) : [];
  const sourcePeriodOwner = new Map<string, number>();
  for (const mp of mapPeriods) {
    const pNum = positiveInteger(mp.periodNumber, 0);
    if (!pNum) continue;
    const srcIds = Array.isArray(mp.sourceIds) ? mp.sourceIds : [];
    for (const sId of srcIds) {
      if (typeof sId === "string" && !sourcePeriodOwner.has(sId)) {
        sourcePeriodOwner.set(sId, pNum);
      }
    }
  }

  const lessonPeriods = lesson.periodPlans?.length
    ? lesson.periodPlans
    : [{ periodNumber: 1, focus: lesson.generalInfo.lessonTitle, activities: lesson.activities || [] }];

  const periodTextMap = new Map<number, string>();
  const periodFigureMap = new Map<number, Set<number>>();
  for (const period of lessonPeriods) {
    const rawText = (period.activities || []).map((a) => [
      a.title,
      a.objective,
      ...(a.inputOrMaterials || []),
      ...(a.teacherActions || []),
      ...(a.studentActions || []),
      ...(a.learningProducts || []),
      a.expectedAnswer || "",
    ].join(" ")).join(" \n ");
    periodTextMap.set(period.periodNumber, rawText);
    periodFigureMap.set(period.periodNumber, new Set(expandMentionedFigureNumbers(rawText)));
  }

  const findings: PedagogyAuditFinding[] = [];
  for (const rawItem of rawEvidence) {
    const item = objectValue(rawItem);
    if (item.required === false || item.kind === "inference") continue;
    const srcId = String(item.id || "").trim();
    const label = String(item.label || "").trim();
    const text = String(item.text || "").trim();
    const combined = `${label} ${text}`.trim();
    if (!srcId || !combined) continue;

    const assignedPeriodNum = sourcePeriodOwner.get(srcId);
    const targetPeriod = assignedPeriodNum
      ? lessonPeriods.find((p) => p.periodNumber === assignedPeriodNum)
      : undefined;
    const scopeRawText = targetPeriod
      ? (periodTextMap.get(targetPeriod.periodNumber) || "")
      : Array.from(periodTextMap.values()).join(" \n ");
    const scopeNorm = normalizeCoverageText(scopeRawText);
    const scopeFigures = targetPeriod
      ? (periodFigureMap.get(targetPeriod.periodNumber) || new Set<number>())
      : new Set(Array.from(periodFigureMap.values()).flatMap((s) => Array.from(s)));

    // Infer target activity index for repair routing
    const targetPeriodActivities = targetPeriod?.activities || lessonPeriods[0]?.activities || [];
    const matchedActIdx = targetPeriodActivities.findIndex((a) =>
      (a.sourceUnitIds || []).includes(srcId) || (a.sourceTaskIds || []).includes(srcId),
    );
    const inferredActIdx = matchedActIdx >= 0
      ? matchedActIdx
      : /vận dụng|ghi nhớ|đọc mở rộng/i.test(combined)
        ? Math.min(3, Math.max(0, targetPeriodActivities.length - 1))
        : /luyện tập|thực hành|bài\s*[1234]|trắc nghiệm|soạn|sửa lỗi/i.test(combined)
          ? Math.min(2, Math.max(0, targetPeriodActivities.length - 1))
          : Math.min(1, Math.max(0, targetPeriodActivities.length - 1));
    const targetActivityId = targetPeriodActivities[inferredActIdx]?.id;
    const loc: Partial<PedagogyAuditFinding> = {
      ...(targetPeriod ? { periodNumber: targetPeriod.periodNumber } : { periodNumber: 1 }),
      activityIndex: inferredActIdx,
      ...(targetActivityId ? { activityId: targetActivityId } : {}),
    };

    // Check 1: Numbered SGK figures (e.g. Hình 1..12)
    const expectedFigures = expandMentionedFigureNumbers(combined);
    if (expectedFigures.length > 0) {
      const missingFigures = expectedFigures.filter((num) => !scopeFigures.has(num));
      if (missingFigures.length > 0) {
        findings.push(structuralFinding(
          "SRC-COVERAGE-01",
          `${targetPeriod ? `Tiết ${targetPeriod.periodNumber}` : "Giáo án"} bỏ sót hình SGK bắt buộc (${missingFigures.map((n) => `Hình ${n}`).join(", ")}) từ dữ kiện "${label || srcId}".`,
          true,
          loc,
        ));
      }
    }

    // Check 2: Math placeholder sub-equations (e.g. "? - 18 = 42", "14 + ? = 28")
    if (blueprint.subjectKind === "math") {
      const expectedEquations = extractMathPlaceholderEquations(combined);
      const missingEqs = expectedEquations.filter(({ nums }) => {
        const pairPattern = new RegExp(`\\b${nums[0]}\\b[\\s\\S]{0,30}\\b${nums[1]}\\b|\\b${nums[1]}\\b[\\s\\S]{0,30}\\b${nums[0]}\\b`);
        return !pairPattern.test(scopeNorm);
      });
      if (missingEqs.length > 0) {
        findings.push(structuralFinding(
          "SRC-COVERAGE-01",
          `${targetPeriod ? `Tiết ${targetPeriod.periodNumber}` : "Giáo án"} bỏ sót phép tính SGK bắt buộc (${missingEqs.map((e) => e.raw).join("; ")}) từ dữ kiện "${label || srcId}".`,
          true,
          loc,
        ));
      }
    }
  }

  return findings;
}

function dedupeFindings(findings: PedagogyAuditFinding[]) {
  const seen = new Set<string>();
  return findings.filter((finding) => {
    const key = [
      finding.code,
      finding.severity,
      finding.periodNumber || 0,
      finding.activityId || "",
      finding.activityIndex ?? "",
      finding.objectiveId || "",
      finding.message,
    ].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function repairTargets(lesson: LessonPlan, findings: PedagogyAuditFinding[]) {
  const repairable = repairableStagedFindings(findings);
  const periodNumbers = (lesson.periodPlans || []).map((period) => period.periodNumber);
  const targetMap = new Map<number, PedagogyAuditFinding[]>();
  repairable.forEach((finding) => {
    const targets = finding.periodNumber && periodNumbers.includes(finding.periodNumber)
      ? [finding.periodNumber]
      : periodNumbers;
    targets.forEach((periodNumber) => {
      targetMap.set(periodNumber, [...(targetMap.get(periodNumber) || []), finding]);
    });
  });
  return Array.from(targetMap.entries())
    .sort(([left], [right]) => left - right)
    .map(([periodNumber, scopedFindings]) => ({
      periodNumber,
      findingCodes: Array.from(new Set(scopedFindings.map((finding) => finding.code))),
      findingCount: scopedFindings.length,
    }));
}

export function validateStagedLesson(
  input: LessonInput,
  assembly: StagedAssemblyArtifact,
  blueprint: StagedBlueprintArtifact,
): StagedValidationArtifact {
  if (assembly.subjectKind !== blueprint.subjectKind) {
    throw new Error("Không thể kiểm định giáo án: assembly không khớp môn học của blueprint.");
  }
  const lesson = assembly.lesson;
  const baseAudit = buildPedagogyAudit(lesson, input, false);
  const coverageFindings = blueprint.subjectKind === "vietnamese"
    ? validateVietnameseTaskCoverage(lesson, input, lesson.meta.vietnameseSourceInventory)
    : blueprint.subjectKind === "natural-social"
      ? validateNaturalSocialTaskCoverage(
          lesson,
          input,
          sanitizeNaturalSocialSourceInventoryForLesson(
            input,
            lesson.meta.naturalSocialSourceInventory,
            blueprint.classification as any,
          ),
        )
      : [];
  const coreFindings = dedupeFindings([
    ...structuralFindings(lesson, input),
    ...lockedTitleFindings(lesson, blueprint),
    ...sourceFactsCoverageFindings(lesson, blueprint),
    ...(baseAudit.findings || []),
    ...coverageFindings,
  ]);
  const subjectValidation = subjectPeriodValidation(lesson, input, blueprint);
  const subjectFindings = subjectValidation.findings.filter((subjectFinding) =>
    !coreFindings.some((coreFinding) =>
      coreFinding.code === subjectFinding.code
      && (coreFinding.periodNumber === undefined || coreFinding.periodNumber === subjectFinding.periodNumber),
    ),
  );
  const findings = dedupeFindings([...coreFindings, ...subjectFindings]);
  const issues = Array.from(new Set([...(baseAudit.issues || []), ...subjectValidation.issues]));
  const targets = repairTargets(lesson, findings);
  const summary = {
    total: findings.length,
    errors: findings.filter((finding) => finding.severity === "error").length,
    warnings: findings.filter((finding) => finding.severity === "warning").length,
    suggestions: findings.filter((finding) => finding.severity === "suggestion").length,
    repairableErrors: repairableStagedFindings(findings).length,
  };
  const checkedAt = new Date().toISOString();
  const audit: PedagogyAudit = {
    ...baseAudit,
    status: issues.length || summary.errors ? "needs-review" : "passed",
    issues,
    findings,
    repairApplied: false,
    checkedAt,
  };
  return {
    subjectKind: blueprint.subjectKind,
    checkedAt,
    route: targets.length ? "repair" : "final-validation",
    summary,
    findings,
    repairTargets: targets,
    audit,
  };
}
