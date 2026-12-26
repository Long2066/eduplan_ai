import "server-only";
import { extractAiJsonValue } from "@/lib/ai-json";
import { fetchAiJsonContent } from "@/lib/generation/ai-json-client";
import { stagedArtifactAnchor } from "@/lib/generation/section-validation";
import {
  STAGED_PHASES,
  STAGED_PHASE_LABELS,
  stagedActivityId,
  type GenerateStagedPhaseOptions,
  type RepairStagedPhaseOptions,
  type RepairStagedPhaseResult,
  type StagedPhaseArtifact,
  type StagedPhaseHandoff,
  type StagedPhaseInput,
  type StagedPhaseName,
} from "@/lib/generation/section-types";
import { normalizeMathContentDeep } from "@/lib/math-content";
import { maxActionPairsForDuration } from "@/lib/subject-checkers";
import {
  digitalCompetencyInstruction,
  learningContextGuidance,
  mathLatexPolicy,
  mathGradeBandGuidance,
  pedagogyProfileGuidance,
  vietnameseStrictGuidance,
  naturalSocialStrictGuidance,
  buildDeepScriptBlock,
  getHandwritingGuidanceBlock,
  getDigitalCompetencyPromptBlock,
} from "@/lib/subject-prompts";
import {
  classifyVietnameseLesson,
  getVietnameseGradeWorkflow,
} from "@/lib/vietnamese-pedagogy";
import {
  generateGrade1WritingInteractionUnits,
  extractTargetVowels,
  extractAppliedWords,
} from "@/lib/vietnamese-stroke-engine";
import { buildTeacherGuidePromptSection } from "@/lib/teacher-guide-mapping";
import type { LessonActivity, LessonActivityTimeBreakdown, VietnameseLessonClassification } from "@/types/lesson";

export function ensureConsistentTimeBreakdown(activity: LessonActivity): LessonActivityTimeBreakdown {
  const duration = Math.max(1, Math.round(Number(activity.durationMinutes) || 5));
  const text = [
    activity.phase,
    activity.title,
    activity.objective,
    ...(activity.teacherActions || []),
    ...(activity.studentActions || []),
    ...(activity.learningProducts || []),
  ].join(" ");

  const requiredKeys: Array<keyof LessonActivityTimeBreakdown> = [];
  if (/phát (phiếu|thẻ|đồ dùng)|thu (phiếu|bài|sản phẩm)|chia (phiếu|đồ dùng)/i.test(text)) requiredKeys.push("distributionMinutes");
  if (/suy nghĩ|đọc thầm|chuẩn bị ý/i.test(text)) requiredKeys.push("thinkingMinutes");
  if (/làm bài|viết|điền|ghi|hoàn thành phiếu|thực hành/i.test(text)) requiredKeys.push("workingMinutes");
  if (/trình bày|báo cáo|chia sẻ trước lớp/i.test(text)) requiredKeys.push("presentationMinutes");
  if (/nhận xét|góp ý|chữa bài|sửa bài|phản hồi/i.test(text)) requiredKeys.push("feedbackMinutes");
  if (/giáo viên chốt|gv chốt|kết luận|khái quát/i.test(text)) requiredKeys.push("consolidationMinutes");
  if (/chuyển (hoạt động|sang)|ổn định|thu dọn/i.test(text)) requiredKeys.push("transitionMinutes");

  const isGroup = activity.organization === "group" || /thảo luận nhóm|làm việc nhóm|trao đổi trong nhóm/i.test(text);
  if (isGroup) {
    if (!requiredKeys.includes("workingMinutes")) requiredKeys.push("workingMinutes");
    if (!requiredKeys.includes("presentationMinutes")) requiredKeys.push("presentationMinutes");
  }
  if (!requiredKeys.length) {
    requiredKeys.push("workingMinutes");
  }

  // Check if existing breakdown already satisfies exact sum and required operational keys
  const existing = activity.timeBreakdown;
  if (existing && typeof existing === "object") {
    const entries = Object.entries(existing).filter(
      ([, v]) => typeof v === "number" && Number.isFinite(v) && v >= 0,
    ) as Array<[keyof LessonActivityTimeBreakdown, number]>;
    const sum = entries.reduce((acc, [, v]) => acc + v, 0);
    const hasAllRequired = requiredKeys.every((k) => {
      if (k === "transitionMinutes") {
        return Number(existing.transitionMinutes || 0) > 0 || Number(existing.flexibleMinutes || 0) > 0;
      }
      return Number(existing[k] || 0) > 0;
    });
    const groupOk = !isGroup || duration < 6 || (
      Number(existing.workingMinutes || 0) + Number(existing.thinkingMinutes || 0) >= 3
      && Number(existing.presentationMinutes || 0) >= 1
    );
    if (entries.length > 0 && Math.abs(sum - duration) < 1e-6 && hasAllRequired && groupOk) {
      return Object.fromEntries(entries) as LessonActivityTimeBreakdown;
    }
  }

  // Allocate in half-minute units (units = duration * 2) to avoid floating-point errors even when many operations appear in a short phase
  const totalHalfUnits = duration * 2;
  const minHalfPerKey = requiredKeys.length <= duration ? 2 : 1;
  const alloc = new Map<keyof LessonActivityTimeBreakdown, number>();
  let remaining = totalHalfUnits;

  for (const key of requiredKeys) {
    const take = Math.min(minHalfPerKey, remaining);
    if (take > 0) {
      alloc.set(key, take);
      remaining -= take;
    }
  }

  // Ensure group discussion working+thinking >= 3 min (6 half-units) when duration >= 6
  if (isGroup && duration >= 6) {
    const currentWork = (alloc.get("workingMinutes") || 0) + (alloc.get("thinkingMinutes") || 0);
    const needed = Math.max(0, 6 - currentWork);
    const add = Math.min(needed, remaining);
    if (add > 0) {
      alloc.set("workingMinutes", (alloc.get("workingMinutes") || 0) + add);
      remaining -= add;
    }
  }

  // Assign leftover minutes to the primary activity bucket (workingMinutes > presentationMinutes > first key)
  if (remaining > 0) {
    const primaryKey: keyof LessonActivityTimeBreakdown = alloc.has("workingMinutes")
      ? "workingMinutes"
      : requiredKeys[0] || "workingMinutes";
    alloc.set(primaryKey, (alloc.get(primaryKey) || 0) + remaining);
    remaining = 0;
  }

  const result: LessonActivityTimeBreakdown = {};
  for (const [k, halfUnits] of alloc.entries()) {
    if (halfUnits > 0) {
      result[k] = halfUnits / 2;
    }
  }
  return result;
}

function buildMatchedStudentFallback(teacherStep: string): string {
  const t = teacherStep.trim();
  if (/^["“]?(?:gv\s+)?(?:nhận xét|chốt|kết luận)/i.test(t) || /chốt|kết luận|chuyển\s+(?:sang|vào|ý)|giới thiệu.*(?:phần|hoạt động|nội dung)/i.test(t)) {
    return "- HS lắng nghe nhận xét của GV, ghi nhớ kiến thức trọng tâm và tự đối chiếu, kiểm tra lại bài làm.";
  }
  if (/^\+/.test(t) || /\?|bao nhiêu|mấy|như thế nào|tại sao|vì sao|nêu|hãy/i.test(t)) {
    return "+ HS suy nghĩ, vận dụng dữ kiện bài học để nêu câu trả lời và giải thích cách làm trước lớp.";
  }
  if (/chiếu|quan sát|tranh|sơ đồ|mô hình|bảng/i.test(t)) {
    return "- HS quan sát hình ảnh/ngữ liệu, xác định các dữ kiện chính và nêu nhận xét theo yêu cầu của GV.";
  }
  if (/phát phiếu|giao nhiệm vụ|tổ chức|thảo luận|cặp đôi|nhóm/i.test(t)) {
    return "- HS nhận nhiệm vụ, thảo luận trao đổi cùng bạn và hoàn thành bài làm trên phiếu/bảng con.";
  }
  return "- HS quan sát hướng dẫn của GV, thực hiện yêu cầu học tập và ghi kết quả/trình bày sản phẩm.";
}

function isWeakStudentResponseForTeacher(teacherStep: string, studentStep: string): boolean {
  const teacher = teacherStep.toLowerCase();
  const student = studentStep.toLowerCase();
  const teacherRequiresResponse = /đặt câu hỏi|câu hỏi|yêu cầu|giao nhiệm vụ|hướng dẫn.*(tìm|xác định|viết|làm|thảo luận|trao đổi|đọc|tính|vẽ|lập|hoàn thành)|mời hs|tổ chức.*(thảo luận|trao đổi|làm việc|trình bày)/i.test(teacher);
  const studentHasMatchingAction = /trả lời|nêu|giải thích|chia sẻ|thảo luận|trao đổi|thực hiện|làm|đọc|viết|tìm|xác định|tính|vẽ|lập|hoàn thành|trình bày|báo cáo|nhận xét|ghi|đóng vai|vận dụng|quan sát|dự đoán|chọn|giơ|chỉ|cúi|co|duỗi|mở|cảm nhận|dừng|nghỉ|ghép|xếp|đánh dấu|đối chiếu|kiểm tra/i.test(student);
  const studentOnlyPassive = /^(?:[-+•]\s*)?hs\s+(lắng nghe|nghe|quan sát|theo dõi)(\.|$)/i.test(studentStep.trim()) && !studentHasMatchingAction;
  const teacherOnlyCloses = /chốt|kết luận|chuyển\s+(sang|vào|ý)|giới thiệu.*(phần|hoạt động|nội dung)/i.test(teacher);
  const studentUsesGenericFallback = /thực hiện nhiệm vụ tương ứng|phản hồi theo hướng dẫn|trao đổi kết quả và phản hồi|chuẩn bị thực hiện bước tiếp theo/i.test(student);
  return (teacherRequiresResponse && (!studentHasMatchingAction || studentOnlyPassive)) || (teacherOnlyCloses && studentUsesGenericFallback);
}

const GENERIC_STUDENT_FALLBACK_LINES = new Set([
  "- HS lắng nghe nhận xét của GV, ghi nhớ kiến thức trọng tâm và tự đối chiếu, kiểm tra lại bài làm.",
  "+ HS suy nghĩ, vận dụng dữ kiện bài học để nêu câu trả lời và giải thích cách làm trước lớp.",
  "- HS quan sát hình ảnh/ngữ liệu, xác định các dữ kiện chính và nêu nhận xét theo yêu cầu của GV.",
  "- HS nhận nhiệm vụ, thảo luận trao đổi cùng bạn và hoàn thành bài làm trên phiếu/bảng con.",
  "- HS quan sát hướng dẫn của GV, thực hiện yêu cầu học tập và ghi kết quả/trình bày sản phẩm.",
]);

function isGenericStudentFallbackEntry(entry: string): boolean {
  const lines = entry.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return lines.length > 0 && lines.every((l) => GENERIC_STUDENT_FALLBACK_LINES.has(l));
}

function isStudentActionLine(line: string): boolean {
  const trimmed = line.trim();
  if (/^(?:[-+•*]\s*)?(?:GV|Giáo\s+viên)\b/i.test(trimmed)) return false;
  return /^(?:[-+•*]\s*)?(?:HS|Học\s+sinh|Các\s+em|Một\s+(?:số\s+)?(?:HS|em|cặp|nhóm)|Đại\s+diện\s+(?:HS|cặp|nhóm)|Cả\s+lớp)\b/i.test(trimmed);
}

function isTeacherActionLine(line: string): boolean {
  return /^(?:[-+•*]\s*)?(?:GV|Giáo\s+viên)\b/i.test(line.trim());
}

function splitMultiLineActionIntoBlocks(entries: string[]): string[] {
  const blocks: string[] = [];
  for (const entry of entries) {
    const lines = entry.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let current: string[] = [];
    for (const line of lines) {
      if (/^-\s*/.test(line) && current.length > 0) {
        blocks.push(current.join("\n"));
        current = [line];
      } else {
        current.push(line);
      }
    }
    if (current.length > 0) blocks.push(current.join("\n"));
  }
  return blocks;
}

function distributeBlocksToMatchCount(blocks: string[], targetCount: number, weights: number[]): string[] {
  if (targetCount <= 0 || blocks.length <= targetCount) return blocks;
  const totalWeight = weights.reduce((a, b) => a + Math.max(1, b), 0) || targetCount;
  const result: string[] = [];
  let cursor = 0;
  for (let i = 0; i < targetCount; i++) {
    const remainingSlots = targetCount - i;
    const remainingBlocks = blocks.length - cursor;
    if (remainingSlots === 1) {
      result.push(blocks.slice(cursor).join("\n"));
      break;
    }
    const idealTake = Math.round((Math.max(1, weights[i] || 1) / totalWeight) * blocks.length);
    const take = Math.max(1, Math.min(remainingBlocks - (remainingSlots - 1), idealTake));
    result.push(blocks.slice(cursor, cursor + take).join("\n"));
    cursor += take;
  }
  return result;
}

function rescueMisplacedTeacherStudentActions(
  tActions: string[],
  sActions: string[],
): { tActions: string[]; sActions: string[] } {
  const pureTeacher: string[] = [];
  const misplacedStudent: string[] = [];

  for (const entry of tActions) {
    const lines = entry.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    if (isStudentActionLine(lines[0]!)) {
      misplacedStudent.push(entry);
      continue;
    }
    // Also detect trailing "- HS ..." block stuck inside a teacher entry
    const firstTrailingStudentIdx = lines.findIndex(
      (line, idx) => idx > 0 && isStudentActionLine(line) && lines.slice(idx).every((rest) => isStudentActionLine(rest) || /^\+\s*/.test(rest)),
    );
    if (firstTrailingStudentIdx > 0) {
      pureTeacher.push(lines.slice(0, firstTrailingStudentIdx).join("\n"));
      misplacedStudent.push(lines.slice(firstTrailingStudentIdx).join("\n"));
    } else {
      pureTeacher.push(entry);
    }
  }

  let nextT = tActions;
  let nextS = sActions;

  if (misplacedStudent.length > 0 && pureTeacher.length > 0) {
    nextT = pureTeacher;
    const studentWasEmptyOrFallback =
      sActions.length === 0 || sActions.every((entry) => isGenericStudentFallbackEntry(entry));
    if (studentWasEmptyOrFallback) {
      if (misplacedStudent.length < pureTeacher.length) {
        const atomicBlocks = splitMultiLineActionIntoBlocks(misplacedStudent);
        if (atomicBlocks.length >= pureTeacher.length) {
          const weights = pureTeacher.map((entry) => entry.split(/\r?\n/).filter(Boolean).length);
          nextS = distributeBlocksToMatchCount(atomicBlocks, pureTeacher.length, weights);
        } else {
          nextS = atomicBlocks;
        }
      } else {
        nextS = misplacedStudent;
      }
    } else {
      nextS = [...sActions, ...misplacedStudent];
    }
  } else if (tActions.length === 0 && sActions.length > 0) {
    const misplacedTeacher = sActions.filter((entry) => isTeacherActionLine(entry));
    const remainingStudent = sActions.filter((entry) => !isTeacherActionLine(entry));
    if (misplacedTeacher.length > 0 && remainingStudent.length > 0) {
      nextT = misplacedTeacher;
      nextS = remainingStudent;
    }
  }

  return { tActions: nextT, sActions: nextS };
}

export function balanceAndNormalizePhaseActivity<T extends LessonActivity>(
  activity: T,
  phase: StagedPhaseName,
  subjectKind: string,
): T {
  const normalizedActivity: T = subjectKind === "math"
    ? normalizeMathContentDeep(activity)
    : { ...activity };

  let tActions = (Array.isArray(normalizedActivity.teacherActions) ? normalizedActivity.teacherActions : [])
    .map((s) => String(s || "").trim())
    .filter(Boolean);
  let sActions = (Array.isArray(normalizedActivity.studentActions) ? normalizedActivity.studentActions : [])
    .map((s) => String(s || "").trim())
    .filter(Boolean);

  ({ tActions, sActions } = rescueMisplacedTeacherStudentActions(tActions, sActions));

  if (tActions.length === 0) {
    tActions = [`- GV dẫn dắt, nêu yêu cầu và hướng dẫn HS thực hiện hoạt động ${normalizedActivity.title || normalizedActivity.phase}.`];
  }
  if (sActions.length === 0) {
    sActions = [buildMatchedStudentFallback(tActions[0]!)];
  }

  if (tActions.length > sActions.length) {
    const alignedSActions: string[] = [];
    let sCursor = 0;
    for (let i = 0; i < tActions.length; i++) {
      const t = tActions[i]!;
      const tTrimmed = t.trim();
      const isTeacherQuestion = /^\+/.test(tTrimmed) || /\?|bao nhiêu|mấy|như thế nào|tại sao|vì sao|nêu|hãy/i.test(tTrimmed);
      if (isTeacherQuestion && sCursor < sActions.length) {
        alignedSActions.push(sActions[sCursor++]!);
      } else if (sCursor < sActions.length && tActions.length - i <= sActions.length - sCursor) {
        alignedSActions.push(sActions[sCursor++]!);
      } else {
        alignedSActions.push(buildMatchedStudentFallback(tTrimmed));
      }
    }
    while (sCursor < sActions.length && alignedSActions.length > 0) {
      alignedSActions[alignedSActions.length - 1] += ` ${sActions[sCursor++]}`;
    }
    sActions = alignedSActions;
  } else if (sActions.length > tActions.length) {
    while (sActions.length > tActions.length && sActions.length >= 2) {
      const last = sActions.pop()!;
      sActions[sActions.length - 1] = `${sActions[sActions.length - 1]} ${last}`;
    }
  }

  // Upgrade any weakly-paired student lines
  sActions = sActions.map((s, idx) => {
    const t = tActions[idx] || "";
    if (isWeakStudentResponseForTeacher(t, s)) {
      return buildMatchedStudentFallback(t);
    }
    return s;
  });

  // Cap action pairs to duration budget so neither `hasTooManyActionPairs` nor `LQ-TIME-07` (`actionStepCount >= 4 && duration < actionStepCount * 2`) triggers
  const phaseIndex = Math.max(0, STAGED_PHASES.indexOf(phase));
  const durationMins = Math.max(1, Number(normalizedActivity.durationMinutes) || (phase === "explore" ? 13 : phase === "practice" ? 12 : 5));
  const isGrade1HandwritingRich = subjectKind === "vietnamese"
    && /đường kẻ|đk\s*\d|ô li/i.test(tActions.join(" "))
    && durationMins >= 12;
  const timeSafeMaxPairs = isGrade1HandwritingRich
    ? maxActionPairsForDuration(normalizedActivity, phaseIndex)
    : Math.min(maxActionPairsForDuration(normalizedActivity, phaseIndex), Math.max(3, Math.floor(durationMins / 2)));
  while (tActions.length > timeSafeMaxPairs && tActions.length >= 2) {
    let mergeIdx = tActions.length - 2;
    let minCombinedLen = Infinity;
    for (let i = 0; i < tActions.length - 1; i++) {
      const combinedLen = (tActions[i]?.length || 0) + (tActions[i + 1]?.length || 0);
      if (combinedLen < minCombinedLen) {
        minCombinedLen = combinedLen;
        mergeIdx = i;
      }
    }
    tActions.splice(mergeIdx, 2, `${tActions[mergeIdx]}\n${tActions[mergeIdx + 1]}`);
    sActions.splice(mergeIdx, 2, `${sActions[mergeIdx]}\n${sActions[mergeIdx + 1]}`);
  }

  normalizedActivity.teacherActions = tActions;
  normalizedActivity.studentActions = sActions;
  normalizedActivity.timeBreakdown = ensureConsistentTimeBreakdown(normalizedActivity);

  if (!normalizedActivity.objective || !normalizedActivity.objective.trim()) {
    normalizedActivity.objective = `Thực hiện được yêu cầu trọng tâm của hoạt động ${normalizedActivity.title || normalizedActivity.phase}.`;
  }
  if (!Array.isArray(normalizedActivity.learningProducts) || normalizedActivity.learningProducts.filter((p) => String(p || "").trim()).length === 0) {
    normalizedActivity.learningProducts = [
      subjectKind === "math"
        ? "Bài giải, phép tính, sơ đồ tóm tắt và câu trả lời đúng của học sinh"
        : "Câu trả lời, phiếu học tập và sản phẩm thực hành của học sinh",
    ];
  }
  if (!Array.isArray(normalizedActivity.successCriteria) || normalizedActivity.successCriteria.filter((c) => String(c || "").trim()).length === 0) {
    normalizedActivity.successCriteria = [
      subjectKind === "math"
        ? "Xác định đúng dữ kiện, chọn đúng phép tính, tính đúng kết quả và kiểm tra lại đơn vị, đáp số"
        : "Trình bày rõ ràng, hoàn thành đúng yêu cầu nhiệm vụ học tập",
    ];
  }

  if (durationMins < 5 && Array.isArray(normalizedActivity.learningProducts) && normalizedActivity.learningProducts.length > 2) {
    normalizedActivity.learningProducts = normalizedActivity.learningProducts.slice(0, 2);
  }

  if (subjectKind === "vietnamese") {
    const cleanProds = (normalizedActivity.learningProducts || []).map((p) => String(p || "").trim()).filter(Boolean);
    if (cleanProds.length > 1) {
      const mainProd = cleanProds[0]!;
      const digitalProd = cleanProds.slice(1).find((p) => /công cụ số|học liệu số|sản phẩm số|ghi âm|tra cứu số|slide tương tác|ứng dụng/i.test(p));
      normalizedActivity.learningProducts = digitalProd ? [mainProd, digitalProd] : [mainProd];
    }
    const cleanCriteria = (normalizedActivity.successCriteria || [])
      .flatMap((c) => String(c || "").split(/[;\n•]+/))
      .map((c) => c.trim())
      .filter(Boolean);
    if (cleanCriteria.length > 2) {
      normalizedActivity.successCriteria = cleanCriteria.slice(0, 2);
    }
    // Vietnamese pedagogy rules (TV-DIFF-01 / TV-QUALITY-34) allow differentiation ONLY on 1-2 core phases (Khám phá / Luyện tập), never on Khởi động / Vận dụng
    if (phase === "warmup" || phase === "apply") {
      normalizedActivity.supportForStudentsNeedingHelp = [];
      normalizedActivity.extensionForEarlyFinishers = [];
    }
  }

  if (phase === "explore" || phase === "practice") {
    if (!Array.isArray(normalizedActivity.supportForStudentsNeedingHelp) || normalizedActivity.supportForStudentsNeedingHelp.length === 0) {
      normalizedActivity.supportForStudentsNeedingHelp = [
        subjectKind === "math"
          ? "Hỗ trợ HS cần hỗ trợ bằng câu hỏi gợi mở từng bước và sơ đồ/thẻ số trực quan để xác định đúng dữ kiện, phép tính."
          : subjectKind === "natural-social"
            ? "Gợi mở HS cần hỗ trợ quan sát lần lượt từng chi tiết trên tranh, dùng thẻ gợi ý hoặc câu hỏi ngắn để nêu nhận xét."
            : "Hỗ trợ HS cần hỗ trợ bằng câu hỏi gợi mở ngắn, đọc/làm mẫu từng phần và ghép cặp hỗ trợ cùng bạn.",
      ];
    }
    if (!Array.isArray(normalizedActivity.extensionForEarlyFinishers) || normalizedActivity.extensionForEarlyFinishers.length === 0) {
      normalizedActivity.extensionForEarlyFinishers = [
        subjectKind === "math"
          ? "Mở rộng cho HS hoàn thành sớm: nêu thêm cách tính thuận tiện khác hoặc tự đặt một phép tính/bài toán tương tự để đố bạn."
          : subjectKind === "natural-social"
            ? "Mở rộng cho HS hoàn thành sớm: nêu thêm một tình huống thực tế tương tự ở gia đình/trường học và đề xuất cách ứng xử an toàn."
            : "Mở rộng cho HS hoàn thành sớm: chia sẻ thêm một ví dụ hoặc câu văn gắn với trải nghiệm thực tế của bản thân.",
      ];
    }
  }

  if (subjectKind === "math") {
    if (phase === "explore" || phase === "practice") {
      if (!Array.isArray(normalizedActivity.commonErrors) || normalizedActivity.commonErrors.filter((e) => String(e || "").trim()).length === 0) {
        normalizedActivity.commonErrors = [
          "HS dễ nhầm lẫn thứ tự thực hiện phép tính, đặt tính lệch hàng hoặc quên ghi đơn vị trong lời giải.",
        ];
      }
      if (!Array.isArray(normalizedActivity.teacherFeedback) || normalizedActivity.teacherFeedback.filter((f) => String(f || "").trim()).length === 0) {
        normalizedActivity.teacherFeedback = [
          "GV gợi mở HS đối chiếu lại dữ kiện đề bài, kiểm tra ngược kết quả phép tính và rà soát đơn vị đo.",
        ];
      }
    }
    if ((phase === "explore" || phase === "practice" || phase === "apply") && (!normalizedActivity.expectedAnswer || !normalizedActivity.expectedAnswer.trim())) {
      const studentAnswerSummary = sActions
        .filter((line) => /\d|trả lời|bằng|kết quả|đáp số/i.test(line))
        .slice(0, 2)
        .join("; ");
      normalizedActivity.expectedAnswer = studentAnswerSummary || normalizedActivity.learningProducts[0] || "HS nêu đúng phép tính, cách làm và kết quả theo yêu cầu.";
    }
    if (phase === "apply") {
      const fullAppText = JSON.stringify(normalizedActivity);
      if (!/đời sống|gia đình|lớp|trường|mua|bán|quãng đường|thời gian|cây|vườn|sân|địa phương|thực tế|hằng ngày|ở nhà|ngày hội|thể thao|phòng học|đồ dùng|bạn/i.test(fullAppText)) {
        normalizedActivity.objective = `${normalizedActivity.objective.replace(/\.$/, "")} gắn với tình huống thực tế trong đời sống, gia đình và lớp học.`;
      }
    }
  }

  return subjectKind === "math" ? normalizeMathContentDeep(normalizedActivity) : normalizedActivity;
}

export async function generateStagedPhase(
  options: GenerateStagedPhaseOptions,
): Promise<StagedPhaseArtifact> {
  const { input, sourceFacts, outcomes, lessonMap, materials, periodBlueprint, phase, previousPhase, strategy } = options;
  const identity = sourceFacts.identity;
  const periodNumber = periodBlueprint.periodNumber;
  const activityId = stagedActivityId(periodNumber, phase);
  const phaseLabel = STAGED_PHASE_LABELS[phase];
  const phaseBp = periodBlueprint.periodBlueprint.phases.find((p) => p.phase === phase) || {
    phase,
    activityId,
    title: `${phaseLabel}: ${periodBlueprint.periodBlueprint.focus}`,
    durationMinutes: phase === "explore" ? 15 : phase === "practice" ? 10 : 5,
    objectiveIds: periodBlueprint.periodBlueprint.objectiveIds,
    sourceIds: [],
    sourceUnitIds: [],
    sourceClusterIds: [],
    learningProducts: ["Sản phẩm học tập của học sinh"],
    handoffToNext: "",
    pedagogyFocus: "",
  };

  const phaseInput: StagedPhaseInput = {
    previousActivityId: previousPhase ? previousPhase.activity.id : null,
    previousHandoffHash: previousPhase ? previousPhase.anchor.hash : null,
    knowledge: previousPhase ? previousPhase.handoff.knowledge : [],
    products: previousPhase ? previousPhase.handoff.products : [],
    pending: previousPhase ? previousPhase.handoff.pending : [],
    bridge: previousPhase ? previousPhase.handoff.bridge : "Mở đầu tiết học.",
  };

  let subjectGuidance = "";
  if (sourceFacts.subjectKind === "math") {
    const mathStrictDialogueRules = `QUY TẮC BẮT BUỘC: KỊCH BẢN ĐỐI THOẠI 1:1 CHI TIẾT MÔN TOÁN LỚP 1-5 (CHUẨN KNTT & CTGDPT 2018):
- TUYỆT ĐỐI KHÔNG VIẾT CHUNG CHUNG (CẤM: "GV hướng dẫn HS tính", "HS lắng nghe và làm bài", "HS làm bài tập 1"). Giáo án phải cầm lên dạy được ngay.
- SỐ LƯỢNG BƯỚC CỦA GV VÀ HS BẮT BUỘC BẰNG NHAU (1:1). Cứ mỗi bước GV hỏi/nêu lệnh thì có đúng 1 bước HS trả lời/thực hiện tương ứng.
1. Cột Hoạt động của giáo viên (teacherActions):
   - Dùng gạch đầu dòng '-' cho hành động dẫn dắt, chiếu tranh, ghi bảng, phát phiếu.
   - Dùng dấu cộng '+' cho câu hỏi gợi mở tư duy toán học cụ thể (Ví dụ: + Bài toán cho biết gì? Bài toán hỏi gì? + Để tìm số xúc tu của 2 con bạch tuộc, ta làm phép tính gì? Vì sao?).
   - Lời nhận xét, chốt kiến thức đặt trong ngoặc kép:
     Ví dụ: "GV nhận xét, kết luận: Mỗi con bạch tuộc có 8 xúc tu, 2 con có \\(8 \\times 2 = 16\\) (xúc tu)."
2. Cột Hoạt động của học sinh (studentActions):
   - Trả lời ĐẦY ĐỦ câu, nêu rõ số liệu, phép tính, kết quả và đơn vị:
     Ví dụ: "HS trả lời: 2 con bạch tuộc có tất cả \\(8 \\times 2 = 16\\) xúc tu."
   - CẤM câu vô hồn như "HS lắng nghe", "HS thực hiện nhiệm vụ theo hướng dẫn".
3. QUY TẮC NỘI DUNG VÀ CÔNG THỨC TOÁN HỌC:
   - MỌI phép tính số học, công thức toán PHẢI bọc trong \\( ... \\), ví dụ: \\(8 \\times 2 = 16\\), \\(16 : 8 = 2\\), \\(8 + 8 = 16\\).
   - Nếu bài 2 tiết (như Bài 11: Bảng nhân 8, bảng chia 8):
     + TIẾT 1 CHỈ dạy BẢNG NHÂN, TUYỆT ĐỐI KHÔNG đưa bảng chia vào Tiết 1.
     + TIẾT 2 MỚI dạy BẢNG CHIA dựa trên mối quan hệ với bảng nhân.
   - CẤM lặp lại cùng một ngữ liệu bài toán (như bài 4 hộp bút chì màu hoặc bạch tuộc) qua các hoạt động hay qua các tiết. Mỗi hoạt động PHẢI có tình huống/bài toán khác nhau từ SGK KNTT (như bài rô-bốt xếp bánh chia đĩa, đếm chân cua, chia đội chơi, đếm cánh hoa...).`;

    subjectGuidance = `${mathLatexPolicy}\n${mathGradeBandGuidance(input)}\n${mathStrictDialogueRules}`;
  } else if (sourceFacts.subjectKind === "vietnamese") {
    const vtClassification = (sourceFacts.classification as VietnameseLessonClassification)
      || classifyVietnameseLesson(input, sourceFacts.facts.coreContent?.join(" ") || "");
    const vtWorkflow = getVietnameseGradeWorkflow(input, vtClassification);
    const effectiveLessonType = periodBlueprint.periodBlueprint.lessonType || vtClassification.primaryType || "mixed";
    const phaseFocusContext = `${periodBlueprint.periodBlueprint.focus || ""} ${phaseBp.title || ""} ${phaseBp.pedagogyFocus || ""}`;
    const deepScript = buildDeepScriptBlock(input, effectiveLessonType, phaseFocusContext, periodNumber);

    const dummyBlueprint = {
      sourceInventory: sourceFacts.sourceInventory as any,
      classification: vtClassification,
    } as any;
    const dummyPeriod = {
      periodNumber,
      lessonType: effectiveLessonType,
      focus: phaseFocusContext,
    } as any;
    const handwritingGuidance = getHandwritingGuidanceBlock(input, dummyBlueprint, dummyPeriod);
    const digitalBlock = getDigitalCompetencyPromptBlock(input, effectiveLessonType);

    const mandatoryDialogueRules = `QUY TẮC BẮT BUỘC: KỊCH BẢN ĐỐI THOẠI 1:1 CHI TIẾT (CHUẨN MẪU BÀI 32 AN ĂN ÂN & QUY TRÌNH KNTT):
- TUYỆT ĐỐI KHÔNG VIẾT TÓM TẮT HÀNH CHÍNH (CẤM: "GV viết mẫu lên bảng, nhắc HS quan sát", "GV hướng dẫn HS đọc", "HS lắng nghe và thực hiện", "HS làm bài theo yêu cầu"). Viết như vậy giáo viên KHÔNG THỂ CẦM DẠY NGAY ĐƯỢC.
- Mọi hoạt động dạy học PHẢI được chi tiết hóa thành kịch bản đối thoại chi tiết, sinh viên năm 2 cầm giáo án dạy được ngay:
  1. Cột Hoạt động của giáo viên (teacherActions):
     - Dùng gạch đầu dòng '-' cho hành động của giáo viên (chiếu hình ảnh, viết bảng mẫu, chia nhóm, quan sát sửa sai).
     - Dùng dấu cộng '+' cho TỪNG CÂU HỎI CỤ THỂ, LỜI NÓI NGUYÊN VĂN CỦA GV (Ví dụ:
       + Để viết vần an, chúng ta sẽ viết chữ nào trước?
       + Chữ a gồm mấy nét? Là những nét nào?
       + Chữ a cao mấy ô li? Rộng mấy ô li?).
     - Lời nhận xét, chốt kiến thức của GV PHẢI ĐẶT TRONG NGOẶC KÉP:
       - GV nhận xét, kết luận: “Chữ a cao 2 ô li, rộng 2,5 ô li. Chữ a gồm 2 nét: nét 1 là nét cong kín và nét 2 là nét móc ngược phải.”
  2. Cột Hoạt động của học sinh (studentActions):
     - Dùng gạch đầu dòng '-' cho hành động của học sinh (quan sát, đọc nối tiếp, viết bảng con, trao đổi nhóm).
     - Dùng dấu cộng '+' cho TỪNG CÂU TRẢ LỜI CỤ THỂ tương ứng 1:1 với câu hỏi của giáo viên (Ví dụ:
       + Viết chữ a trước, viết chữ n sau.
       + Chữ a gồm 2 nét (nét cong kín, nét móc ngược phải).
       + Chữ a rộng 2,5 ô li, cao 2 ô li).
     - HS lắng nghe nhận xét, ghi nhớ và thực hành.
  3. Với phần Tập viết / Hướng dẫn viết (bảng con hoặc vở):
     - BẮT BUỘC tổ chức theo đúng mô hình 7 Đơn vị Tương tác Kết hợp (Hybrid Interaction Units):
       + Đơn vị 1: GV hỏi chi tiết cấu tạo, số nét, độ cao, độ rộng từng chữ cái; HS trả lời tương ứng 1:1.
       + Đơn vị 2: GV nhận xét, chốt kiến thức nguyên văn trong ngoặc kép "GV nhận xét, kết luận: “...”"; HS lắng nghe, ghi nhớ.
       + Đơn vị 3: GV thị phạm viết vần mẫu, mô tả chi tiết từng nét (đặt bút ở ĐK mấy, uốn lượn, lia bút, nối nét, dừng bút ở ĐK mấy); HS chú ý quan sát và mô phỏng nét viết trên không.
       + Đơn vị 4: Luyện viết bảng con vần; GV quan sát uốn nắn, sửa lỗi theo 4 tiêu chí (độ cao, độ rộng, nối nét, trình bày sạch đẹp); HS viết, giơ bảng.
       + Đơn vị 5: Chiếu tranh nhận biết từ ứng dụng -> Phân loại độ cao các con chữ trong từ (nhóm 5 ô li, 4 ô li, 3 ô li, 2,5 ô li, 2 ô li); HS trả lời; GV chốt.
       + Đơn vị 6: GV thị phạm viết từ ứng dụng cực kỳ chi tiết theo lời GV: từng nét con chữ tiếng 1 (đặt bút ĐK, chạm ĐK 6/3/2/1, uốn nét khuyết/thắt, dừng bút, dấu thanh) -> quy định khoảng cách bằng 1 thân con chữ o (khoảng 1,5 ô li) -> từng nét con chữ tiếng 2 -> lời dặn dò chốt chuẩn toàn từ; HS quan sát, luyện viết trên không.
       + Đơn vị 7: Viết bảng con từ -> Viết vở tập viết; GV nhắc tư thế ngồi viết, cách cầm bút; HS viết vở và đổi vở nhận xét chéo theo 4 tiêu chí.
  4. Với phần Đọc / Khám phá ngữ liệu / Nói và nghe:
     - Trích xuất nguyên văn câu nhận biết, từ ngữ, câu văn/đoạn đọc từ SGK; đánh dấu gạch chéo '/' chỗ ngắt nghỉ; ghi rõ tiếng dễ đọc sai.
     - Tổ chức đọc đa dạng: đọc mẫu, cá nhân, cặp đôi, nhóm, đồng thanh cả lớp.
     - Dự kiến ít nhất 1 lỗi sai thường gặp của HS và cách GV hướng dẫn sửa cụ thể.`;

    const workflowBlock = vtWorkflow ? `QUY TRÌNH BẮT BUỘC KHỐI LỚP (${vtWorkflow.label}):
- Trọng tâm sư phạm:
${vtWorkflow.pedagogicalFocus.map((f) => `  * ${f}`).join("\n")}
- Tiến trình chuẩn:
${vtWorkflow.stepsSummary.map((s) => `  * ${s}`).join("\n")}` : "";

    subjectGuidance = [
      vietnameseStrictGuidance,
      workflowBlock,
      mandatoryDialogueRules,
      deepScript,
      handwritingGuidance,
      digitalBlock,
    ].filter(Boolean).join("\n\n");
  } else if (sourceFacts.subjectKind === "natural-social") {
    subjectGuidance = naturalSocialStrictGuidance;
  } else {
    subjectGuidance = pedagogyProfileGuidance(input);
  }

  const allocatedObjectives = outcomes.outcomes.objectiveMetadata.filter((o) =>
    (phaseBp.objectiveIds || []).includes(o.id),
  );
  const hasDigitalObjectiveAllocated = allocatedObjectives.some((o) => o.category === "digitalCompetencies");
  const hasStudentDevices = Array.isArray(input.facilities)
    && input.facilities.some((f) => /máy tính bảng|tablet|máy tính học sinh|phòng tin|thiết bị học sinh|điện thoại/i.test(f));
  if (input.enableDigitalCompetency && (hasDigitalObjectiveAllocated || phase === "apply")) {
    const digitalStmt = outcomes.outcomes.digitalCompetencies?.[0] || "";
    const facilityRealismRule = hasStudentDevices
      ? "Thiết kế thao tác số vừa sức trên thiết bị học sinh trong phạm vi thời lượng pha."
      : `Lớp chỉ có ${Array.isArray(input.facilities) ? input.facilities.join(", ") : "máy tính GV và máy chiếu/TV"}, KHÔNG có thiết bị cá nhân cho mọi HS: tổ chức thật thực tế và khả thi (1–2 cặp/đại diện HS lên thao tác nhanh 1–2 phút trên máy tính GV/slide tương tác trình chiếu để cả lớp cùng quan sát, đối chiếu trên bảng con/thẻ tín hiệu; TUYỆT ĐỐI KHÔNG bắt cả lớp 15 cặp lần lượt lên 1 máy tính hay chụp ảnh màn hình lưu tệp trong vài phút).`;
    subjectGuidance = `${subjectGuidance}\n${digitalCompetencyInstruction(input)}\nBẮT BUỘC TRONG PHA NÀY: Vì bài học bật Tích hợp Năng lực số (${digitalStmt || "TT 02/2025/TT-BGDĐT"}), pha này PHẢI có ít nhất 1 cặp bước tương tác rõ ràng trong teacherActions/studentActions: GV giao nhiệm vụ sử dụng công cụ/học liệu số và HS trực tiếp thao tác (chạm/chọn/ghi âm/tra cứu/kiểm tra kết quả trên công cụ số), kèm sản phẩm số cụ thể trong learningProducts.\n- KHẢ THI LỚP HỌC: ${facilityRealismRule}`;
  }

  // Strict 3-bucket source scoping: THIS phase mandatory (100%), SAME period other phases (reference only), OTHER periods (strictly forbidden)
  const allEvidence = sourceFacts.facts.sourceEvidence || [];
  const periodMap = lessonMap?.lessonMap?.periods?.find((p) => p.periodNumber === periodNumber);
  const periodSourceIds = new Set<string>([
    ...(periodMap?.sourceIds || []),
    ...(periodBlueprint.periodBlueprint.phases || []).flatMap((ph) => [...(ph.sourceIds || []), ...(ph.sourceUnitIds || [])]),
  ]);
  const phaseAssignedSourceIds = new Set<string>([
    ...(phaseBp.sourceIds || []),
    ...(phaseBp.sourceUnitIds || []),
  ]);
  const phaseMandatorySources = allEvidence
    .filter((s) => phaseAssignedSourceIds.has(s.id))
    .map((s) => ({ id: s.id, kind: s.kind, label: s.label, text: s.text, page: s.page }));
  const samePeriodOtherSources = allEvidence
    .filter((s) => periodSourceIds.has(s.id) && !phaseAssignedSourceIds.has(s.id))
    .map((s) => ({ id: s.id, label: s.label, page: s.page }));
  const otherPeriodForbiddenSources = allEvidence
    .filter((s) => !periodSourceIds.has(s.id))
    .map((s) => {
      const ownerPeriod = lessonMap?.lessonMap?.periods?.find((p) => (p.sourceIds || []).includes(s.id))?.periodNumber;
      return { id: s.id, label: s.label, periodNumber: ownerPeriod || null };
    });

  const durationMins = Math.max(1, Number(phaseBp.durationMinutes) || 5);
  const stepBudgetInstruction = durationMins <= 5
    ? "Đúng 2–3 cặp bước (teacherActions.length === studentActions.length, tối đa 3 cặp để vừa khít thời lượng 4–5 phút, mỗi cặp đủ lệnh/câu hỏi GV + trả lời cụ thể HS + chốt chuyển ý)."
    : durationMins <= 10
      ? "Từ 3–5 cặp bước (teacherActions.length === studentActions.length, khớp 1:1 từng bước)."
      : "Từ 4–6 cặp bước (teacherActions.length === studentActions.length, khớp 1:1 từng bước; riêng Tập viết lớp 1 giữ đủ các đơn vị tương tác theo quy định).";

  const phaseRoleGuard = phase === "warmup"
    ? `- RÀNG BUỘC VAI TRÒ KHỞI ĐỘNG: Chỉ tạo hứng thú, ôn kiến thức nền hoặc kết nối trải nghiệm gần gũi. TUYỆT ĐỐI KHÔNG chốt trước quy tắc/công thức/đáp án của pha Khám phá và KHÔNG giải trước bài toán/bài tập chính của SGK.`
    : phase === "apply"
      ? `- RÀNG BUỘC VAI TRÒ VẬN DỤNG: Chỉ vận dụng chính kiến thức vừa học ở Tiết ${periodNumber} (và các dữ kiện SGK phân bổ cho pha này nếu có). TUYỆT ĐỐI KHÔNG lấy nội dung chính của tiết sau để dạy trước và KHÔNG lặp lại nguyên bài đã làm ở Luyện tập.`
      : `- RÀNG BUỘC BAO PHỦ 100% SGK: BẮT BUỘC triển khai ĐẦY ĐỦ, CỤ THỂ từng ý nhỏ (a, b, c...), từng phép tính, từng cột ? trong bảng (ghi rõ cột Mẫu đã cho khác với các cột ? cần tìm), từng Hình đánh số (Hình 1..N), từng câu hỏi đọc hiểu/trắc nghiệm có trong DỮ KIỆN SGK BẮT BUỘC CỦA PHA NÀY. TUYỆT ĐỐI CẤM bỏ sót ý hoặc viết "các ý/hình còn lại làm tương tự".`;

  const mathVerificationGuard = sourceFacts.subjectKind === "math"
    ? `\n- KIỂM CHỨNG TOÁN HỌC BẮT BUỘC TRƯỚC KHI TRẢ JSON:\n  + Tự tính lại mọi phép tính cộng/trừ/nhân/chia và điền bảng; nếu có câu trắc nghiệm A, B, C, D, BẮT BUỘC chép ĐẦY ĐỦ câu hỏi cùng các phương án (ví dụ: A. 51; B. 11; C. 61) vào teacherActions, đối chiếu CHÍNH XÁC chữ cái với giá trị đứng cạnh chữ cái đó và viết câu trả lời gọn, dứt khoát đúng 1 đáp án (ví dụ: "chọn C. 61 vì \\\\(25 + 36 = 61\\\\)").\n  + Mọi công thức toán phải escape đúng trong JSON là "\\\\( ... \\\\)" (KHÔNG bọc số đơn lẻ kiểu "(14) quả táo" và KHÔNG để rớt dấu gạch chéo thành "(5,\\\\mathrm{viên})" hay "(? = \\\\(64 - 24 = 40))").`
    : "";
  const isVietnameseHandwriting = sourceFacts.subjectKind === "vietnamese"
    && (periodBlueprint.periodBlueprint.lessonType === "handwriting" || /tập viết|viết chữ hoa|ôn chữ hoa|chữ viết hoa/i.test(periodBlueprint.periodBlueprint.focus || ""));
  const vietnameseLoadGuard = sourceFacts.subjectKind === "vietnamese"
    ? `\n- QUY ĐỊNH SẢN PHẨM, PHÂN HÓA & TIÊU CHÍ TIẾNG VIỆT: learningProducts gồm 1 sản phẩm chính cụ thể${input.enableDigitalCompetency && (hasDigitalObjectiveAllocated || phase === "apply") ? " (có thể kèm 1 sản phẩm số nếu pha có thao tác số)" : ""}, successCriteria gồm 1–2 tiêu chí ngắn quan sát được. Mọi định nghĩa từ ngữ, câu thơ, tên riêng, câu ca dao phải chép ĐÚNG NGUYÊN VĂN theo DỮ KIỆN SGK đã khóa. Chỉ điền supportForStudentsNeedingHelp và extensionForEarlyFinishers ở pha Khám phá và Luyện tập; để [] ở pha Khởi động và Vận dụng.${phase === "apply" ? " Nếu gợi ý nhiệm vụ về nhà/hỏi người thân/mở rộng ngoài giờ, BẮT BUỘC gắn nhãn “(Thực hiện khi còn thời gian)” hoặc “(Hoạt động mở rộng của giáo viên)”." : ""}${isVietnameseHandwriting && (phase === "explore" || phase === "practice") ? " RIÊNG TIẾT TẬP VIẾT: BẮT BUỘC có bước GV viết mẫu trực tiếp trên bảng lớp (nêu rõ điểm đặt bút, hướng đưa bút, điểm dừng bút và cách nối nét) trước khi HS luyện viết bảng con/vở." : ""}`
    : "";

  const feedbackInstruction = options.feedback
    ? `\nPHẢN HỒI CẦN SỬA ĐỔI TỪ LẦN TRƯỚC:\n${options.feedback}\nBẮT BUỘC: Sửa triệt để các vấn đề trên; đảm bảo hoạt động triển khai đầy đủ các mục tiêu phân bổ. Tuyệt đối KHÔNG bỏ sót bất kỳ mục tiêu nào.`
    : "";

  const teacherGuideBlock = input.teacherGuideContext?.trim()
    ? `\n${buildTeacherGuidePromptSection({
        ...input,
        teacherGuideContext: input.teacherGuideContext.trim().slice(0, 4500),
      })}\n`
    : "";

  const prompt = `Soạn CHI TIẾT ĐƠN VỊ PHA: ${phaseLabel.toUpperCase()} (ID: "${activityId}").
Bài: "${identity.lessonTitle}" - Tiết ${periodNumber}/${identity.periods} (Trọng tâm tiết: ${periodBlueprint.periodBlueprint.focus}) - Thời lượng pha: ${durationMins} phút.
Môn: ${input.subject} - Lớp: ${input.grade}.

NGỮ CẢNH BÀN GIAO TỪ PHA TRƯỚC:
${JSON.stringify(phaseInput)}

DỮ LIỆU ĐÃ KHÓA BẮT BUỘC TUÂN THỦ:
- YCCĐ phân bổ bắt buộc triển khai: ${JSON.stringify(allocatedObjectives.map((o) => ({ id: o.id, statement: o.statement, category: o.category })))}
- Đồ dùng có sẵn (Mục II): ${JSON.stringify(materials.items.map((m) => ({ id: m.id, label: m.label })))}
- DỮ KIỆN SGK BẮT BUỘC PHẢI TRIỂN KHAI 100% TRONG PHA NÀY:
${JSON.stringify(phaseMandatorySources.length ? phaseMandatorySources : allEvidence.filter((s) => periodSourceIds.has(s.id)).map((s) => ({ id: s.id, kind: s.kind, label: s.label, text: s.text, page: s.page })))}
${samePeriodOtherSources.length ? `- Dữ kiện cùng Tiết ${periodNumber} đã/sẽ triển khai ở pha khác (chỉ nối mạch, KHÔNG làm trùng hoặc làm thay): ${JSON.stringify(samePeriodOtherSources)}` : ""}
${otherPeriodForbiddenSources.length ? `- DỮ KIỆN THUỘC TIẾT KHÁC — TUYỆT ĐỐI CẤM DẠY TRƯỚC HOẶC LẶP LẠI Ở PHA NÀY: ${JSON.stringify(otherPeriodForbiddenSources)}` : ""}${teacherGuideBlock}

QUY TẮC SƯ PHẠM:
${subjectGuidance}
${learningContextGuidance(input)}

YÊU CẦU ĐẦU RA:
1. Chỉ trả về duy nhất hoạt động này, đầy đủ các bước thực tế (teacherActions, studentActions) dùng dạy thật trên lớp.
2. ${phaseRoleGuard}${mathVerificationGuard}${vietnameseLoadGuard}
3. BẮT BUỘC: Kịch bản đối thoại chi tiết theo cặp GV-HS khớp 1:1:
   - Số bước: ${stepBudgetInstruction}
   - teacherActions[i] và studentActions[i] PHẢI tương ứng trực tiếp 1:1 (GV hỏi/giao việc gì ở bước i -> HS thực hiện/trả lời cụ thể đúng việc đó ở bước i).
   - Mỗi phần tử teacherActions bắt đầu bằng "- GV ..." (có thể kèm câu hỏi cụ thể hoặc lời chốt trong ngoặc kép “...”); mỗi phần tử studentActions bắt đầu bằng "- HS ..." nêu rõ câu trả lời, phép tính, kết quả cụ thể. BẮT BUỘC đóng ngoặc mảng "teacherActions" trước khi mở khóa "studentActions": [...]; TUYỆT ĐỐI KHÔNG bỏ dòng "- HS ..." vào trong "teacherActions".
   - Tuyệt đối CẤM viết tóm tắt hành chính ngắn 1-2 câu chung chung ("GV hướng dẫn HS làm bài", "HS lắng nghe và thực hiện").
4. BẮT BUỘC: Mỗi YCCĐ phân bổ PHẢI được hoạt động triển khai thực chất và gán đủ trong objectiveIds của pha này. Tuyệt đối KHÔNG bỏ sót bất kỳ mục tiêu nào.
5. BẮT BUỘC điền "timeBreakdown" phân bổ thời gian các thao tác (tổng ĐÚNG bằng ${durationMins} phút, gồm đúng các khâu có trong hoạt động như instructionMinutes, distributionMinutes, thinkingMinutes, workingMinutes, presentationMinutes, feedbackMinutes, consolidationMinutes, transitionMinutes).
${phase === "explore" || phase === "practice" ? `6. BẮT BUỘC điền "supportForStudentsNeedingHelp" (gợi ý cụ thể cho HS cần hỗ trợ) và "extensionForEarlyFinishers" (nhiệm vụ mở rộng cho HS hoàn thành sớm).` : `6. Điền đủ learningProducts, successCriteria, expectedAnswer, commonErrors, teacherFeedback.`}
7. Gán các materialIds ("mat-1",...), sourceIds ("src-1",...) THỰC TẾ được dùng trong pha này (chỉ chọn trong các sourceIds của Tiết ${periodNumber}).
8. Sinh khối handoff: knowledge (kiến thức đã chốt), products (sản phẩm hoàn thành), pending (nhiệm vụ chuyển tiếp), bridge (câu nối sang pha sau).${feedbackInstruction}

Trả về duy nhất JSON:
{
  "activity": {
    "id": "${activityId}",
    "phase": "${phaseLabel}",
    "title": "${phaseBp.title}",
    "objective": string,
    "durationMinutes": ${durationMins},
    "timeBreakdown": { "workingMinutes": number, "presentationMinutes": number, "feedbackMinutes": number, "consolidationMinutes": number },
    "teacherActions": string[],
    "studentActions": string[],
    "learningProducts": [string],
    "successCriteria": string[],
    "expectedAnswer": string,
    "commonErrors": string[],
    "teacherFeedback": string[],
    "supportForStudentsNeedingHelp": string[],
    "extensionForEarlyFinishers": string[],
    "objectiveIds": string[],
    "organization": "whole_class"|"group"|"pair"|"individual"
  },
  "materialIds": string[],
  "sourceIds": string[],
  "handoff": {
    "activityId": "${activityId}",
    "knowledge": string[],
    "products": string[],
    "pending": string[],
    "bridge": string,
    "objectiveIds": string[],
    "sourceIds": string[],
    "materialIds": string[]
  }
}`;

  const res = await fetchAiJsonContent(strategy.detail, [
    { role: "system", content: "Bạn chỉ trả về JSON hoạt động dạy học của một pha duy nhất." },
    { role: "user", content: prompt },
  ]);

  const parsed = extractAiJsonValue<{
    activity: LessonActivity;
    materialIds: string[];
    sourceIds: string[];
    handoff: StagedPhaseHandoff;
  }>(res.content);

  const validMatIdSet = new Set(materials.items.map((m) => m.id));
  const validSrcIdSet = new Set(sourceFacts.facts.sourceEvidence.map((s) => s.id));
  const safeMaterialIds = (Array.isArray(parsed.materialIds) ? parsed.materialIds : [])
    .filter((id) => typeof id === "string" && validMatIdSet.has(id));
  const phaseSourceIds = (Array.isArray(parsed.sourceIds) ? parsed.sourceIds : [])
    .filter((id) => typeof id === "string" && validSrcIdSet.has(id));
  const safeActivity = {
    ...parsed.activity,
    id: activityId,
    phase: phaseLabel,
    durationMinutes: (parsed.activity?.durationMinutes && parsed.activity.durationMinutes > 0)
      ? parsed.activity.durationMinutes
      : phaseBp.durationMinutes,
    objectiveIds: parsed.activity?.objectiveIds ?? [],
    learningProducts: parsed.activity?.learningProducts || phaseBp.learningProducts || [],
    successCriteria: (parsed.activity as any)?.successCriteria || [],
    expectedAnswer: (parsed.activity as any)?.expectedAnswer || "",
    commonErrors: Array.isArray((parsed.activity as any)?.commonErrors) ? (parsed.activity as any).commonErrors : [],
    teacherFeedback: Array.isArray((parsed.activity as any)?.teacherFeedback) ? (parsed.activity as any).teacherFeedback : [],
    sourceUnitIds: Array.isArray((parsed.activity as any)?.sourceUnitIds) && (parsed.activity as any).sourceUnitIds.length > 0
      ? (parsed.activity as any).sourceUnitIds.filter((id: string) => validSrcIdSet.has(id))
      : (phaseBp.sourceUnitIds?.length ? phaseBp.sourceUnitIds.filter((id) => validSrcIdSet.has(id)) : phaseSourceIds),
    sourceClusterIds: Array.isArray((parsed.activity as any)?.sourceClusterIds) && (parsed.activity as any).sourceClusterIds.length > 0
      ? (parsed.activity as any).sourceClusterIds
      : (phaseBp.sourceClusterIds || []),
  };

  // Grade 1 Vietnamese Handwriting Enhancement: Ensure extreme detail & 7 Hybrid Interaction Units
  if (
    parseInt(String(input.grade || "").replace(/\D/g, ""), 10) === 1 &&
    input.subject === "Tiếng Việt" &&
    /viết|tập viết|luyện viết|bảng con|vở/i.test(`${safeActivity.title || ""} ${safeActivity.phase || ""} ${phaseBp.title || ""}`)
  ) {
    const teacherText = (safeActivity.teacherActions || []).join(" ");
    const hasGridLines = /đường kẻ|đk\s*\d|ô li/i.test(teacherText);
    const hasLetterHeights = /cao \d ô li|độ cao/i.test(teacherText);
    const isTooBrief = (safeActivity.teacherActions || []).length < 5;

    if (!hasGridLines || !hasLetterHeights || isTooBrief) {
      const targetVowels = extractTargetVowels(input.lessonTitle);
      const evidenceTexts: string[] = sourceFacts.facts?.sourceEvidence?.map((e: any) => e.text || "") || [];
      const appliedWords = extractAppliedWords(evidenceTexts, input.lessonTitle);
      const canonicalUnits = generateGrade1WritingInteractionUnits(targetVowels, appliedWords);

      safeActivity.teacherActions = canonicalUnits.teacherActions;
      safeActivity.studentActions = canonicalUnits.studentActions;
      if (!safeActivity.learningProducts || safeActivity.learningProducts.length === 0) {
        safeActivity.learningProducts = ["Bảng con viết đúng vần và từ", "Vở Tập viết trình bày sạch đẹp đúng mẫu"];
      }
      if (!safeActivity.successCriteria || safeActivity.successCriteria.length === 0) {
        safeActivity.successCriteria = [
          "Viết đúng độ cao, độ rộng con chữ",
          "Nối nét đúng quy chuẩn",
          "Khoảng cách giữa hai tiếng bằng một thân con chữ o",
          "Trình bày sạch đẹp",
        ];
      }
    }
  }

  const balancedActivity = balanceAndNormalizePhaseActivity(safeActivity, phase, sourceFacts.subjectKind);
  const rawHandoff = {
    ...(parsed.handoff || {}),
    activityId,
    knowledge: Array.isArray(parsed.handoff?.knowledge) ? parsed.handoff.knowledge : [],
    products: Array.isArray(parsed.handoff?.products) && parsed.handoff.products.length > 0
      ? parsed.handoff.products
      : balancedActivity.learningProducts,
    pending: Array.isArray(parsed.handoff?.pending) ? parsed.handoff.pending : [],
    bridge: parsed.handoff?.bridge?.trim() || phaseBp.handoffToNext?.trim() || `Chuyển tiếp sau pha ${phaseLabel}.`,
    objectiveIds: balancedActivity.objectiveIds || [],
    sourceIds: phaseSourceIds,
    materialIds: safeMaterialIds,
  };
  const payload = {
    activity: balancedActivity,
    materialIds: safeMaterialIds,
    sourceIds: phaseSourceIds,
    handoff: sourceFacts.subjectKind === "math" ? normalizeMathContentDeep(rawHandoff) : rawHandoff,
  };

  const artifact: StagedPhaseArtifact = {
    version: 2,
    kind: "period-phase",
    subjectKind: sourceFacts.subjectKind,
    identity,
    anchor: { revision: 1, hash: "" },
    dependencies: {
      outcomes: outcomes.anchor,
      materials: materials.anchor,
      periodBlueprint: periodBlueprint.anchor,
      ...(previousPhase ? { previousPhase: previousPhase.anchor } : {}),
    },
    model: res.model,
    provider: res.provider,
    fallbackUsed: res.fallbackUsed,
    periodNumber,
    phase,
    activity: payload.activity,
    materialIds: payload.materialIds,
    sourceIds: payload.sourceIds,
    input: phaseInput,
    handoff: payload.handoff,
  };
  artifact.anchor = stagedArtifactAnchor(artifact);
  return artifact;
}

export async function repairStagedPhase(
  options: RepairStagedPhaseOptions,
): Promise<RepairStagedPhaseResult> {
  const { currentPhase, issues, input, sourceFacts, outcomes, materials, periodBlueprint, strategy } = options;
  if (!issues.length) {
    return { artifact: currentPhase, repaired: false, issues: [] };
  }

  const identity = sourceFacts.identity;
  const targetPhaseBp = periodBlueprint.periodBlueprint.phases.find((p) => p.phase === currentPhase.phase);
  const repairSourceIds = new Set<string>([
    ...(targetPhaseBp?.sourceIds || []),
    ...(targetPhaseBp?.sourceUnitIds || []),
    ...(currentPhase.sourceIds || []),
  ]);
  const repairSources = (sourceFacts.facts.sourceEvidence || [])
    .filter((s) => repairSourceIds.has(s.id))
    .map((s) => ({ id: s.id, label: s.label, text: s.text, page: s.page }));

  const teacherGuideRepairBlock = input.teacherGuideContext?.trim()
    ? `\nTham khảo định hướng/đáp án Sách giáo viên (SGV):\n${input.teacherGuideContext.trim().slice(0, 3500)}\n`
    : "";

  const prompt = `SỬA ĐƠN VỊ PHA: ${currentPhase.phase} (ID: "${currentPhase.activity.id}", Tiết ${currentPhase.periodNumber}/${identity.periods} bài "${identity.lessonTitle}").
Các vấn đề phát hiện từ bộ kiểm tra sư phạm:
${issues.map((i) => `- [${i.code}] ${i.message}`).join("\n")}

Dữ kiện SGK BẮT BUỘC của pha này (bám nguyên văn, đủ 100% ý/hình/câu hỏi):
${JSON.stringify(repairSources)}${teacherGuideRepairBlock}

Dữ liệu pha hiện tại:
${JSON.stringify({
  activity: currentPhase.activity,
  materialIds: currentPhase.materialIds,
  sourceIds: currentPhase.sourceIds,
  handoff: currentPhase.handoff,
})}

Dữ liệu Mục I hợp lệ: ${JSON.stringify(outcomes.outcomes.objectiveMetadata.map((o) => o.id))}
Dữ liệu Mục II hợp lệ: ${JSON.stringify(materials.items.map((m) => m.id))}

Yêu cầu:
- Bổ sung/sửa đúng các lỗi trên (ví dụ sửa đáp án phép tính/trắc nghiệm sai, bổ sung ý SGK bị thiếu, gán đúng objectiveId hợp lệ từ Mục I, materialId từ Mục II, giữ timeBreakdown tổng bằng durationMinutes).
- GIỮ LẠI các phần đã đạt chuẩn, không viết chung chung.
- GIỮ NGUYÊN HOẶC NÂNG CẤP cấu trúc kịch bản đối thoại chi tiết 1:1 (teacherActions.length === studentActions.length), tuyệt đối không tóm tắt ngắn gọn thành câu hành chính.
- Trả về JSON sửa hoàn chỉnh theo cấu trúc pha.`;

  try {
    const res = await fetchAiJsonContent(strategy.repair, [
      { role: "system", content: "Bạn chỉ trả về JSON sửa chữa cho hoạt động pha." },
      { role: "user", content: prompt },
    ]);

    const parsed = extractAiJsonValue<{
      activity: LessonActivity;
      materialIds: string[];
      sourceIds: string[];
      handoff: StagedPhaseHandoff;
    }>(res.content);

    const repairedActivity = {
      ...currentPhase.activity,
      ...(parsed.activity || {}),
      id: currentPhase.activity.id,
      phase: currentPhase.activity.phase,
      durationMinutes: (parsed.activity?.durationMinutes && parsed.activity.durationMinutes > 0)
        ? parsed.activity.durationMinutes
        : currentPhase.activity.durationMinutes,
      objectiveIds: Array.from(new Set([
        ...(currentPhase.activity.objectiveIds || []),
        ...(Array.isArray(parsed.activity?.objectiveIds) ? parsed.activity.objectiveIds : []),
      ])).filter((id) => outcomes.outcomes.objectiveMetadata.some((o) => o.id === id)),
      learningProducts: parsed.activity?.learningProducts || currentPhase.activity.learningProducts,
      successCriteria: (parsed.activity as any)?.successCriteria || currentPhase.activity.successCriteria,
      sourceUnitIds: (parsed.activity as any)?.sourceUnitIds || currentPhase.activity.sourceUnitIds,
      sourceClusterIds: (parsed.activity as any)?.sourceClusterIds || currentPhase.activity.sourceClusterIds,
    };
    if (!repairedActivity.objectiveIds.length) {
      repairedActivity.objectiveIds = currentPhase.activity.objectiveIds;
    }

    if (
      parseInt(String(input.grade || "").replace(/\D/g, ""), 10) === 1 &&
      input.subject === "Tiếng Việt" &&
      /viết|tập viết|luyện viết|bảng con|vở/i.test(`${repairedActivity.title || ""} ${repairedActivity.phase || ""}`)
    ) {
      const teacherText = (repairedActivity.teacherActions || []).join(" ");
      const hasGridLines = /đường kẻ|đk\s*\d|ô li/i.test(teacherText);
      const hasLetterHeights = /cao \d ô li|độ cao/i.test(teacherText);
      const isTooBrief = (repairedActivity.teacherActions || []).length < 5;

      if (!hasGridLines || !hasLetterHeights || isTooBrief) {
        const targetVowels = extractTargetVowels(input.lessonTitle);
        const evidenceTexts: string[] = sourceFacts.facts?.sourceEvidence?.map((e: any) => e.text || "") || [];
        const appliedWords = extractAppliedWords(evidenceTexts, input.lessonTitle);
        const canonicalUnits = generateGrade1WritingInteractionUnits(targetVowels, appliedWords);

        repairedActivity.teacherActions = canonicalUnits.teacherActions;
        repairedActivity.studentActions = canonicalUnits.studentActions;
        if (!repairedActivity.learningProducts || repairedActivity.learningProducts.length === 0) {
          repairedActivity.learningProducts = ["Bảng con viết đúng vần và từ", "Vở Tập viết trình bày sạch đẹp đúng mẫu"];
        }
        if (!repairedActivity.successCriteria || repairedActivity.successCriteria.length === 0) {
          repairedActivity.successCriteria = [
            "Viết đúng độ cao, độ rộng con chữ",
            "Nối nét đúng quy chuẩn",
            "Khoảng cách giữa hai tiếng bằng một thân con chữ o",
            "Trình bày sạch đẹp",
          ];
        }
      }
    }

    const validMatIdSet = new Set(materials.items.map((m) => m.id));
    const validSrcIdSet = new Set(sourceFacts.facts.sourceEvidence.map((s) => s.id));
    const safeMaterialIds = (Array.isArray(parsed.materialIds) ? parsed.materialIds : currentPhase.materialIds)
      .filter((id) => validMatIdSet.has(id));
    const safeSourceIds = (Array.isArray(parsed.sourceIds) ? parsed.sourceIds : currentPhase.sourceIds)
      .filter((id) => validSrcIdSet.has(id));

    const balancedRepairedActivity = balanceAndNormalizePhaseActivity(
      repairedActivity,
      currentPhase.phase,
      sourceFacts.subjectKind,
    );
    const rawRepairedHandoff = {
      ...(currentPhase.handoff || {}),
      ...(parsed.handoff || {}),
      bridge: parsed.handoff?.bridge?.trim() || currentPhase.handoff?.bridge || `Chuyển tiếp sau pha ${currentPhase.phase}.`,
    };
    const payload = {
      activity: balancedRepairedActivity,
      materialIds: safeMaterialIds.length ? safeMaterialIds : currentPhase.materialIds.filter((id) => validMatIdSet.has(id)),
      sourceIds: safeSourceIds.length ? safeSourceIds : currentPhase.sourceIds.filter((id) => validSrcIdSet.has(id)),
      handoff: sourceFacts.subjectKind === "math" ? normalizeMathContentDeep(rawRepairedHandoff) : rawRepairedHandoff,
    };

    const nextRevision = currentPhase.anchor.revision + 1;
    const artifact: StagedPhaseArtifact = {
      ...currentPhase,
      anchor: { revision: nextRevision, hash: "" },
      dependencies: {
        ...currentPhase.dependencies,
        ...(options.previousPhase ? { previousPhase: options.previousPhase.anchor } : {}),
      },
      input: options.previousPhase
        ? {
            ...currentPhase.input,
            previousActivityId: options.previousPhase.activity.id,
            previousHandoffHash: options.previousPhase.anchor.hash,
          }
        : currentPhase.input,
      model: res.model,
      provider: res.provider,
      fallbackUsed: res.fallbackUsed,
      activity: payload.activity,
      materialIds: payload.materialIds,
      sourceIds: payload.sourceIds,
      handoff: payload.handoff,
    };
    artifact.anchor = stagedArtifactAnchor(artifact, nextRevision);
    return { artifact, repaired: true, issues: [] };
  } catch (err) {
    return { artifact: currentPhase, repaired: false, issues };
  }
}
