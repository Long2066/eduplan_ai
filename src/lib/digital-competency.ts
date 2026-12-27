import type { LessonActivity, LessonInput, LessonOutcomes, LessonPlan, PeriodPlan } from "@/types/lesson";

export const DIGITAL_COMPETENCY_CIRCULAR = "Thông tư 02/2025/TT-BGDĐT";

const validDigitalCompetencyCode = /^[1-6]\.[1-6]$/;

function competencyCode(statement: string) {
  return (
    statement.match(/(?:năng lực số\s*)?\(?([1-6]\.[1-6])(?:\.CB[12][a-d])?\)?/i)?.[1]
    || statement.match(/\b([1-6]\.[1-6])(?:\.CB[12][a-d])?\b/i)?.[1]
    || ""
  );
}

function normalizeCompetencyStatement(raw: string) {
  const cleaned = String(raw || "").replace(/\s+/g, " ").trim();
  const code = competencyCode(cleaned);
  if (!cleaned || !validDigitalCompetencyCode.test(code)) return "";
  if (/^năng lực số\s*\(/i.test(cleaned)) return cleaned;
  const body = cleaned
    .replace(/^(?:năng lực số\s*)?\(?[1-6]\.[1-6](?:\.CB[12][a-d])?\)?\s*[:.\-–—]?\s*/i, "")
    .trim();
  return body ? `Năng lực số (${code}): ${body}` : "";
}

function uniqueValidCompetencies(values: string[] | undefined) {
  const seen = new Set<string>();
  return (values || [])
    .map(normalizeCompetencyStatement)
    .filter((item) => {
      const code = competencyCode(item);
      const key = item.toLocaleLowerCase("vi");
      if (!item || !validDigitalCompetencyCode.test(code) || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 2);
}

export function hasExplicitOfflineOnlyFacilities(input: Pick<LessonInput, "facilities" | "specialRequest" | "teachingEnvironment">): boolean {
  if (/không\s+(?:có|dùng)\s+(?:thiết\s+bị|máy\s+tính|tivi|tv|mạng|internet)|ngoại\s+tuyến\s+hoàn\s+toàn/i.test(input.specialRequest || "")) {
    return true;
  }
  if (Array.isArray(input.facilities)) {
    if (input.facilities.length === 0) return true;
    const joined = input.facilities.join(" ");
    const hasDigitalDevice = /máy\s*tính|tivi|ti\s*vi|\btv\b|máy\s*chiếu|bảng\s*tương\s*tác|máy\s*tính\s*bảng|tablet|điện\s*thoại|phòng\s*máy|internet|wifi/i.test(joined);
    return !hasDigitalDevice;
  }
  return false;
}

function fallbackDigitalCompetency(input: Pick<LessonInput, "subject">, lessonTitle: string) {
  const subject = (input.subject || "").trim().toLocaleLowerCase("vi");
  const title = lessonTitle.trim() || "bài học";

  if (/toán|toan/.test(subject)) {
    return `Năng lực số (5.3): Sử dụng công cụ số đơn giản dưới sự hướng dẫn để thực hiện hoặc kiểm tra một nhiệm vụ toán học phù hợp với ${title}.`;
  }
  if (/tiếng việt|tieng viet|ngữ văn|ngu van/.test(subject)) {
    return `Năng lực số (3.1): Sử dụng công cụ ghi âm hoặc học liệu số đơn giản dưới sự hướng dẫn để luyện đọc, nói hoặc tạo sản phẩm học tập phù hợp với ${title}.`;
  }
  if (/tự nhiên và xã hội|tu nhien va xa hoi|khoa học|khoa hoc|lịch sử|địa lí|địa lý/.test(subject)) {
    return `Năng lực số (1.1): Sử dụng học liệu số đơn giản dưới sự hướng dẫn để tìm kiếm, quan sát và chọn thông tin phù hợp với ${title}.`;
  }
  if (/tin học|tin hoc/.test(subject)) {
    return `Năng lực số (3.1): Thực hiện đúng thao tác trên thiết bị hoặc phần mềm học tập dưới sự hướng dẫn để hoàn thành sản phẩm số của ${title}.`;
  }
  if (/mĩ thuật|mỹ thuật|âm nhạc|công nghệ/.test(subject)) {
    return `Năng lực số (2.2): Lưu giữ hoặc chia sẻ sản phẩm học tập lên góc trưng bày số của lớp dưới sự hướng dẫn của giáo viên trong ${title}.`;
  }
  return `Năng lực số (3.1): Sử dụng công cụ số đơn giản dưới sự hướng dẫn để tạo hoặc chia sẻ sản phẩm học tập phù hợp với ${title}.`;
}

function digitalActivitySupport(subject: string, lessonTitle: string, competency: string) {
  const code = competencyCode(competency);
  const normalizedSubject = (subject || "").trim().toLocaleLowerCase("vi");
  const title = lessonTitle.replace(/\s*-\s*tiết\s*\d+$/i, "").trim() || "bài học";

  if (code === "5.3" || /toán|toan/.test(normalizedSubject)) {
    return {
      teacher: `GV tổ chức nhiệm vụ tích hợp Năng lực số (${code || "5.3"}): hướng dẫn đại diện HS/nhóm trực tiếp thao tác trên bảng tương tác hoặc ứng dụng học toán để kiểm tra nhanh một phép tính/nhiệm vụ của bài ${title} (nếu lớp không sẵn thiết bị thì đối chiếu nhanh bằng thẻ đáp án).`,
      student: "HS trực tiếp thao tác trên công cụ số theo hướng dẫn, đối chiếu kết quả vừa thực hiện và nêu nhận xét trước lớp.",
      material: "Bảng tương tác hoặc ứng dụng học toán đơn giản",
      product: "Kết quả thao tác hoặc kiểm tra nhiệm vụ trên công cụ số của học sinh",
    };
  }
  if (code === "1.1" || /tự nhiên|khoa học|lịch sử|địa lí|địa lý/.test(normalizedSubject)) {
    return {
      teacher: `GV tổ chức nhiệm vụ tích hợp Năng lực số (${code || "1.1"}): hướng dẫn HS trực tiếp truy cập/chọn thẻ học liệu số đã chuẩn bị để tìm, quan sát và chọn thông tin phù hợp với bài ${title}.`,
      student: "HS trực tiếp thao tác trên học liệu số, chọn thông tin/hình ảnh phù hợp và trình bày căn cứ lựa chọn trước lớp.",
      material: "Học liệu số chọn lọc cho học sinh thao tác",
      product: "Thông tin học sinh lựa chọn từ học liệu số",
    };
  }
  if (/mĩ thuật|mỹ thuật/.test(normalizedSubject)) {
    return {
      teacher: `GV tổ chức nhiệm vụ tích hợp Năng lực số (${code || "2.2"}): hướng dẫn HS tự chụp/chọn góc chụp sản phẩm mĩ thuật của mình trên thiết bị lớp để đưa lên góc trưng bày số của bài ${title} (hoặc gắn lên bảng triển lãm lớp nếu thiếu thiết bị).`,
      student: "HS trực tiếp thao tác chụp/đưa hình ảnh sản phẩm lên góc trưng bày số theo hướng dẫn và giới thiệu ngắn với bạn.",
      material: "Thiết bị chụp/góc trưng bày số của lớp",
      product: "Hình ảnh sản phẩm học sinh chia sẻ trên góc trưng bày số",
    };
  }
  if (/âm nhạc/.test(normalizedSubject)) {
    return {
      teacher: `GV tổ chức nhiệm vụ tích hợp Năng lực số (${code || "3.1"}): hướng dẫn nhóm HS bấm ghi âm nhanh lượt hát/gõ đệm trên công cụ ghi âm của lớp để tự nghe lại và chỉnh nhịp, cao độ cho bài ${title}.`,
      student: "HS trực tiếp thao tác ghi âm và nghe lại lượt trình bày trên công cụ số để tự điều chỉnh nhịp/cao độ.",
      material: "Công cụ ghi âm đơn giản trên thiết bị lớp học",
      product: "Bản ghi âm ngắn lượt hát/gõ đệm để học sinh tự đối chiếu",
    };
  }
  return {
    teacher: `GV tổ chức nhiệm vụ tích hợp Năng lực số (${code || "3.1"}): hướng dẫn HS trực tiếp sử dụng công cụ số đơn giản (ghi âm/bảng tương tác/học liệu số) để tạo hoặc chia sẻ sản phẩm học tập phù hợp với bài ${title}.`,
    student: "HS trực tiếp thao tác trên công cụ số theo hướng dẫn, hoàn thiện và chia sẻ sản phẩm số với bạn/trước lớp.",
    material: "Công cụ số đơn giản để học sinh tạo sản phẩm",
    product: "Sản phẩm số đơn giản của học sinh",
  };
}

function activitiesHaveStudentDigitalOperation(activities: LessonActivity[], competencies: string[]): boolean {
  const currentText = JSON.stringify(activities || []);
  if (/tích hợp Năng lực số \([1-6]\.[1-6]\)/i.test(currentText)) {
    return true;
  }
  const hasStudentDigitalOperation = /HS[^"\n]{0,110}(?:thao tác|sử dụng|truy cập|tìm kiếm|tạo|chỉnh sửa|lưu|chia sẻ|ghi âm|chụp|quay|kéo[- ]?thả|nhập)[^"\n]{0,110}(?:công cụ số|thiết bị số|học liệu số|phần mềm|ứng dụng|máy tính|máy tính bảng|điện thoại|bảng tương tác|góc trưng bày số)/i.test(currentText);
  const hasMatchingCode = competencies.some((competency) => {
    const code = competencyCode(competency);
    if (code === "1.1") return /tìm kiếm|truy cập|chọn thông tin|học liệu số/i.test(currentText);
    if (code === "2.2") return /chia sẻ|trưng bày số|đăng|gửi/i.test(currentText);
    if (code === "3.1") return /tạo|chỉnh sửa|ghi âm|soạn thảo|sản phẩm số|chụp/i.test(currentText);
    if (code === "5.3") return /giải quyết|thực hiện|kiểm tra.*(?:công cụ số|phần mềm|ứng dụng|bảng tương tác)/i.test(currentText);
    return hasStudentDigitalOperation;
  });
  return hasStudentDigitalOperation && hasMatchingCode;
}

function chooseBestActivityIndexForDigital(activities: LessonActivity[]): number {
  if (!activities.length) return -1;
  // Prefer Luyện tập with sufficient minutes (>= 8) so we don't overload a 4-minute Vận dụng,
  // unless Vận dụng has >= 6 minutes or there is no Luyện tập.
  const practiceIndex = activities.findIndex((a) => /luyện tập|thực hành/i.test(`${a.phase} ${a.title}`));
  const applicationIndex = activities.findIndex((a) => /vận dụng/i.test(`${a.phase} ${a.title}`));
  const appMins = applicationIndex >= 0 ? Number(activities[applicationIndex]?.durationMinutes || 5) : 0;
  if (applicationIndex >= 0 && appMins >= 6) return applicationIndex;
  if (practiceIndex >= 0 && applicationIndex < 0) return practiceIndex;
  if (applicationIndex >= 0) return applicationIndex;
  return practiceIndex >= 0 ? practiceIndex : activities.length - 1;
}

function chooseBestPeriodIndexForDigital(periods: PeriodPlan[], subject: string): number {
  if (periods.length <= 1) return 0;
  const s = (subject || "").toLocaleLowerCase("vi");
  // For product/performance subjects (Mĩ thuật, Công nghệ, Âm nhạc, HĐTN), the final period (trưng bày/chia sẻ/hoàn thiện) is the most natural place.
  if (/mĩ thuật|mỹ thuật|công nghệ|âm nhạc|trải nghiệm/.test(s)) {
    return periods.length - 1;
  }
  // If any period specifically Avoids handwriting-only Grade 1 in Period 1/2, prefer the period without pure handwriting, or the final consolidation period
  let bestIdx = periods.length - 1;
  let bestScore = -999;
  periods.forEach((p, idx) => {
    const focusText = `${p.focus || ""} ${(p.activities || []).map((a) => a.title).join(" ")}`;
    let score = 0;
    if (/luyện tập|thực hành|trưng bày|chia sẻ|ôn tập|vận dụng/i.test(focusText)) score += 3;
    if (/tập viết|viết vở|hồi tĩnh|ngoài sân/i.test(focusText)) score -= 4;
    const maxPhaseMins = Math.max(0, ...(p.activities || []).map((a) => Number(a.durationMinutes || 0)));
    if (maxPhaseMins >= 12) score += 1;
    if (idx === periods.length - 1) score += 1;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  });
  return bestIdx;
}

function injectDigitalIntoActivities(
  activities: LessonActivity[],
  subject: string,
  lessonTitle: string,
  competencies: string[],
): LessonActivity[] {
  if (!competencies.length || !activities.length) return activities;
  if (activitiesHaveStudentDigitalOperation(activities, competencies)) {
    return activities;
  }
  const index = chooseBestActivityIndexForDigital(activities);
  if (index < 0) return activities;
  const support = digitalActivitySupport(subject, lessonTitle, competencies[0]!);
  return activities.map((activity, activityIndex) => {
    if (activityIndex !== index) return activity;
    const teacherActions = [...(activity.teacherActions || [])];
    const studentActions = [...(activity.studentActions || [])];
    while (teacherActions.length < studentActions.length) {
      teacherActions.push("GV quan sát, gợi mở và hướng dẫn HS tự đối chiếu, điều chỉnh.");
    }
    while (studentActions.length < teacherActions.length) {
      studentActions.push("HS suy nghĩ, trao đổi cùng bạn và hoàn thành yêu cầu học tập cụ thể.");
    }
    teacherActions.push(support.teacher);
    studentActions.push(support.student);
    const nextInput = uniqueCleanList([...(activity.inputOrMaterials || []), support.material]);
    const nextProducts = uniqueCleanList([...(activity.learningProducts || []), support.product]);
    return {
      ...activity,
      teacherActions,
      studentActions,
      inputOrMaterials: nextInput,
      learningProducts: nextProducts,
    };
  });
}

function stripMechanicalDigitalStampFromActivity(activity: LessonActivity): LessonActivity {
  const tActions = activity.teacherActions || [];
  const sActions = activity.studentActions || [];
  const stampIndices = new Set<number>();
  tActions.forEach((line, idx) => {
    if (/GV tổ chức nhiệm vụ tích hợp Năng lực số \([1-6]\.[1-6]\):/i.test(line)) {
      stampIndices.add(idx);
    }
  });
  if (stampIndices.size === 0) return activity;
  return {
    ...activity,
    teacherActions: tActions.filter((_, idx) => !stampIndices.has(idx)),
    studentActions: sActions.filter((_, idx) => !stampIndices.has(idx)),
    ...(activity.inputOrMaterials
      ? {
          inputOrMaterials: activity.inputOrMaterials.filter(
            (m) => !/Bảng tương tác hoặc ứng dụng học toán đơn giản|Học liệu số chọn lọc cho học sinh thao tác|Thiết bị chụp\/góc trưng bày số của lớp|Công cụ ghi âm đơn giản trên thiết bị lớp học|Công cụ số đơn giản/i.test(m),
          ),
        }
      : {}),
    ...(activity.learningProducts
      ? {
          learningProducts: activity.learningProducts.filter(
            (p) => !/Kết quả thao tác hoặc kiểm tra nhiệm vụ trên công cụ số|Thông tin học sinh lựa chọn từ học liệu số|Hình ảnh sản phẩm học sinh chia sẻ trên góc trưng bày số|Bản ghi âm ngắn lượt hát\/gõ đệm|Sản phẩm số đơn giản của học sinh/i.test(p),
          ),
        }
      : {}),
  };
}

function activitiesHaveAuthenticNonStampedDigitalOperation(
  activities: LessonActivity[],
  competencies: string[],
): boolean {
  const stripped = (activities || []).map(stripMechanicalDigitalStampFromActivity);
  return activitiesHaveStudentDigitalOperation(stripped, competencies);
}
function uniqueCleanList(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const trimmed = String(item || "").trim();
    if (!trimmed) continue;
    const key = trimmed.toLocaleLowerCase("vi");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export function ensureDigitalCompetencyOutcomes(
  input: Pick<LessonInput, "subject" | "enableDigitalCompetency" | "facilities" | "specialRequest" | "teachingEnvironment">,
  outcomes: LessonOutcomes,
  lessonTitle: string,
): LessonOutcomes {
  if (!input.enableDigitalCompetency || hasExplicitOfflineOnlyFacilities(input)) {
    return { ...outcomes, digitalCompetencies: [] };
  }
  const existing = uniqueValidCompetencies(outcomes.digitalCompetencies);
  return {
    ...outcomes,
    digitalCompetencies: existing.length ? existing : [fallbackDigitalCompetency(input, lessonTitle)],
  };
}

export function ensureLessonDigitalCompetencies(input: LessonInput, lesson: LessonPlan): LessonPlan {
  const offlineOnly = !input.enableDigitalCompetency || hasExplicitOfflineOnlyFacilities(input);
  const title = lesson.generalInfo.lessonTitle || input.lessonTitle || "bài học";

  if (offlineOnly) {
    const cleanedPeriods = lesson.periodPlans?.map((p) => ({
      ...p,
      outcomes: p.outcomes ? { ...p.outcomes, digitalCompetencies: [] } : p.outcomes,
    }));
    return {
      ...lesson,
      outcomes: { ...lesson.outcomes, digitalCompetencies: [] },
      ...(cleanedPeriods ? { periodPlans: cleanedPeriods } : {}),
    };
  }

  const outcomes = ensureDigitalCompetencyOutcomes(input, lesson.outcomes, title);
  const competencies = outcomes.digitalCompetencies || [];

  if (lesson.periodPlans && lesson.periodPlans.length > 0) {
    // Check authentic (non-stamped) digital tasks first so post-repair reassembly never leaves 2 stamped periods (P1-02)
    const periodHasAuthentic = lesson.periodPlans.map((p) =>
      activitiesHaveAuthenticNonStampedDigitalOperation(
        p.activities || [],
        uniqueValidCompetencies(p.outcomes?.digitalCompetencies).length
          ? uniqueValidCompetencies(p.outcomes?.digitalCompetencies)
          : competencies,
      ),
    );
    const anyAuthentic = periodHasAuthentic.some(Boolean);
    const targetPeriodIdx = anyAuthentic
      ? -1
      : chooseBestPeriodIndexForDigital(lesson.periodPlans, lesson.generalInfo.subject || input.subject);

    const periodPlans = lesson.periodPlans.map((period, idx) => {
      const existingPeriodDig = uniqueValidCompetencies(period.outcomes?.digitalCompetencies);
      const isActiveDigitalPeriod = periodHasAuthentic[idx] || idx === targetPeriodIdx;
      const cleanedActivities = isActiveDigitalPeriod
        ? (period.activities || [])
        : (period.activities || []).map(stripMechanicalDigitalStampFromActivity);
      const nextPeriodOutcomes: LessonOutcomes | undefined = period.outcomes
        ? {
            ...period.outcomes,
            digitalCompetencies: isActiveDigitalPeriod
              ? (existingPeriodDig.length ? existingPeriodDig : competencies)
              : [],
          }
        : undefined;
      const nextActivities = idx === targetPeriodIdx
        ? injectDigitalIntoActivities(
            cleanedActivities,
            lesson.generalInfo.subject || input.subject,
            title,
            existingPeriodDig.length ? existingPeriodDig : competencies,
          )
        : cleanedActivities;

      return {
        ...period,
        ...(nextPeriodOutcomes ? { outcomes: nextPeriodOutcomes } : {}),
        activities: nextActivities,
      };
    });

    return {
      ...lesson,
      outcomes,
      periodPlans,
      activities: periodPlans.flatMap((p) => p.activities),
    };
  }

  const nextActivities = injectDigitalIntoActivities(
    lesson.activities || [],
    lesson.generalInfo.subject || input.subject,
    title,
    competencies,
  );
  return {
    ...lesson,
    outcomes,
    activities: nextActivities,
  };
}
