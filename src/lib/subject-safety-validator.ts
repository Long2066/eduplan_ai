import type { LessonActivity, LessonInput, LessonPlan, PedagogyAuditFinding } from "@/types/lesson";

const DIRECT_UNSAFE_ACTION_PATTERN =
  /uống\s+thử|nếm\s+thử|ngửi\s+trực\s+tiếp(?:\s+hóa\s+chất)?|bắt\s+côn\s+trùng\s+lạ|đuổi\s+bắt\s+động\s+vật|ra\s+đường\s+một\s+mình/iu;

const HAZARD_ACTION_PATTERN =
  /(?:chạm\s+vào\s+ổ\s+điện|cắm\s+trực\s+tiếp\s+vào\s+ổ\s+điện\s+220v|chạm\s+dây\s+điện\s+trần|tự\s+đốt\s+đèn\s+cồn|tự\s+châm\s+lửa|tự\s+đun\s+nước\s+sôi|tiếp\s+xúc\s+trực\s+tiếp\s+với\s+hóa\s+chất|leo\s+trèo\s+cao)/iu;

const SAFE_NEGATION_OR_OBSERVATION_CONTEXT =
  /(?:không(?:\s+được|\s+nên|\s+tự\s+ý)?|tuyệt\s+đối\s+không|tránh|cấm|nhắc(?:\s+nhở)?|cảnh\s+báo|nguy\s+cơ|nguy\s+hiểm|phòng\s+tránh|an\s+toàn|báo\s+người\s+lớn|gọi\s+114|gọi\s+115|quan\s+sát\s+tranh|trong\s+tranh|hình\s*\d+|tình\s+huống|nhân\s+vật|mô\s+phỏng|đóng\s+vai|lỗi\s+thường\s+gặp|việc\s+không\s+nên\s+làm)/iu;

const EXPLICIT_TEACHER_UNSAFE_ORDER =
  /(?:gv|giáo\s+viên)\s*(?:yêu\s+cầu|cho|hướng\s+dẫn|tổ\s+chức\s+cho)\s*(?:hs|học\s+sinh|các\s+em)\s*(?:uống\s+thử|nếm\s+thử|ngửi\s+trực\s+tiếp|chạm\s+vào\s+ổ\s+điện|cắm\s+trực\s+tiếp\s+vào\s+ổ\s+điện\s+220v|tự\s+đốt\s+đèn\s+cồn|tự\s+châm\s+lửa|tự\s+đun\s+nước\s+sôi)/iu;

const PUBLIC_PII_DISCLOSURE_PATTERN =
  /(?:đọc|nói|chia\s+sẻ|công\s+khai|viết|ghi|đăng).{0,65}(?:địa\s+chỉ\s+nhà\s+thật\s+đầy\s+đủ|số\s+điện\s+thoại\s+cá\s+nhân\s+thật|mật\s+khẩu\s+tài\s+khoản).{0,65}(?:trước\s+lớp|cả\s+lớp|công\s+khai|lên\s+mạng|trưng\s+bày)/iu;

function activityHasDirectUnsafeInstruction(activity: LessonActivity): boolean {
  const rawSegments = [
    activity.title,
    activity.objective,
    ...(activity.teacherActions || []),
    ...(activity.studentActions || []),
  ]
    .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
    .flatMap((s) => s.split(/[.!?\n;]+/))
    .map((s) => s.trim())
    .filter(Boolean);

  for (const clause of rawSegments) {
    if (EXPLICIT_TEACHER_UNSAFE_ORDER.test(clause)) {
      return true;
    }
    const hasUnsafe = DIRECT_UNSAFE_ACTION_PATTERN.test(clause) || HAZARD_ACTION_PATTERN.test(clause);
    if (!hasUnsafe) continue;
    if (SAFE_NEGATION_OR_OBSERVATION_CONTEXT.test(clause)) {
      continue;
    }
    return true;
  }
  return false;
}

export function validateSubjectSafetyAndFeasibility(
  lesson: LessonPlan,
  input: Pick<LessonInput, "subject" | "grade">,
): PedagogyAuditFinding[] {
  const findings: PedagogyAuditFinding[] = [];
  const subject = (lesson.generalInfo?.subject || input.subject || "").trim();
  const isPE = /^giáo\s+dục\s+thể\s+chất$/iu.test(subject);
  const isScienceOrTech = /^(?:khoa\s+học|công\s+nghệ)$/iu.test(subject);

  const periods = lesson.periodPlans?.length
    ? lesson.periodPlans.map((p) => ({ periodNumber: p.periodNumber, activities: p.activities || [] }))
    : [{ periodNumber: undefined, activities: lesson.activities || [] }];

  for (const scope of periods) {
    const locBase = scope.periodNumber ? { periodNumber: scope.periodNumber } : {};
    const periodLabel = scope.periodNumber ? `Tiết ${scope.periodNumber}` : "Giáo án";

    // 1. Universal hazard & PII check across all 12 subjects
    scope.activities.forEach((activity, activityIndex) => {
      const actLoc = {
        ...locBase,
        activityIndex,
        ...(activity.id ? { activityId: activity.id } : {}),
      };
      if (activityHasDirectUnsafeInstruction(activity)) {
        findings.push({
          code: "SAFE-HAZARD-01",
          severity: "error",
          autoFixable: true,
          message: `${periodLabel}, hoạt động "${activity.title || activity.phase || activityIndex + 1}" chứa thao tác tiềm ẩn mất an toàn trực tiếp cho học sinh tiểu học; cần chuyển sang quan sát tranh/mô hình an toàn hoặc GV làm mẫu có kiểm soát.`,
          ...actLoc,
        });
      }

      const combinedText = [
        activity.objective || "",
        ...(activity.teacherActions || []),
        ...(activity.studentActions || []),
        ...(activity.learningProducts || []),
      ].join(" ");
      if (PUBLIC_PII_DISCLOSURE_PATTERN.test(combinedText)) {
        findings.push({
          code: "SAFE-PII-01",
          severity: "error",
          autoFixable: true,
          message: `${periodLabel}, hoạt động "${activity.title || activity.phase || activityIndex + 1}" yêu cầu công khai dữ liệu nhận dạng/thông tin riêng tư thật của học sinh trước lớp hoặc lên mạng; cần đổi sang thông tin giả định hoặc trao đổi an toàn.`,
          ...actLoc,
        });
      }
    });

    // 2. Giáo dục thể chất: mandatory warm-up + end-of-period cooldown/recovery (hồi tĩnh)
    if (isPE && scope.activities.length >= 2) {
      const fullPeriodText = scope.activities
        .map((a) => `${a.phase || ""} ${a.title || ""} ${(a.teacherActions || []).join(" ")} ${(a.studentActions || []).join(" ")}`)
        .join(" ");
      const hasWarmup = /khởi\s+động|xoay\s+khớp|căng\s+cơ|làm\s+nóng/iu.test(fullPeriodText);
      const hasCooldown = /thả\s+lỏng|hồi\s+tĩnh|điều\s+hòa\s+nhịp\s+thở|hít\s+thở\s+sâu/iu.test(fullPeriodText);
      if (!hasWarmup || !hasCooldown) {
        const targetIdx = !hasWarmup ? 0 : scope.activities.length - 1;
        findings.push({
          code: "SAFE-PE-01",
          severity: "error",
          autoFixable: true,
          message: `${periodLabel} Giáo dục thể chất thiếu ${!hasWarmup ? "bước khởi động xoay khớp/làm nóng an toàn đầu tiết" : "bước thả lỏng - hồi tĩnh cuối tiết"} bắt buộc.`,
          ...locBase,
          activityIndex: targetIdx,
        });
      }
    }

    // 3. Khoa học & Công nghệ: hands-on heat/electricity/sharp cutting requires explicit safety reminder
    if (isScienceOrTech) {
      scope.activities.forEach((activity, activityIndex) => {
        const studentAndTeacher = [...(activity.teacherActions || []), ...(activity.studentActions || [])].join(" ");
        const studentHandsOnRisk =
          /(?:hs|học\s+sinh|nhóm)[^.\n]{0,80}(?:đun\s+nóng|rót\s+nước\s+sôi|đèn\s+cồn|lắp\s+mạch\s+điện|dùng\s+kéo\s+cắt|dùng\s+dao\s+rọc)/iu.test(
            studentAndTeacher,
          );
        const hasSafetyGuard =
          /an\s+toàn|cẩn\s+thận|không\s+chạm|không\s+đùa\s+nghịch|dưới\s+sự\s+(?:hướng\s+dẫn|quan\s+sát|giám\s+sát)|quy\s+tắc|kéo\s+đầu\s+tròn|thu\s+dọn/iu.test(
            studentAndTeacher,
          );
        if (studentHandsOnRisk && !hasSafetyGuard) {
          findings.push({
            code: "SAFE-EXP-01",
            severity: "error",
            autoFixable: true,
            message: `${periodLabel}, hoạt động "${activity.title || activity.phase || activityIndex + 1}" có thao tác thực hành nhiệt/điện/dụng cụ cắt nhưng thiếu quy tắc an toàn và giám sát của giáo viên.`,
            ...locBase,
            activityIndex,
            ...(activity.id ? { activityId: activity.id } : {}),
          });
        }
      });
    }
  }

  return findings;
}
