import type { LessonActivity, LessonOutcomes } from "@/types/lesson";
import { canonicalizeLessonTitle } from "@/lib/lesson-title";
import { canonicalLessonPhase, lessonPhaseOrder } from "@/lib/lesson-phase-quality";

export const requiredActivityPhases = lessonPhaseOrder;

export function canonicalLessonTitle(title: string) {
  return canonicalizeLessonTitle(title);
}

export function lessonHeadingTitle(title: string) {
  return canonicalLessonTitle(title).toLocaleUpperCase("vi");
}

export function phaseKey(value: string) {
  return canonicalLessonPhase(value);
}

export function activityPhaseKey(activity: { phase?: string; title?: string }) {
  const explicitPhase = phaseKey(activity.phase || "");
  return explicitPhase || phaseKey(activity.title || "");
}

export function canonicalizeOrderedActivityPhases(activities: LessonActivity[]) {
  if (activities.length < requiredActivityPhases.length) return activities;
  return activities.map((activity, index) => index < requiredActivityPhases.length
    ? { ...activity, phase: requiredActivityPhases[index] }
    : activity);
}

export function activityMinutes(activity: LessonActivity, index: number) {
  if (activity.durationMinutes && Number.isFinite(activity.durationMinutes)) return activity.durationMinutes;
  const key = activityPhaseKey(activity);
  if (key === "Khởi động") return 5;
  if (key === "Khám phá") return 15;
  if (key === "Luyện tập") return 10;
  if (key === "Vận dụng") return 5;
  return index === 0 ? 5 : 7;
}

function cleanActionText(value: string) {
  const trimmed = (value || "").trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
  if (trimmed.includes("\n")) {
    return trimmed
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((line, idx) => {
        const cleanedLine = line.trim();
        if (idx === 0) return cleanedLine.replace(/^[-–—•*+\s]+/, "").trim();
        return cleanedLine;
      })
      .filter(Boolean)
      .join("\n");
  }
  return trimmed
    .replace(/^[-–—•*+\s]+/, "")
    .replace(/\s+/g, " ");
}

const internalActivityMetadataPattern = /^(học liệu\/đầu vào|học liệu|đầu vào|cách tổ chức|tiêu chí thành công|đáp án dự kiến|lỗi thường gặp|phản hồi của gv|hỗ trợ hs cần giúp đỡ|mở rộng cho hs hoàn thành sớm)\s*[:：-]/i;

function cleanRenderableActionText(value: string) {
  const cleaned = cleanActionText(value);
  if (cleaned.includes("\n")) {
    return cleaned
      .split("\n")
      .map((line) => line.replace(/^(?:\*+\s*)?cách tiến hành\s*[:：-]\s*/i, "").trim())
      .filter((line) => line && !internalActivityMetadataPattern.test(line))
      .join("\n")
      .trim();
  }
  const stripped = cleaned
    .replace(/^(?:\*+\s*)?cách tiến hành\s*[:：-]\s*/i, "")
    .trim();
  return internalActivityMetadataPattern.test(stripped) ? "" : stripped;
}

function renderableActionArray(value: unknown) {
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === "string") return cleanRenderableActionText(item);
        return safeStringArray(item).map(cleanRenderableActionText).filter(Boolean).join("\n");
      })
      .filter((item) => item && !internalActivityMetadataPattern.test(item));
  }
  return safeStringArray(value)
    .map(cleanRenderableActionText)
    .filter((item) => item && !internalActivityMetadataPattern.test(item));
}

export function cleanActorPrefix(value: string | undefined): string {
  let text = cleanActionText(value || "");
  let changed = true;
  while (changed) {
    const prev = text;
    text = text.replace(/^["'“”‘’]+/, "").trim();
    text = text.replace(/^[-–—•*+~#\s]+/, "").trim();
    text = text.replace(/^(gv|giáo viên|giao vien|hs|học sinh|hoc sinh)\b\s*[:：,.\-–—+*]*\s*/i, "").trim();
    text = text.replace(/^["'“”‘’]+/, "").trim();
    changed = text !== prev;
  }
  return text;
}

const teacherActionLeadVerbPattern = /^(?:giới thiệu|chiếu|treo|phát|giao|yêu cầu|hướng dẫn|hỏi|đặt|nêu|đọc|viết|vẽ|tổ chức|mời|gọi|cho|chia|quan sát|nhận xét|chốt|kết luận|tổng kết|khen|tuyên dương|động viên|sửa|gợi|nhắc|dặn|kiểm tra|thu|đối chiếu|chữa|chuyển|dẫn|khái quát|thị phạm|làm mẫu|bật|mở|gắn|dán|đưa|trình bày|khuyến khích|hỗ trợ|giải thích|phân tích|tóm tắt|lưu ý|bổ sung|kết hợp|chỉ|bấm|tạo|chuẩn bị|ghi|kể|hát|bắt nhịp|điều hành|theo dõi|đánh giá|khởi động|kết nối|lắng nghe|xem|tiếp tục|phối hợp|cùng|sử dụng|dùng|nói|thực hiện|nhấn mạnh|nhắc lại|yêu|góp ý|trao đổi|cung cấp|đọc mẫu|đọc lại|cùng hs|giúp)/i;

const teacherDirectSpeechLeadPattern = /^(?:các em|em hãy|em nào|em có|em thấy|em đã|con hãy|con thấy|cô |thầy |trong phép tính|trong hình|trong tranh|trong bảng|bài toán|theo em|vì sao|tại sao|nếu |bạn nào|đố các em|đố bạn|ai |hãy |chúng ta|chúng mình|mời cả lớp|muốn tìm|để tìm|khi |ở hình|ở tranh|những |mọi người)/i;

export function normalizeActionActor(value: string | undefined, actor: "GV" | "HS", fallback: string) {
  const action = cleanActorPrefix(value) || cleanActorPrefix(fallback);
  if (actor === "GV") {
    const firstLine = action.split("\n")[0]?.trim() || "";
    if (firstLine && !teacherActionLeadVerbPattern.test(firstLine)) {
      if (firstLine.endsWith("?") || /\?\s*$/.test(firstLine)) {
        return `GV hỏi: ${action}`.trim();
      }
      if (teacherDirectSpeechLeadPattern.test(firstLine)) {
        return `GV nói: ${action}`.trim();
      }
    }
  }
  return `${actor} ${action}`.trim();
}

function studentFallbackForTeacherAction(teacherAction: string, _stepNumber: number) {
  const teacher = teacherAction.toLowerCase();
  if (/chốt|kết luận|chuyển\s+(sang|vào|ý)|liên hệ.*(bài|mục|hoạt động)|giới thiệu.*(phần|hoạt động|nội dung)/i.test(teacher)) {
    return "HS lắng nghe, ghi nhớ trọng tâm và sẵn sàng chuyển sang hoạt động tiếp theo.";
  }
  if (/viết mẫu|thị phạm|hướng dẫn cách viết|hướng dẫn viết|quy trình viết/i.test(teacher)) {
    return "HS chú ý quan sát GV viết mẫu, lắng nghe và mô phỏng nét viết trên không.";
  }
  if (/nhận xét|khen|động viên|tuyên dương|góp ý|sửa lỗi|chỉnh sửa|bổ sung/i.test(teacher)) {
    return "HS lắng nghe nhận xét, tự điều chỉnh và bổ sung ý kiến khi cần.";
  }
  if (/giao.*(về nhà|hoàn thiện ở nhà|chuẩn bị)|dặn dò|nhắc hs.*(về nhà|chuẩn bị)/i.test(teacher)) {
    return "HS ghi nhớ nhiệm vụ về nhà và chuẩn bị thực hiện theo yêu cầu.";
  }
  if (/thu phiếu|thu bài|kiểm tra nhanh|đối chiếu|chữa bài/i.test(teacher)) {
    return "HS nộp sản phẩm, đối chiếu kết quả và lắng nghe góp ý của GV.";
  }
  if (/tính|phép tính|cộng|trừ|nhân|chia|bảng số|dãy số|điền số/i.test(teacher)) {
    return "HS thực hiện phép tính vào bảng con hoặc vở nháp, nêu kết quả và giải thích cách làm.";
  }
  if (/quan sát|chiếu|xem tranh|mô hình|sơ đồ|hình vẽ/i.test(teacher)) {
    return "HS quan sát hình ảnh trực quan, nhận diện dữ kiện bài toán và phát biểu câu trả lời.";
  }
  if (/đặt câu hỏi|câu hỏi|hỏi hs|gợi mở/i.test(teacher)) {
    return "HS suy nghĩ, trao đổi và nêu câu trả lời rõ ràng trước lớp.";
  }
  if (/yêu cầu|giao nhiệm vụ|hướng dẫn|tổ chức|phát phiếu|làm việc|thảo luận|trao đổi|tìm|xác định|viết|vẽ|lập|hoàn thành|trình bày|đóng vai/i.test(teacher)) {
    return "HS tích cực thực hiện nhiệm vụ, hoàn thành sản phẩm học tập và báo cáo kết quả.";
  }
  return "HS chú ý theo dõi hướng dẫn của GV, tích cực tham gia thảo luận và hoàn thành nhiệm vụ học tập.";
}

export function safeStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => safeStringArray(item)).map((item) => item.trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.includes("\n")) {
      return trimmed
        .split("\n")
        .map((line) => line.replace(/^[-*–—•\s\d.]+\s*/, "").trim())
        .filter(Boolean);
    }
    return [trimmed];
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return [String(value)];
  }
  if (value && typeof value === "object") {
    return Object.values(value).flatMap((item) => safeStringArray(item));
  }
  return [];
}

export function pairedActivityActions(activity: LessonActivity) {
  const teacherActions = renderableActionArray(activity.teacherActions);
  const studentActions = renderableActionArray(activity.studentActions);
  const size = Math.max(teacherActions.length, studentActions.length, 1);

  return Array.from({ length: size }, (_, index) => {
    const teacher = normalizeActionActor(
      teacherActions[index],
      "GV",
      `GV tiếp tục hướng dẫn, quan sát và hỗ trợ học sinh hoàn thành bước ${index + 1} của hoạt động.`,
    );
    const student = normalizeActionActor(
      studentActions[index],
      "HS",
      studentFallbackForTeacherAction(teacher, index + 1),
    );

    return { teacher, student };
  });
}

const pseudoMaterialInstructionPattern =
  /^(?:phương án thay thế|kế hoạch dự phòng|dự phòng khi|nhiệm vụ\s+(?:trao đổi|vận dụng|học tập|ở nhà|về nhà|rèn luyện|nhóm|cá nhân)|hướng dẫn\s+(?:về nhà|chuẩn bị)|lưu ý sư phạm|dặn dò|cách tổ chức|tiến trình|hoạt động của)/i;

const materialActionCutoffPattern =
  /[;,]\s*(?:(?:dùng\s+)?để\s+(?:gv|hs|tổ chức|thực hiện|tổng hợp|đánh dấu|chốt|kéo-thả|ghép|làm)|(?:gv|hs)\s+(?:dùng|chiếu|mời|quan sát|thực hiện|kéo-thả|trao đổi|trả lời|làm việc)|mở\s+slide|không\s+sử\s+dụng|nếu\s+wifi|khi\s+mất\s+mạng|khi\s+không\s+dùng\s+mạng).*$/i;

const materialActionColonPattern =
  /:\s*(?:(?:gv|hs)\s+(?:chiếu|quan sát|mời|nêu|tổ chức|hướng dẫn|thực hiện|làm việc|trao đổi)|quan sát\b|khoanh\b|nối\b|đánh dấu\b|câu hỏi\b|kéo-thả\b|để\s+gv|để\s+hs).*$/i;

const materialTrailingPurposePattern =
  /\s+(?:(?:dùng\s+)?để\s+(?:tổng hợp|chốt|tổ chức|thực hiện|đánh dấu|kéo-thả|phục vụ|minh họa|hỗ trợ|phân hóa|làm việc|trao đổi|hs|gv)|(?:cho|để)\s+(?:hs|gv|học sinh|giáo viên)\s+(?:làm việc|thực hiện|hoạt động|trao đổi|quan sát|học tập)).*$/i;

const noisyContextPattern =
  /\b(?:ở\s+khu\s+chung\s+cư\/nhà\s+phố|của\s+lớp\s+học\s+trường\s+thành\s+phố|tại\s+gia\s+đình\s+thành\s+thị|khi\s+không\s+dùng\s+mạng|khi\s+mất\s+mạng|nếu\s+wifi\s+không\s+ổn\s+định|mẫu\s+phân\s+hóa)\b/gi;

export function sanitizeMaterialItem(raw: string): string | null {
  if (!raw || typeof raw !== "string") return null;

  let cleaned = raw
    .replace(/^[-*–—•\s\d.]+\s*/, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned || pseudoMaterialInstructionPattern.test(cleaned)) {
    return null;
  }

  // Remove trailing clauses after semicolon/comma that describe pedagogical actions
  cleaned = cleaned.replace(materialActionCutoffPattern, "").trim();

  // If there is a colon followed by activity instructions, drop the instruction part
  if (materialActionColonPattern.test(cleaned)) {
    cleaned = cleaned.split(":")[0].trim();
  }

  // Remove trailing "để tổng hợp / để chốt / để HS làm việc..."
  cleaned = cleaned.replace(materialTrailingPurposePattern, "").trim();

  // Remove environment buzzwords
  cleaned = cleaned.replace(noisyContextPattern, "").trim();

  // Simplify verbose lists of examples after "gồm:"
  if (/\s+gồm\s*:/i.test(cleaned)) {
    cleaned = cleaned.split(/\s+gồm\s*:/i)[0].trim();
  }

  // Simplify overly descriptive computer/TV strings
  if (/^máy tính(?:\s+giáo viên)?\s+kết nối\s+tv/i.test(cleaned)) {
    cleaned = "Máy tính, ti vi / màn chiếu, bài trình chiếu (slide)";
  } else if (/^slide khởi động/i.test(cleaned)) {
    cleaned = "Bài trình chiếu (slide) / hình ảnh minh họa";
  } else if (/^sgk hoặc bản in các hình/i.test(cleaned)) {
    cleaned = "SGK hoặc tranh ảnh minh họa";
  }

  // Clean trailing punctuation and spaces
  cleaned = cleaned.replace(/[,;:.–—\s]+$/, "").trim();

  // Must have at least 3 characters and not be a pure verb/instruction
  if (cleaned.length < 3 || /^(?:gv|giáo viên|hs|học sinh)\b/i.test(cleaned)) {
    return null;
  }

  return cleaned;
}

export function sanitizeMaterialList(rawItems: unknown): string[] {
  const items = safeStringArray(rawItems);
  const result: string[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    const cleaned = sanitizeMaterialItem(item);
    if (!cleaned) continue;

    const lower = cleaned.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    result.push(cleaned);
  }

  return result.slice(0, 8);
}

export function sanitizeMaterials(materials?: { teacher?: string[]; students?: string[] }): {
  teacher: string[];
  students: string[];
} {
  return {
    teacher: sanitizeMaterialList(materials?.teacher),
    students: sanitizeMaterialList(materials?.students),
  };
}

export function sanitizePeriodFocus(rawFocus: string | undefined, fallback = ""): string {
  const base = (rawFocus || "").trim();
  if (!base) return fallback;
  const cleaned = base
    .replace(/\s*(?:[|;.]|\s[-–—]\s)?\s*(?:phần\s+sgk(?:\s+phụ\s+trách)?|phạm\s+vi\s+sgk|chuyển\s+tiếp(?:\s+sang\s+tiết\s+sau)?|bàn\s+giao(?:\s+tiết)?|handoff|source\s*unit\s*ids?|cluster\s*ids?)\s*[:：][\s\S]*$/iu, "")
    .replace(/\btheo\s+ocr\b/giu, "theo ảnh SGK")
    .replace(/\bocr\b/giu, "ảnh SGK")
    .replace(/\.\s*[:;]+/g, ".")
    .replace(/\s+/g, " ")
    .replace(/[,;:|–—\-\s]+$/u, "")
    .trim();
  return cleaned || fallback;
}

function canonicalCompetencyGroupLabel(rawLabel: string): { key: string; preferredLabel: string } {
  const trimmed = rawLabel.normalize("NFC").replace(/\s+/g, " ").trim();
  const stripped = trimmed
    .replace(/^(?:năng\s+lực|phẩm\s+chất)\s+/iu, "")
    .trim();
  const lower = stripped.toLocaleLowerCase("vi");

  // Chuẩn hóa đồng nhất thuật ngữ Năng lực đặc thù Mĩ thuật (CT GDPT 2018)
  if (/^quan\s+sát\s+và\s+nhận\s+thức\s+(?:thẩm\s+mĩ|thẩm\s+mỹ|mĩ\s+thuật|mỹ\s+thuật)$/iu.test(lower)) {
    return { key: "art-observe", preferredLabel: "Quan sát và nhận thức thẩm mĩ" };
  }
  if (/^sáng\s+tạo\s+và\s+ứng\s+dụng\s+(?:thẩm\s+mĩ|thẩm\s+mỹ|mĩ\s+thuật|mỹ\s+thuật)$/iu.test(lower)) {
    return { key: "art-create", preferredLabel: "Sáng tạo và ứng dụng thẩm mĩ" };
  }
  if (/^phân\s+tích\s+và\s+đánh\s+giá\s+(?:thẩm\s+mĩ|thẩm\s+mỹ|mĩ\s+thuật|mỹ\s+thuật)$/iu.test(lower)) {
    return { key: "art-evaluate", preferredLabel: "Phân tích và đánh giá thẩm mĩ" };
  }

  return { key: lower, preferredLabel: trimmed };
}

export function mergeDuplicateLabeledOutcomes(items: string[], maxDetailsPerGroup = 4): string[] {
  const result: string[] = [];
  const groups = new Map<string, { index: number; label: string; details: string[]; seenNorm: Set<string> }>();
  for (const item of items) {
    const match = item.match(/^\s*[-–—•*]?\s*([^:：]+?)\s*[:：]\s*(.+)$/u);
    if (!match) {
      result.push(item);
      continue;
    }
    const [, rawLabel, rawDetail] = match;
    const { key, preferredLabel } = canonicalCompetencyGroupLabel(rawLabel);
    let group = groups.get(key);
    if (!group) {
      group = { index: result.length, label: preferredLabel, details: [], seenNorm: new Set<string>() };
      groups.set(key, group);
      result.push("");
    }
    const parts = rawDetail
      .split(/\s*;\s*/)
      .map((p) => p.trim().replace(/[.]+$/u, "").trim())
      .filter(Boolean);
    for (const part of parts) {
      const norm = part.normalize("NFC").toLocaleLowerCase("vi").replace(/\s+/g, " ");
      if (!norm || group.seenNorm.has(norm)) continue;
      const isSubstringDup = group.details.some((existing) => {
        const exNorm = existing.normalize("NFC").toLocaleLowerCase("vi").replace(/\s+/g, " ");
        return exNorm.includes(norm) || (norm.length > 35 && norm.includes(exNorm));
      });
      if (isSubstringDup) continue;
      group.seenNorm.add(norm);
      if (group.details.length < maxDetailsPerGroup) {
        group.details.push(part);
      }
    }
  }
  for (const { index, label, details } of groups.values()) {
    const joined = details.join("; ").replace(/[.;]; /g, "; ");
    result[index] = `${label}: ${joined}${/[.!?]$/.test(joined) ? "" : "."}`;
  }
  return result.filter(Boolean);
}

export function ensureNonEmptyOutcomes(
  outcomes: Partial<LessonOutcomes> | undefined,
  lessonTitle: string = "bài học",
): LessonOutcomes {
  const general = mergeDuplicateLabeledOutcomes(safeStringArray(outcomes?.generalCompetencies));
  const specific = mergeDuplicateLabeledOutcomes(safeStringArray(outcomes?.specificCompetencies));
  const qualities = mergeDuplicateLabeledOutcomes(safeStringArray(outcomes?.qualities));
  const knowledge = safeStringArray(outcomes?.knowledgeAndSkills);
  const digital = safeStringArray(outcomes?.digitalCompetencies);

  return {
    generalCompetencies: general.length
      ? general
      : [
          "Tự chủ và tự học: tích cực, chủ động thực hiện các nhiệm vụ học tập theo hướng dẫn của giáo viên.",
          "Giao tiếp và hợp tác: biết trao đổi, chia sẻ và hợp tác với bạn trong các hoạt động học tập.",
        ],
    specificCompetencies: specific.length
      ? specific
      : [
          `Vận dụng kiến thức, kĩ năng của bài "${lessonTitle}" để hoàn thành nhiệm vụ và trình bày cách thực hiện.`,
        ],
    qualities: qualities.length
      ? qualities
      : [
          "Chăm chỉ: có ý thức luyện tập, hoàn thành đầy đủ nhiệm vụ học tập.",
          "Trách nhiệm: giữ gìn sách vở, đồ dùng học tập cẩn thận, tích cực phối hợp cùng bạn.",
        ],
    knowledgeAndSkills: knowledge.length
      ? knowledge
      : [`Học sinh nắm vững các kiến thức, kĩ năng cơ bản của bài "${lessonTitle}".`],
    ...(digital.length ? { digitalCompetencies: digital } : {}),
    ...(outcomes?.objectiveMetadata?.length ? { objectiveMetadata: outcomes.objectiveMetadata } : {}),
  };
}

