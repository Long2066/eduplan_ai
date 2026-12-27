import "server-only";
import type { StagedBlueprintArtifact } from "@/lib/generation/blueprint";
import type { StagedPeriodArtifact } from "@/lib/generation/period-generation";
import {
  requireResolvedLessonTitle,
  resolveLessonTitle,
} from "@/lib/lesson-title";
import {
  activityPhaseKey,
  canonicalizeOrderedActivityPhases,
  cleanActorPrefix,
  ensureNonEmptyOutcomes,
  normalizeActionActor,
  sanitizeMaterials,
  sanitizePeriodFocus,
} from "@/lib/lesson-format";
import { normalizeLessonContinuityPlan } from "@/lib/lesson-continuity";
import { sanitizeNaturalSocialSourceInventoryForLesson } from "@/lib/natural-social-source-inventory";
import { bookContext } from "@/lib/subject-prompts";
import { attachHandwritingVisualsToActivities } from "@/lib/vietnamese-handwriting";
import {
  attachSgkCropsToLesson,
  ensureLessonFitsFirestoreLimit,
  resolveSgkAssetsForInput,
} from "@/lib/generation/sgk-crop";
import {
  ensureLessonDigitalCompetencies,
  hasExplicitOfflineOnlyFacilities,
} from "@/lib/digital-competency";
import { ensureConsistentTimeBreakdown } from "@/lib/generation/phase-generation";
import { normalizeMathContentDeep } from "@/lib/math-content";
import type { SubscriptionPlan } from "@/lib/model-strategy";
import type {
  LessonActivity,
  LessonInput,
  LessonOutcomes,
  LessonPlan,
  NaturalSocialLessonBlueprint,
  PeriodPlan,
  VietnameseLessonBlueprint,
} from "@/types/lesson";

export type StagedAssemblyArtifact = {
  subjectKind: StagedBlueprintArtifact["subjectKind"];
  periodCount: number;
  repairApplied: boolean;
  models: string[];
  providers: Array<"openai" | "openrouter" | "gateway">;
  fallbackUsed: boolean;
  lesson: LessonPlan;
};

type JsonObject = Record<string, unknown>;

const ADJUSTMENT_PLACEHOLDER = "........................................................................................................................................";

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

function nonEmptyString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function stringArray(value: unknown) {
  return Array.isArray(value)
    ? value.map(nonEmptyString).filter((item): item is string => Boolean(item))
    : [];
}

function uniqueStrings(values: string[]) {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = value.toLocaleLowerCase("vi").replace(/\s+/g, " ").trim();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function uniqueValues<T>(values: T[]) {
  return Array.from(new Set(values));
}

function sanitizeRenderStringsDeep<T>(value: T): T {
  if (typeof value === "string") {
    return value
      .replace(/\bhọc sinh yếu\b/giu, "học sinh cần hỗ trợ")
      .replace(/\bHS yếu\b/gu, "HS cần hỗ trợ")
      .replace(/\bhs yếu\b/giu, "HS cần hỗ trợ")
      .replace(/\btheo\s+ocr\b/giu, "theo ảnh SGK")
      .replace(/\btranh\/sgk\/ocr\b/giu, "tranh trong SGK")
      .replace(/\bocr\b/giu, "ảnh SGK")
      .replace(/\.\s*[:;]+/g, ".")
      .replace(/;\s*[.;]+/g, ";") as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeRenderStringsDeep(item)) as T;
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, sanitizeRenderStringsDeep(v)]),
    ) as T;
  }
  return value;
}

function outcomesFrom(value: unknown): LessonOutcomes {
  const raw = objectValue(value);
  const objectiveMetadata = Array.isArray(raw.objectiveMetadata)
    ? raw.objectiveMetadata
    : [];
  return {
    generalCompetencies: stringArray(raw.generalCompetencies),
    specificCompetencies: stringArray(raw.specificCompetencies),
    qualities: stringArray(raw.qualities),
    knowledgeAndSkills: stringArray(raw.knowledgeAndSkills),
    digitalCompetencies: stringArray(raw.digitalCompetencies),
    ...(objectiveMetadata.length ? { objectiveMetadata: objectiveMetadata as LessonOutcomes["objectiveMetadata"] } : {}),
  };
}

function mergeOutcomes(primary: unknown, periods: PeriodPlan[]): LessonOutcomes {
  const primaryOutcomes = outcomesFrom(primary);
  const periodOutcomes = periods.map((period) => outcomesFrom(period.outcomes));
  const mergedMetadata = [
    ...(primaryOutcomes.objectiveMetadata || []),
    ...periodOutcomes.flatMap((outcomes) => outcomes.objectiveMetadata || []),
  ];
  const metadataIds = new Set<string>();
  return {
    generalCompetencies: uniqueStrings([
      ...primaryOutcomes.generalCompetencies,
      ...periodOutcomes.flatMap((outcomes) => outcomes.generalCompetencies),
    ]),
    specificCompetencies: uniqueStrings([
      ...primaryOutcomes.specificCompetencies,
      ...periodOutcomes.flatMap((outcomes) => outcomes.specificCompetencies),
    ]),
    qualities: uniqueStrings([
      ...primaryOutcomes.qualities,
      ...periodOutcomes.flatMap((outcomes) => outcomes.qualities),
    ]),
    knowledgeAndSkills: uniqueStrings([
      ...primaryOutcomes.knowledgeAndSkills,
      ...periodOutcomes.flatMap((outcomes) => outcomes.knowledgeAndSkills),
    ]).slice(0, 10),
    digitalCompetencies: uniqueStrings([
      ...(primaryOutcomes.digitalCompetencies || []),
      ...periodOutcomes.flatMap((outcomes) => outcomes.digitalCompetencies || []),
    ]),
    ...(mergedMetadata.length ? {
      objectiveMetadata: mergedMetadata.filter((item) => {
        const id = nonEmptyString(item.id);
        if (!id || metadataIds.has(id)) return false;
        metadataIds.add(id);
        return true;
      }),
    } : {}),
  };
}

function buildMatchedStudentFallback(teacherAction: string): string {
  const lower = teacherAction.toLocaleLowerCase("vi");
  if (/chốt|kết luận|chuyển\s+(?:sang|vào|ý)|giới thiệu.*(?:phần|hoạt động|nội dung)/i.test(lower)) {
    return "HS lắng nghe nhận xét của GV, ghi nhớ trọng tâm và sẵn sàng chuyển sang hoạt động tiếp theo.";
  }
  if (/nhận xét|khen|tuyên dương|góp ý|chữa|đối chiếu/i.test(lower)) {
    return "HS lắng nghe nhận xét, tự đối chiếu sản phẩm/kết quả của mình và điều chỉnh khi cần.";
  }
  if (/viết mẫu|làm mẫu|thị phạm/i.test(lower)) {
    return "HS chú ý quan sát GV làm mẫu, ghi nhớ thao tác trọng tâm và chuẩn bị thực hành.";
  }
  if (/hỏi|\?|nêu|vì sao|như thế nào/i.test(lower)) {
    return "HS suy nghĩ dựa trên ngữ liệu/hình ảnh bài học, giơ tay nêu câu trả lời và lắng nghe bạn bổ sung.";
  }
  if (/chiếu|quan sát|tranh|hình|lược đồ|sơ đồ|mô hình/i.test(lower)) {
    return "HS quan sát kĩ hình ảnh/học liệu, xác định chi tiết trọng tâm và trao đổi nhanh với bạn bên cạnh.";
  }
  return "HS thực hiện nhiệm vụ học tập theo hướng dẫn của GV, hoàn thành sản phẩm và chia sẻ kết quả.";
}

function normalizeAndPairActivityActions(activity: LessonActivity): LessonActivity {
  const rawTeacher = stringArray(activity.teacherActions);
  const rawStudent = stringArray(activity.studentActions);

  const cleanLine = (line: string, actor: "GV" | "HS", fallback: string) => {
    // Strip leading bullets "- " or "• " while preserving multi-line "+ " dialogue sub-bullets
    const lines = line.replace(/\r\n/g, "\n").split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return normalizeActionActor("", actor, fallback);
    const firstNormalized = normalizeActionActor(lines[0]!.replace(/^[-–—•*]\s+/, ""), actor, fallback);
    if (lines.length === 1) return firstNormalized;
    return [firstNormalized, ...lines.slice(1)].join("\n");
  };

  const count = Math.max(rawTeacher.length, rawStudent.length);
  if (count === 0) return activity;

  const teacherActions: string[] = [];
  const studentActions: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const tRaw = rawTeacher[i];
    const tNorm = cleanLine(
      tRaw || "",
      "GV",
      "GV quan sát, gợi mở câu hỏi hỗ trợ và nhận xét quá trình thực hiện nhiệm vụ của HS.",
    );
    const sRaw = rawStudent[i];
    const sNorm = cleanLine(
      sRaw || "",
      "HS",
      buildMatchedStudentFallback(tNorm),
    );
    teacherActions.push(tNorm);
    studentActions.push(sNorm);
  }

  return {
    ...activity,
    teacherActions,
    studentActions,
  };
}

function synthesizeActivitySuccessCriteria(activity: LessonActivity): string[] {
  const existing = stringArray(activity.successCriteria);
  if (existing.length > 0) return existing;

  const products = stringArray(activity.learningProducts);
  const phase = activityPhaseKey(activity);
  const firstProduct = products[0] || "";
  if (firstProduct) {
    const compactProd = firstProduct.replace(/[.]+$/u, "").trim();
    if (phase === "Khởi động") {
      return [`Tham gia tích cực và hoàn thành: ${compactProd}.`];
    }
    if (phase === "Vận dụng") {
      return [`Liên hệ thực tế phù hợp và trình bày rõ: ${compactProd}.`];
    }
    return [`Thực hiện đúng yêu cầu, có căn cứ/sản phẩm rõ ràng (${compactProd}).`];
  }
  const obj = (activity.objective || "").replace(/[.]+$/u, "").trim();
  if (obj) {
    return [`Đạt mục tiêu hoạt động: ${obj.charAt(0).toLocaleLowerCase("vi")}${obj.slice(1)}.`];
  }
  return ["Hoàn thành đúng yêu cầu nhiệm vụ và trình bày rõ kết quả."];
}

export function healPeriodActivityDurations(
  activities: LessonActivity[],
  targetDuration: number,
  options: { allowReserveMinutes?: number } = {},
): LessonActivity[] {
  if (!activities.length) return activities;
  const hasExplicitMinutes = activities.some((act) => Number.isFinite(Number(act.durationMinutes)) && Number(act.durationMinutes) > 0);
  if (!hasExplicitMinutes) return activities;

  const reserveAllowance = Math.max(0, Math.min(5, Math.floor(options.allowReserveMinutes ?? 0)));
  const minAcceptedTotal = Math.max(activities.length * 2, targetDuration - reserveAllowance);
  const maxAcceptedTotal = targetDuration;

  const defaultForIndex = (idx: number, len: number) => {
    if (len === 1) return targetDuration;
    if (len === 2) return idx === 0 ? Math.min(10, Math.floor(targetDuration * 0.35)) : targetDuration - Math.min(10, Math.floor(targetDuration * 0.35));
    if (len === 3) return idx === 0 ? 5 : idx === 1 ? targetDuration - 12 : 7;
    const defaults4 = [5, Math.max(12, targetDuration - 20), 10, 5];
    return defaults4[idx] ?? 5;
  };

  const mins = activities.map((act, idx) => {
    const raw = Math.round(Number(act.durationMinutes));
    return Number.isFinite(raw) && raw >= 2 ? raw : defaultForIndex(idx, activities.length);
  });

  const currentSum = mins.reduce((sum, m) => sum + m, 0);
  // Preserve intentional 2-3 min classroom transition reserve (e.g. 32+3 or 33+2 in Tiếng Việt / TN&XH) without double-counting!
  if (currentSum >= minAcceptedTotal && currentSum <= maxAcceptedTotal) {
    return activities.map((act, idx) => ({
      ...act,
      durationMinutes: mins[idx],
    }));
  }

  const desiredTotal = currentSum < minAcceptedTotal ? minAcceptedTotal : maxAcceptedTotal;
  let diff = desiredTotal - currentSum;

  // Dynamic priority order supporting 1, 2, 3, or 4+ activities without assuming length === 4 (P1-04)
  const adjustOrder = activities.length === 1
    ? [0]
    : activities.length === 2
      ? [1, 0]
      : activities.length === 3
        ? [1, 2, 0]
        : [1, 2, ...Array.from({ length: activities.length - 3 }, (_, k) => k + 3), 0];

  let guard = 0;
  while (diff !== 0 && guard < 60) {
    guard += 1;
    let changed = false;
    for (const idx of adjustOrder) {
      if (idx >= mins.length || diff === 0) continue;
      const minFloor = activities.length === 1 ? 2 : (idx === 0 || idx === mins.length - 1 ? 3 : 5);
      if (diff > 0) {
        mins[idx]! += 1;
        diff -= 1;
        changed = true;
      } else if (mins[idx]! > minFloor) {
        mins[idx]! -= 1;
        diff += 1;
        changed = true;
      }
    }
    if (!changed) break;
  }

  return activities.map((act, idx) => ({
    ...act,
    durationMinutes: mins[idx],
  }));
}

function reserveMinutesForSubject(subjectKind: StagedBlueprintArtifact["subjectKind"], subjectName: string, targetDuration: number): number {
  if (targetDuration !== 35) return 0;
  if (
    subjectKind === "vietnamese"
    || subjectKind === "natural-social"
    || /^(?:tiếng\s*việt|tự\s*nhiên\s*và\s*xã\s*hội|tnxh)$/iu.test((subjectName || "").trim())
  ) {
    return 3;
  }
  return 0;
}

function normalizePeriodActivities(
  rawActivities: LessonActivity[],
  targetDuration: number,
  isMathSubject: boolean,
  allowReserveMinutes = 0,
): LessonActivity[] {
  const ordered = canonicalizeOrderedActivityPhases(rawActivities);
  const durationHealed = healPeriodActivityDurations(ordered, targetDuration, { allowReserveMinutes });
  return durationHealed.map((rawAct) => {
    const sanitized = sanitizeRenderStringsDeep(rawAct);
    const mathCleaned = isMathSubject ? normalizeMathContentDeep(sanitized) : sanitized;
    const paired = normalizeAndPairActivityActions(mathCleaned);
    const hasExplicitMinutes = Number.isFinite(Number(paired.durationMinutes)) && Number(paired.durationMinutes) > 0;
    const successCriteria = synthesizeActivitySuccessCriteria(paired);
    return {
      ...paired,
      successCriteria,
      ...(hasExplicitMinutes ? { timeBreakdown: ensureConsistentTimeBreakdown(paired) } : {}),
    };
  });
}

function refreshTimeBreakdowns(lesson: LessonPlan): LessonPlan {
  const updateList = (acts: LessonActivity[]) =>
    acts.map((act) => {
      const hasExplicitMinutes = Number.isFinite(Number(act.durationMinutes)) && Number(act.durationMinutes) > 0;
      return hasExplicitMinutes
        ? { ...act, timeBreakdown: ensureConsistentTimeBreakdown(act) }
        : act;
    });

  if (lesson.periodPlans?.length) {
    const periodPlans = lesson.periodPlans.map((p) => ({
      ...p,
      activities: updateList(p.activities || []),
    }));
    return {
      ...lesson,
      periodPlans,
      activities: periodPlans.flatMap((p) => p.activities),
    };
  }
  return {
    ...lesson,
    activities: updateList(lesson.activities || []),
  };
}

function healContinuityPlan(
  rawPlan: unknown,
  expectedPeriods: number,
): LessonPlan["meta"]["continuityPlan"] | undefined {
  if (!rawPlan || typeof rawPlan !== "object" || Array.isArray(rawPlan)) return undefined;
  const normalized = normalizeLessonContinuityPlan(rawPlan, expectedPeriods);
  if (!normalized) return undefined;
  if (!normalized.sourceUnits.length && !normalized.clusters.length) {
    return normalized;
  }

  const validUnitMap = new Map(normalized.sourceUnits.map((u) => [u.unitId, u]));
  const assignedRequired = new Set<string>();
  const cleanedClusters = normalized.clusters
    .map((cluster, idx) => {
      const pNum = cluster.periodNumber && cluster.periodNumber >= 1 && cluster.periodNumber <= expectedPeriods
        ? cluster.periodNumber
        : Math.min(expectedPeriods, (idx % expectedPeriods) + 1);
      const filteredUnits = cluster.sourceUnitIds.filter((uid) => {
        const unit = validUnitMap.get(uid);
        if (!unit) return false;
        if (!unit.allowReuse && assignedRequired.has(uid)) return false;
        assignedRequired.add(uid);
        return true;
      });
      return {
        ...cluster,
        periodNumber: pNum,
        sourceUnitIds: filteredUnits,
      };
    })
    .filter((c) => c.sourceUnitIds.length > 0);

  for (const unit of normalized.sourceUnits) {
    if (unit.required === false || assignedRequired.has(unit.unitId)) continue;
    const targetPeriod = unit.preferredPeriodNumber && unit.preferredPeriodNumber >= 1 && unit.preferredPeriodNumber <= expectedPeriods
      ? unit.preferredPeriodNumber
      : 1;
    const existingCluster = cleanedClusters.find((c) => c.periodNumber === targetPeriod) || cleanedClusters[0];
    if (existingCluster) {
      existingCluster.sourceUnitIds.push(unit.unitId);
    } else {
      cleanedClusters.push({
        clusterId: `cluster-auto-p${targetPeriod}`,
        label: unit.label || `Cụm nội dung tiết ${targetPeriod}`,
        sourceUnitIds: [unit.unitId],
        periodNumber: targetPeriod,
        mustStayTogether: true,
        prerequisiteClusterIds: [],
      });
    }
    assignedRequired.add(unit.unitId);
  }

  const clusterPeriodById = new Map(cleanedClusters.map((c) => [c.clusterId, c.periodNumber || 1]));
  const finalClusters = cleanedClusters.map((c) => ({
    ...c,
    prerequisiteClusterIds: (c.prerequisiteClusterIds || []).filter((preId) => {
      if (preId === c.clusterId) return false;
      const prePeriod = clusterPeriodById.get(preId);
      return prePeriod !== undefined && prePeriod <= (c.periodNumber || 1);
    }),
  }));

  return {
    ...normalized,
    clusters: finalClusters,
  };
}

function materialDefaults(subjectKind: StagedBlueprintArtifact["subjectKind"], subjectName = "", offlineOnly = false) {
  if (subjectKind === "math") {
    return {
      teacher: ["Ảnh SGK/tranh bài toán", "Bảng phụ hoặc phiếu tóm tắt", "Thẻ số/thẻ dữ kiện"],
      students: ["SGK", "Vở Toán", "Bảng con hoặc phiếu học tập"],
    };
  }
  if (subjectKind === "vietnamese") {
    return {
      teacher: ["Ảnh SGK/tranh minh họa", "Bảng phụ, thẻ từ hoặc phiếu học tập"],
      students: ["SGK Tiếng Việt", "Vở ghi/vở bài tập", "Bảng con hoặc phiếu học tập"],
    };
  }
  if (subjectKind === "natural-social") {
    return {
      teacher: ["Ảnh SGK/tranh minh họa", "Vật thật hoặc mô hình an toàn", "Phiếu/bảng quan sát"],
      students: ["SGK", "Vở hoặc phiếu học tập", "Bút màu/thẻ học tập"],
    };
  }

  const s = subjectName.trim().toLocaleLowerCase("vi");
  if (/mĩ thuật|mỹ thuật/.test(s)) {
    return {
      teacher: ["Tranh, ảnh sản phẩm/tác phẩm mẫu SGK Mĩ thuật", "Bảng phụ, vật mẫu hoặc hình minh họa quy trình tạo hình"],
      students: ["SGK Mĩ thuật", "Giấy vẽ A4, bút chì, tẩy, màu vẽ (màu sáp/màu nước)", "Đất nặn, giấy màu, kéo thủ công an toàn, keo dán"],
    };
  }
  if (/âm nhạc/.test(s)) {
    return {
      teacher: [
        offlineOnly ? "Nhạc cụ giai điệu hoặc giọng hát mẫu của GV, tranh minh họa SGK" : "File âm thanh bài hát mẫu, tranh minh họa SGK Âm nhạc",
        "Nhạc cụ gõ (thanh phách, song loan, trống nhỏ)",
      ],
      students: ["SGK Âm nhạc", "Nhạc cụ gõ (thanh phách) hoặc vỗ tay theo phách"],
    };
  }
  if (/thể chất|thể dục|gdtc/.test(s)) {
    return {
      teacher: ["Còi thể thao, tranh minh họa động tác SGK GDTC", "Sân tập bằng phẳng, an toàn, vạch giới hạn/nón mốc"],
      students: ["Trang phục, giày thể thao gọn gàng, an toàn"],
    };
  }
  if (/khoa học/.test(s)) {
    return {
      teacher: ["Tranh ảnh/sơ đồ SGK Khoa học", "Dụng cụ quan sát/thí nghiệm đơn giản, an toàn", "Phiếu quan sát và ghi nhận kết quả"],
      students: ["SGK Khoa học", "Vở ghi, phiếu học tập nhóm"],
    };
  }
  if (/lịch sử|địa lí|địa lý/.test(s)) {
    return {
      teacher: ["Lược đồ, bản đồ, tranh tư liệu SGK Lịch sử và Địa lí", "Phiếu học tập, bảng phụ"],
      students: ["SGK Lịch sử và Địa lí", "Vở ghi, phiếu học tập"],
    };
  }
  if (/tin học/.test(s)) {
    return {
      teacher: [
        offlineOnly ? "Tranh in giao diện phần mềm, bộ thẻ lệnh mô phỏng (unplugged)" : "Máy tính GV, phần mềm học tập, bộ thẻ lệnh dự phòng",
        "Phiếu hướng dẫn thao tác theo cặp/nhóm",
      ],
      students: [
        "SGK Tin học",
        offlineOnly ? "Phiếu thực hành và bộ thẻ thao tác nhóm" : "Máy tính thực hành theo cặp/nhóm (hoặc phiếu thao tác dự phòng)",
      ],
    };
  }
  if (/công nghệ/.test(s)) {
    return {
      teacher: ["Tranh ảnh/sơ đồ quy trình SGK Công nghệ", "Sản phẩm mẫu, bộ vật liệu/dụng cụ an toàn, phiếu đánh giá sản phẩm"],
      students: ["SGK Công nghệ", "Vở ghi, phiếu học tập, vật liệu thực hành an toàn theo bài"],
    };
  }
  if (/trải nghiệm|hđtn/.test(s)) {
    return {
      teacher: ["Tranh tình huống SGK Hoạt động trải nghiệm", "Thẻ tình huống/thẻ cảm xúc, bảng phụ"],
      students: ["SGK Hoạt động trải nghiệm", "Phiếu tự đánh giá / cam kết hành động"],
    };
  }

  return {
    teacher: ["Ảnh SGK/tranh minh họa bài học", "Bảng phụ hoặc phiếu học tập"],
    students: ["SGK", "Vở ghi hoặc phiếu học tập"],
  };
}

function harvestEssentialMaterialsFromActivities(
  activities: LessonActivity[],
  offlineOnly: boolean,
): { teacher: string[]; students: string[] } {
  const teacherExtra: string[] = [];
  const studentExtra: string[] = [];

  for (const act of activities) {
    for (const item of stringArray(act.inputOrMaterials)) {
      if (offlineOnly && /slide|tivi|ti vi|máy chiếu|video|wifi|internet/i.test(item)) continue;
      if (/phiếu|sgk|vở|bảng con|giấy vẽ|màu|đất nặn|kéo|keo|bút|thẻ/i.test(item)) {
        studentExtra.push(item);
      } else {
        teacherExtra.push(item);
      }
    }
  }

  const scriptText = activities
    .flatMap((a) => [...(a.teacherActions || []), ...(a.studentActions || []), ...(a.learningProducts || [])])
    .join(" ");

  if (/\bđất nặn\b/i.test(scriptText)) studentExtra.push("Đất nặn");
  if (/\bmàu sáp\b|\bmàu vẽ\b|\bbút màu\b/i.test(scriptText)) studentExtra.push("Màu vẽ (màu sáp/bút màu)");
  if (/\bgiấy vẽ\b|\bgiấy a4\b/i.test(scriptText)) studentExtra.push("Giấy vẽ A4");
  if (/\bkéo\b/i.test(scriptText) && /\bkeo\b|\bdán\b/i.test(scriptText)) studentExtra.push("Kéo thủ công an toàn, keo dán");
  if (/\bthanh phách\b|\bsong loan\b|\bnhạc cụ gõ\b/i.test(scriptText)) {
    teacherExtra.push("Nhạc cụ gõ (thanh phách, song loan)");
  }
  if (/\blược đồ\b|\bbản đồ\b/i.test(scriptText)) {
    teacherExtra.push("Lược đồ / bản đồ theo bài học SGK");
  }
  if (/\bthẻ tình huống\b/i.test(scriptText)) {
    teacherExtra.push("Bộ thẻ tình huống");
  }
  if (/\bcòi\b/i.test(scriptText) && /\bđội hình\b|\bsân\b/i.test(scriptText)) {
    teacherExtra.push("Còi thể thao, sân tập an toàn");
  }

  return {
    teacher: uniqueStrings(teacherExtra),
    students: uniqueStrings(studentExtra),
  };
}

function buildAssessmentWithFallback(
  rawAssessment: JsonObject,
  outcomes: LessonOutcomes,
  periods: PeriodPlan[],
): LessonPlan["assessment"] {
  const criteria = stringArray(rawAssessment.criteria);
  const evidence = stringArray(rawAssessment.evidence);
  const comments = stringArray(rawAssessment.comments);

  const allActivities = periods.flatMap((p) => p.activities || []);
  const synthesizedCriteria = criteria.length
    ? criteria
    : uniqueStrings([
        ...outcomes.knowledgeAndSkills.slice(0, 3),
        ...allActivities.flatMap((a) => stringArray(a.successCriteria)).slice(0, 3),
      ]).slice(0, 4);

  const synthesizedEvidence = evidence.length
    ? evidence
    : uniqueStrings(
        allActivities.flatMap((a) => stringArray(a.learningProducts)),
      ).slice(0, 4);

  const synthesizedComments = comments.length
    ? comments
    : [
        "Ghi nhận cụ thể sự tiến bộ, sản phẩm hoặc câu trả lời có căn cứ của học sinh theo Thông tư 27/2020/TT-BGDĐT (không so sánh học sinh với nhau).",
        "Gợi ý từng bước ngắn gọn, trực quan để hỗ trợ kịp thời học sinh còn lúng túng ngay trong hoạt động.",
      ];

  return {
    criteria: synthesizedCriteria,
    evidence: synthesizedEvidence,
    comments: synthesizedComments,
  };
}

function validateAndOrderPeriods(
  input: LessonInput,
  blueprint: StagedBlueprintArtifact,
  periodArtifacts: StagedPeriodArtifact[],
) {
  const total = positiveInteger(input.periods);
  if (periodArtifacts.length !== total) {
    throw new Error(`Không thể ghép giáo án: cần đủ ${total} tiết nhưng chỉ tìm thấy ${periodArtifacts.length}.`);
  }

  const isMathSubject = blueprint.subjectKind === "math" || /\btoán\b/i.test(input.subject || "");
  const seen = new Set<number>();
  const ordered = periodArtifacts.slice().sort((left, right) => left.periodNumber - right.periodNumber);
  return ordered.map((artifact, index): PeriodPlan => {
    const expectedNumber = index + 1;
    if (artifact.subjectKind !== blueprint.subjectKind) {
      throw new Error(`Không thể ghép giáo án: artifact tiết ${expectedNumber} không khớp môn học của blueprint.`);
    }
    if (seen.has(artifact.periodNumber)) {
      throw new Error(`Không thể ghép giáo án: periodNumber ${artifact.periodNumber} bị trùng.`);
    }
    seen.add(artifact.periodNumber);
    if (artifact.periodNumber !== expectedNumber || artifact.period.periodNumber !== expectedNumber) {
      throw new Error(`Không thể ghép giáo án: thứ tự tiết không liên tục tại tiết ${expectedNumber}.`);
    }
    if (!Array.isArray(artifact.period.activities) || !artifact.period.activities.length) {
      throw new Error(`Không thể ghép giáo án: tiết ${expectedNumber} chưa có hoạt động.`);
    }
    const targetDuration = positiveInteger(input.duration, 35);
    const allowReserveMinutes = reserveMinutesForSubject(blueprint.subjectKind, input.subject, targetDuration);
    const cleanedFocus = sanitizePeriodFocus(
      nonEmptyString(artifact.period.focus),
      `Tiết ${expectedNumber}: ${input.lessonTitle || input.subject}`,
    );
    const rawOutcomes = sanitizeRenderStringsDeep(artifact.period.outcomes);
    const normalizedOutcomes = isMathSubject ? normalizeMathContentDeep(rawOutcomes) : rawOutcomes;
    const normalizedActivities = normalizePeriodActivities(
      artifact.period.activities as LessonActivity[],
      targetDuration,
      isMathSubject,
      allowReserveMinutes,
    );
    const cleanedHandoff = sanitizeRenderStringsDeep(artifact.handoff || artifact.period.handoff || undefined);

    return {
      ...artifact.period,
      periodNumber: expectedNumber,
      focus: isMathSubject ? normalizeMathContentDeep(cleanedFocus) : cleanedFocus,
      outcomes: ensureNonEmptyOutcomes(normalizedOutcomes, cleanedFocus || input.lessonTitle || input.subject),
      activities: normalizedActivities,
      handoff: cleanedHandoff,
    };
  });
}

function contextNotes(
  blueprint: JsonObject,
  subjectKind: StagedBlueprintArtifact["subjectKind"],
  periods: PeriodPlan[],
) {
  const notes = stringArray(objectValue(blueprint.contextFit).notes);
  if (subjectKind === "natural-social") {
    const core = objectValue(blueprint.naturalSocialCore);
    notes.push(...stringArray(core.safetyNotes).map((note) => `Lưu ý an toàn: ${note}`));
    notes.push(...stringArray(core.localConnectionRules).map((note) => `Địa phương hóa: ${note}`));
  }
  periods.forEach((period) => {
    const continuity = period.handoff?.nextBridge || period.handoff?.learned;
    if (continuity) notes.push(`Tiết ${period.periodNumber}: ${continuity}`);
  });
  return uniqueStrings(notes);
}

export async function assembleStagedLesson(
  input: LessonInput,
  blueprintArtifact: StagedBlueprintArtifact,
  periodArtifacts: StagedPeriodArtifact[],
  plan: SubscriptionPlan,
  repairApplied = false,
): Promise<StagedAssemblyArtifact> {
  const blueprint = objectValue(blueprintArtifact.blueprint);
  const orderedArtifacts = periodArtifacts.slice().sort((left, right) => left.periodNumber - right.periodNumber);
  const periods = validateAndOrderPeriods(input, blueprintArtifact, orderedArtifacts);
  const title = requireResolvedLessonTitle(resolveLessonTitle({
    subject: input.subject,
    candidates: [
      {
        value: blueprintArtifact.sourceTruth?.lessonTitle,
        source: "source-truth",
        confidence: blueprintArtifact.sourceTruth?.lessonIdentity?.confidence || 0.95,
      },
      { value: input.lessonTitle, source: "user-input", confidence: 0.95 },
      { value: blueprintArtifact.sourceFacts?.lessonTitle, source: "source-facts", confidence: 0.9 },
      { value: blueprintArtifact.lessonMap?.lessonTitle, source: "lesson-map", confidence: 0.85 },
      { value: blueprint.lessonTitle, source: "blueprint", confidence: 0.8 },
    ],
  }));

  const hasExplicitAssetImages = (input.uploadedAssets || []).some(
    (a) =>
      a.type === "image" &&
      ((a.dataUrl && a.dataUrl.startsWith("data:image/")) ||
        Boolean(a.taphuanBookKey || a.taphuanPage || (a.name && /trang|page/i.test(a.name)))),
  );
  const hasCatalogHydratableImages = Boolean(
    input.selectedLessonId && resolveSgkAssetsForInput(input).length > 0,
  );
  const hasSgkImages = hasExplicitAssetImages || hasCatalogHydratableImages;

  let processedPeriods = periods;

  // Luôn đính kèm thẻ mẫu chữ chuẩn ô li đã kiểm chứng cho hoạt động Tập viết Tiếng Việt
  if (blueprintArtifact.subjectKind === "vietnamese") {
    processedPeriods = periods.map((period) => ({
      ...period,
      activities: attachHandwritingVisualsToActivities(
        period.activities,
        title,
        period.focus,
        { embedBase64: true },
      ),
    }));
  }

  const models = uniqueStrings([
    blueprintArtifact.model || "",
    ...orderedArtifacts.map((artifact) => artifact.model),
  ].filter(Boolean));
  const providers = uniqueValues([
    ...(blueprintArtifact.provider ? [blueprintArtifact.provider] : []),
    ...orderedArtifacts.map((artifact) => artifact.provider),
  ]);

  const offlineOnly = hasExplicitOfflineOnlyFacilities(input);
  const fallbackMaterials = materialDefaults(blueprintArtifact.subjectKind, input.subject, offlineOnly);
  const rawMaterials = objectValue(blueprint.materials);
  const bpTeacherMaterials = stringArray(rawMaterials.teacher);
  const bpStudentMaterials = stringArray(rawMaterials.students);
  const allPeriodActivities = processedPeriods.flatMap((p) => p.activities);
  const harvestedMaterials = harvestEssentialMaterialsFromActivities(allPeriodActivities, offlineOnly);

  const teacherMaterials = bpTeacherMaterials.length
    ? uniqueStrings([...bpTeacherMaterials, ...harvestedMaterials.teacher])
    : uniqueStrings([...fallbackMaterials.teacher, ...harvestedMaterials.teacher]);
  const studentMaterials = bpStudentMaterials.length
    ? uniqueStrings([...bpStudentMaterials, ...harvestedMaterials.students])
    : uniqueStrings([...fallbackMaterials.students, ...harvestedMaterials.students]);

  const rawAssessment = objectValue(blueprint.assessment);
  const modelUsed = orderedArtifacts[orderedArtifacts.length - 1]?.model
    || blueprintArtifact.model
    || "unknown";
  const sourceInventory = blueprintArtifact.subjectKind === "natural-social"
    ? sanitizeNaturalSocialSourceInventoryForLesson(
        input,
        blueprint.sourceInventory || blueprintArtifact.sourceInventory,
        blueprintArtifact.classification as any,
      )
    : blueprint.sourceInventory || blueprintArtifact.sourceInventory;
  const continuityPlan = healContinuityPlan(blueprint.continuityPlan, processedPeriods.length);
  const primaryBlueprintOutcomes = blueprint.outcomes || blueprint.sharedOutcomes;
  const mergedLessonOutcomes = ensureNonEmptyOutcomes(
    mergeOutcomes(primaryBlueprintOutcomes, processedPeriods),
    title,
  );

  const lesson: LessonPlan = {
    generalInfo: {
      subject: input.subject,
      grade: input.grade,
      lessonTitle: title,
      book: bookContext(input),
      periods: processedPeriods.length,
      duration: positiveInteger(input.duration, 35),
    },
    outcomes: mergedLessonOutcomes,
    materials: sanitizeMaterials({
      teacher: teacherMaterials,
      students: studentMaterials,
    }),
    activities: allPeriodActivities,
    periodPlans: processedPeriods,
    assessment: buildAssessmentWithFallback(rawAssessment, mergedLessonOutcomes, processedPeriods),
    adjustments: {
      suitablePoints: [ADJUSTMENT_PLACEHOLDER],
      pointsToAdjust: [ADJUSTMENT_PLACEHOLDER],
      nextLessonDirection: [ADJUSTMENT_PLACEHOLDER],
    },
    contextFit: {
      notes: contextNotes(blueprint, blueprintArtifact.subjectKind, processedPeriods),
    },
    meta: {
      style: input.style,
      modelUsed,
      createdAt: new Date().toISOString(),
      plan,
      ...(blueprintArtifact.subjectKind === "vietnamese" && sourceInventory
        ? { vietnameseSourceInventory: sourceInventory as VietnameseLessonBlueprint["sourceInventory"] }
        : {}),
      ...(blueprintArtifact.subjectKind === "natural-social" && sourceInventory
        ? { naturalSocialSourceInventory: sourceInventory as NaturalSocialLessonBlueprint["sourceInventory"] }
        : {}),
      ...(continuityPlan ? { continuityPlan: continuityPlan as LessonPlan["meta"]["continuityPlan"] } : {}),
    },
  };

  const withDigital = refreshTimeBreakdowns(ensureLessonDigitalCompetencies(input, lesson));
  const withSgkCrops = hasSgkImages
    ? await attachSgkCropsToLesson(withDigital, input, { preferCropUrl: true })
    : withDigital;
  const finalLesson = await ensureLessonFitsFirestoreLimit(withSgkCrops, 760_000);

  return {
    subjectKind: blueprintArtifact.subjectKind,
    periodCount: periods.length,
    repairApplied,
    models,
    providers,
    fallbackUsed: blueprintArtifact.fallbackUsed || periodArtifacts.some((artifact) => artifact.fallbackUsed),
    lesson: finalLesson,
  };
}

/**
 * Hậu xử lý đồng nhất dùng chung cho cả luồng single-shot fallback (/api/lesson/generate)
 * để bảo đảm 100% đường sinh KHBD đều hưởng cùng chuẩn thời lượng, YCCĐ, học liệu 12 môn,
 * đánh giá TT 27, năng lực số TT 02, mẫu chữ Tiếng Việt và chuẩn LaTeX Toán (P1-01).
 */
export function postProcessSingleShotLesson(input: LessonInput, rawLesson: LessonPlan): LessonPlan {
  const subjectName = rawLesson.generalInfo?.subject || input.subject || "";
  const isMath = /\btoán\b/iu.test(subjectName);
  const isVietnamese = /tiếng\s*việt/iu.test(subjectName);
  const isNaturalSocial = /tự\s*nhiên\s*và\s*xã\s*hội|tnxh/iu.test(subjectName);
  const subjectKind: StagedBlueprintArtifact["subjectKind"] = isMath
    ? "math"
    : isVietnamese
      ? "vietnamese"
      : isNaturalSocial
        ? "natural-social"
        : "default";
  const targetDuration = positiveInteger(rawLesson.generalInfo?.duration || input.duration, 35);
  const allowReserve = reserveMinutesForSubject(subjectKind, subjectName, targetDuration);
  const title = nonEmptyString(rawLesson.generalInfo?.lessonTitle) || nonEmptyString(input.lessonTitle) || subjectName;

  let periodPlans = rawLesson.periodPlans?.length
    ? rawLesson.periodPlans.map((p, idx) => {
        const pNum = positiveInteger(p.periodNumber, idx + 1);
        const cleanedFocus = sanitizePeriodFocus(nonEmptyString(p.focus), `Tiết ${pNum}: ${title}`);
        const acts = normalizePeriodActivities(p.activities || [], targetDuration, isMath, allowReserve);
        const withHw = isVietnamese
          ? attachHandwritingVisualsToActivities(acts, title, cleanedFocus, { embedBase64: true })
          : acts;
        const pOut = sanitizeRenderStringsDeep(p.outcomes);
        return {
          ...p,
          periodNumber: pNum,
          focus: isMath ? normalizeMathContentDeep(cleanedFocus) : cleanedFocus,
          outcomes: ensureNonEmptyOutcomes(isMath ? normalizeMathContentDeep(pOut) : pOut, cleanedFocus),
          activities: withHw,
          handoff: sanitizeRenderStringsDeep(p.handoff),
        };
      })
    : undefined;

  let topActivities = periodPlans?.length
    ? periodPlans.flatMap((p) => p.activities)
    : normalizePeriodActivities(rawLesson.activities || [], targetDuration, isMath, allowReserve);

  if (!periodPlans?.length && isVietnamese) {
    topActivities = attachHandwritingVisualsToActivities(topActivities, title, undefined, { embedBase64: true });
  }

  const offlineOnly = hasExplicitOfflineOnlyFacilities(input);
  const fallbackMats = materialDefaults(subjectKind, subjectName, offlineOnly);
  const harvested = harvestEssentialMaterialsFromActivities(topActivities, offlineOnly);
  const existingTeacherMats = stringArray(rawLesson.materials?.teacher);
  const existingStudentMats = stringArray(rawLesson.materials?.students);
  const mergedOutcomes = periodPlans?.length
    ? ensureNonEmptyOutcomes(mergeOutcomes(sanitizeRenderStringsDeep(rawLesson.outcomes), periodPlans), title)
    : ensureNonEmptyOutcomes(sanitizeRenderStringsDeep(rawLesson.outcomes), title);

  const normalized: LessonPlan = {
    ...rawLesson,
    generalInfo: {
      ...rawLesson.generalInfo,
      subject: subjectName,
      grade: rawLesson.generalInfo?.grade || input.grade,
      lessonTitle: title,
      duration: targetDuration,
      periods: periodPlans?.length || positiveInteger(rawLesson.generalInfo?.periods || input.periods, 1),
    },
    outcomes: isMath ? normalizeMathContentDeep(mergedOutcomes) : mergedOutcomes,
    materials: sanitizeMaterials({
      teacher: existingTeacherMats.length
        ? uniqueStrings([...existingTeacherMats, ...harvested.teacher])
        : uniqueStrings([...fallbackMats.teacher, ...harvested.teacher]),
      students: existingStudentMats.length
        ? uniqueStrings([...existingStudentMats, ...harvested.students])
        : uniqueStrings([...fallbackMats.students, ...harvested.students]),
    }),
    activities: topActivities,
    ...(periodPlans ? { periodPlans } : {}),
    assessment: buildAssessmentWithFallback(
      objectValue(rawLesson.assessment),
      mergedOutcomes,
      periodPlans || [{ periodNumber: 1, focus: title, activities: topActivities }],
    ),
  };

  return refreshTimeBreakdowns(ensureLessonDigitalCompetencies(input, normalized));
}
