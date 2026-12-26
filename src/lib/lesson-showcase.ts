import { SAMPLE_DEMO_LESSON } from "@/lib/sample-lesson";
import type { LessonActivity, LessonOutcomes, LessonPlan } from "@/types/lesson";

export type ShowcaseLessonItem = {
  id: string;
  subject: string;
  grade: string;
  title: string;
  periods: number;
  source: "community" | "curated";
  lesson: LessonPlan;
};

const PII_PATTERNS: Array<[RegExp, string]> = [
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, ""],
  [/(?:\+84|0)\d{8,10}\b/g, ""],
  [/Trường\s+(?:Tiểu học|TH|PTDTBT|TH&THCS)\s+[^\n,.;:()]{2,45}/gi, "trường học"],
  [/(?:cô|thầy)\s+[A-ZÀ-Ỹ][a-zà-ỹ]+(?:\s+[A-ZÀ-Ỹ][a-zà-ỹ]+){1,3}/g, "giáo viên"],
  [/lớp\s+\d[A-Za-z]\d?/gi, "lớp học"],
];

/**
 * Sanitizes PII while keeping Vietnamese text, line breaks, and KaTeX \( ... \) math intact.
 */
export function sanitizeShowcaseText(raw: string, maxLen = 420): string {
  let clean = String(raw || "").trim();
  for (const [pattern, replacement] of PII_PATTERNS) {
    clean = clean.replace(pattern, replacement);
  }
  clean = clean.replace(/[ \t]+/g, " ").trim();
  if (clean.length > maxLen) {
    // Avoid slicing inside an open \( ... \) KaTeX delimiter
    let sliced = clean.slice(0, maxLen - 1);
    const lastOpen = sliced.lastIndexOf("\\(");
    const lastClose = sliced.lastIndexOf("\\)");
    if (lastOpen > lastClose) {
      sliced = sliced.slice(0, lastOpen).trim();
    }
    clean = `${sliced.replace(/[,;:\s]+$/, "")}…`;
  }
  return clean;
}

function sanitizeStringList(list: string[] | undefined, maxItems = 3, maxLen = 220): string[] {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => sanitizeShowcaseText(item, maxLen))
    .filter((item) => item.length > 0)
    .slice(0, maxItems);
}

function sanitizeOutcomes(outcomes: LessonOutcomes | undefined): LessonOutcomes {
  return {
    knowledgeAndSkills: sanitizeStringList(outcomes?.knowledgeAndSkills, 3, 220),
    generalCompetencies: sanitizeStringList(outcomes?.generalCompetencies, 2, 200),
    specificCompetencies: sanitizeStringList(outcomes?.specificCompetencies, 2, 200),
    qualities: sanitizeStringList(outcomes?.qualities, 2, 180),
    ...(outcomes?.digitalCompetencies?.length
      ? { digitalCompetencies: sanitizeStringList(outcomes.digitalCompetencies, 1, 200) }
      : {}),
  };
}

function sliceWarmupAndExploreActivities(activities: LessonActivity[]): LessonActivity[] {
  // Take from the first activity up through the end of Khám phá (max 2 activities: Mở đầu/Khởi động + Khám phá)
  const selected: LessonActivity[] = [];
  for (const act of activities) {
    selected.push({
      id: act.id,
      phase: sanitizeShowcaseText(act.phase || (selected.length === 0 ? "Khởi động" : "Khám phá"), 60),
      title: sanitizeShowcaseText(act.title || "", 140),
      objective: sanitizeShowcaseText(act.objective || "", 240),
      durationMinutes: Math.max(3, Math.min(20, Math.round(Number(act.durationMinutes) || (selected.length === 0 ? 5 : 13)))),
      organization: act.organization,
      teacherActions: sanitizeStringList(act.teacherActions, 4, 340),
      studentActions: sanitizeStringList(act.studentActions, 4, 340),
      learningProducts: sanitizeStringList(act.learningProducts, 2, 200),
      successCriteria: sanitizeStringList(act.successCriteria, 2, 180),
    });
    if (selected.length >= 2 || /khám phá|hình thành kiến thức/i.test(act.phase || "")) {
      if (selected.length >= 2) break;
    }
  }
  return selected.slice(0, 2);
}

export function trimLessonToExploreExcerpt(lesson: LessonPlan): LessonPlan {
  const firstPeriod = lesson.periodPlans?.[0];
  const rawActivities = firstPeriod?.activities?.length
    ? firstPeriod.activities
    : Array.isArray(lesson.activities)
      ? lesson.activities
      : [];
  const excerptActivities = sliceWarmupAndExploreActivities(rawActivities);
  const cleanOutcomes = sanitizeOutcomes(firstPeriod?.outcomes || lesson.outcomes);

  return {
    generalInfo: {
      subject: sanitizeShowcaseText(lesson.generalInfo.subject, 50),
      grade: sanitizeShowcaseText(lesson.generalInfo.grade, 20),
      lessonTitle: sanitizeShowcaseText(lesson.generalInfo.lessonTitle, 110),
      book: "Bộ sách Thống nhất",
      periods: Math.max(1, Number(lesson.generalInfo.periods) || 1),
      duration: Number(lesson.generalInfo.duration) || 35,
    },
    outcomes: cleanOutcomes,
    materials: {
      teacher: sanitizeStringList(lesson.materials?.teacher, 3, 160),
      students: sanitizeStringList(lesson.materials?.students, 3, 160),
    },
    activities: excerptActivities,
    periodPlans: [
      {
        periodNumber: 1,
        focus: sanitizeShowcaseText(firstPeriod?.focus || lesson.generalInfo.lessonTitle, 110),
        outcomes: cleanOutcomes,
        activities: excerptActivities,
      },
    ],
    assessment: { criteria: [], evidence: [], comments: [] },
    adjustments: { suitablePoints: [], pointsToAdjust: [], nextLessonDirection: [] },
    contextFit: { notes: [] },
    meta: {
      style: "Dạy thật trên lớp",
      modelUsed: "EduPlan AI",
      createdAt: "2026-12-22T00:00:00.000Z",
      plan: "plus",
      validationStatus: "passed",
    },
  };
}

export function extractShowcaseLesson(
  docId: string,
  lesson: LessonPlan | undefined | null,
  validationStatus?: string,
): ShowcaseLessonItem | null {
  if (!lesson?.generalInfo) return null;
  const statusStr = String(validationStatus || lesson.meta?.validationStatus || "").toLowerCase();
  if (statusStr === "rejected" || statusStr === "needs_adjustment") {
    return null;
  }

  const subject = String(lesson.generalInfo.subject || "").trim();
  const grade = String(lesson.generalInfo.grade || "").trim();
  const title = sanitizeShowcaseText(String(lesson.generalInfo.lessonTitle || ""), 100);
  if (!subject || !grade || title.length < 6) return null;
  if (/^bài học\s+(toán|tiếng việt|khoa học|tự nhiên)/i.test(title)) return null;

  const trimmed = trimLessonToExploreExcerpt(lesson);
  if (trimmed.activities.length < 2) return null;
  if (!trimmed.activities[0]?.teacherActions?.length || !trimmed.activities[1]?.teacherActions?.length) {
    return null;
  }

  return {
    id: `live-${docId.slice(0, 12)}`,
    subject,
    grade,
    title,
    periods: trimmed.generalInfo.periods,
    source: "community",
    lesson: trimmed,
  };
}

function makeCuratedExcerpt(
  id: string,
  plan: Pick<LessonPlan, "generalInfo" | "outcomes" | "materials" | "activities">,
): ShowcaseLessonItem {
  const full: LessonPlan = {
    ...plan,
    assessment: { criteria: [], evidence: [], comments: [] },
    adjustments: { suitablePoints: [], pointsToAdjust: [], nextLessonDirection: [] },
    contextFit: { notes: [] },
    meta: {
      style: "Dạy thật trên lớp",
      modelUsed: "EduPlan AI",
      createdAt: "2026-12-22T00:00:00.000Z",
      plan: "plus",
      validationStatus: "passed",
    },
  };
  const trimmed = trimLessonToExploreExcerpt(full);
  return {
    id,
    subject: trimmed.generalInfo.subject,
    grade: trimmed.generalInfo.grade,
    title: trimmed.generalInfo.lessonTitle,
    periods: trimmed.generalInfo.periods,
    source: "curated",
    lesson: trimmed,
  };
}

export const CURATED_SHOWCASE_LESSONS: ShowcaseLessonItem[] = [
  {
    id: "curated-toan4",
    subject: SAMPLE_DEMO_LESSON.generalInfo.subject,
    grade: SAMPLE_DEMO_LESSON.generalInfo.grade,
    title: SAMPLE_DEMO_LESSON.generalInfo.lessonTitle,
    periods: 2,
    source: "curated",
    lesson: trimLessonToExploreExcerpt({
      ...SAMPLE_DEMO_LESSON,
      generalInfo: { ...SAMPLE_DEMO_LESSON.generalInfo, periods: 2 },
    }),
  },
  makeCuratedExcerpt("curated-tv4", {
    generalInfo: {
      subject: "Tiếng Việt",
      grade: "Lớp 4",
      lessonTitle: "Bài 1. Điều kì diệu",
      book: "Bộ sách Thống nhất",
      periods: 3,
      duration: 35,
    },
    outcomes: {
      knowledgeAndSkills: [
        "Đọc đúng từ ngữ, ngắt nghỉ hơi đúng nhịp thơ và đọc diễn cảm toàn bài thơ Điều kì diệu.",
        "Hiểu thông điệp bài đọc: Mỗi bạn nhỏ đều có nét riêng đáng quý, cần tự tin và tôn trọng sự khác biệt của bạn bè.",
      ],
      generalCompetencies: [
        "Năng lực giao tiếp và hợp tác: Trao đổi theo cặp đôi, lắng nghe và chia sẻ điểm đáng quý của bạn cùng lớp.",
      ],
      specificCompetencies: [
        "Năng lực văn học: Nhận biết vẻ đẹp hình ảnh, vần nhịp và cảm xúc tự hào, yêu thương trong bài thơ.",
      ],
      qualities: [
        "Nhân ái: Yêu quý, tôn trọng nét riêng của bạn bè và tự tin với bản thân.",
      ],
    },
    materials: {
      teacher: ["SGK Tiếng Việt 4 Tập một (tr. 8–9), SGV Tiếng Việt 4", "Tranh minh họa chủ điểm Mỗi người một vẻ"],
      students: ["SGK Tiếng Việt 4 Tập một, vở ghi, thẻ từ ngữ"],
    },
    activities: [
      {
        id: "tv4-p1-warmup",
        phase: "Khởi động",
        title: "Chia sẻ “Điều đặc biệt ở bạn cùng bàn”",
        objective: "Tạo tâm thế hào hứng, kết nối trải nghiệm của HS về nét riêng của mỗi người trước khi vào bài đọc.",
        durationMinutes: 5,
        teacherActions: [
          "- GV chiếu tranh chủ điểm SGK tr. 8 và nêu câu hỏi gợi mở:\n+ Hãy nói 1 điều đáng yêu hoặc sở trường đặc biệt của bạn ngồi cạnh em?",
          "- GV nhận xét, khen ngợi và dẫn vào bài mới: “Mỗi chúng ta đều có những nét riêng không ai giống ai. Bài thơ Điều kì diệu sẽ giúp các em khám phá vẻ đẹp đó.”",
        ],
        studentActions: [
          "- HS quay sang quan sát, trao đổi nhanh 1 phút và 2–3 HS chia sẻ trước lớp về điểm đặc biệt của bạn mình.",
          "- HS lắng nghe, mở SGK Tiếng Việt 4 Tập một trang 8 và ghi tên bài vào vở.",
        ],
        learningProducts: ["Câu chia sẻ tự nhiên của HS về điểm đáng quý của bạn cùng bàn."],
      },
      {
        id: "tv4-p1-explore",
        phase: "Khám phá",
        title: "Luyện đọc thành tiếng và tìm hiểu nội dung bài thơ",
        objective: "HS đọc trôi chảy, ngắt nhịp đúng các khổ thơ và trả lời đúng các câu hỏi tìm hiểu bài trong SGK.",
        durationMinutes: 15,
        teacherActions: [
          "- GV đọc mẫu toàn bài với giọng vui tươi, tha thiết; hướng dẫn chia 4 khổ thơ và luyện đọc từ khó, cách ngắt nhịp 2/2 hoặc 3/2.",
          "- GV tổ chức đọc nối tiếp 4 khổ thơ theo nhóm 4 và giải nghĩa từ ngữ theo đúng SGK.",
          "- GV hướng dẫn thảo luận câu hỏi đọc hiểu SGK:\n+ Khổ thơ 1 và 2 nhắc đến những điểm khác nhau nào giữa các bạn nhỏ?\n+ Hình ảnh “mỗi người một vẻ” giống như vườn hoa nhiều sắc hương nói lên điều gì?",
          "- GV nhận xét, chốt ý chính: “Mỗi người đều là một điều kì diệu duy nhất, chính sự khác biệt làm nên tập thể lớp phong phú và gắn bó.”",
        ],
        studentActions: [
          "- HS theo dõi SGK, đọc thầm theo GV và đánh dấu chỗ ngắt nhịp trong từng khổ thơ.",
          "- HS luyện đọc nối tiếp 4 khổ thơ trong nhóm 4; 2 nhóm thi đọc trước lớp và nhận xét bạn đọc.",
          "- Các cặp đôi trao đổi và trả lời:\n+ Mỗi bạn có giọng hát, nụ cười, ước mơ và nét tính cách riêng.\n+ Ai cũng có giá trị đáng trân trọng, góp phần làm cuộc sống tươi đẹp hơn.",
          "- HS lắng nghe nhận xét của GV và nhắc lại nội dung chính của bài đọc.",
        ],
        learningProducts: ["Phần đọc thành tiếng đúng nhịp thơ và câu trả lời tìm hiểu bài của HS."],
      },
    ],
  }),
  makeCuratedExcerpt("curated-kh5", {
    generalInfo: {
      subject: "Khoa học",
      grade: "Lớp 5",
      lessonTitle: "Bài 2. Ô nhiễm, xói mòn đất và bảo vệ môi trường đất",
      book: "Bộ sách Thống nhất",
      periods: 2,
      duration: 35,
    },
    outcomes: {
      knowledgeAndSkills: [
        "Nêu được nguyên nhân, tác hại của ô nhiễm đất, xói mòn đất đối với thực vật, động vật và sức khỏe con người.",
        "Đề xuất và thực hiện được những việc làm thiết thực bảo vệ môi trường đất ở gia đình, địa phương.",
      ],
      generalCompetencies: [
        "Năng lực tự chủ và giao tiếp: Hợp tác nhóm phân tích hình ảnh SGK và trình bày bảng phân loại nguyên nhân.",
      ],
      specificCompetencies: [
        "Nhận thức khoa học tự nhiên: Phân biệt nguyên nhân tự nhiên và nguyên nhân do con người gây ô nhiễm, xói mòn đất.",
      ],
      qualities: [
        "Trách nhiệm: Có ý thức bỏ rác đúng nơi quy định, trồng và bảo vệ cây xanh chống xói mòn đất.",
      ],
    },
    materials: {
      teacher: ["SGK Khoa học 5 (tr. 9–12), SGV Khoa học 5", "Tranh Hình 1–4 SGK và phiếu phân loại nhóm"],
      students: ["SGK Khoa học 5, vở ghi, bút dạ và bảng nhóm"],
    },
    activities: [
      {
        id: "kh5-p1-warmup",
        phase: "Khởi động",
        title: "Quan sát đối chiếu hai mảnh đất",
        objective: "Kích thích tò mò khoa học qua việc so sánh mảnh đất màu mỡ với mảnh đất ô nhiễm, nứt nẻ.",
        durationMinutes: 5,
        teacherActions: [
          "- GV chiếu 2 bức ảnh thực tế (mảnh vườn xanh tốt và khu đất ngập rác thải nhựa, bạc màu) và đặt câu hỏi:\n+ Cây trồng và sinh vật sống trong đất sẽ ra sao ở mảnh đất thứ hai?",
          "- GV kết nối câu trả lời của HS và dẫn vào Bài 2: Ô nhiễm, xói mòn đất và bảo vệ môi trường đất.",
        ],
        studentActions: [
          "- HS quan sát hai hình ảnh, nêu nhận xét: Mảnh đất nhiều rác và hóa chất làm cây còi cọc, sinh vật trong đất chết.",
          "- HS lắng nghe, mở SGK Khoa học 5 trang 9 và ghi đầu bài.",
        ],
        learningProducts: ["Nhận xét bước đầu của HS về dấu hiệu đất bị ô nhiễm."],
      },
      {
        id: "kh5-p1-explore",
        phase: "Khám phá",
        title: "Tìm hiểu nguyên nhân và tác hại gây ô nhiễm môi trường đất",
        objective: "HS khai thác Hình 1–4 SGK, phân loại đúng nguyên nhân tự nhiên và nguyên nhân do con người gây ô nhiễm đất.",
        durationMinutes: 14,
        teacherActions: [
          "- GV chia lớp thành các nhóm 4, phát phiếu học tập yêu cầu quan sát Hình 1, 2, 3, 4 (SGK tr. 9–10):\n+ Xác định hành động/hiện tượng trong từng hình.\n+ Phân loại đâu là nguyên nhân do con người, đâu là nguyên nhân tự nhiên?",
          "- GV mời đại diện 2 nhóm gắn bảng nhóm lên trình bày, các nhóm khác bổ sung:\n+ Vì sao lạm dụng thuốc trừ sâu và chôn lấp rác nhựa lại gây hại lâu dài cho đất và nguồn nước ngầm?",
          "- GV nhận xét, kết luận: “Ô nhiễm đất chủ yếu do rác thải sinh hoạt, chất thải công nghiệp, lạm dụng phân bón hóa học – thuốc bảo vệ thực vật, ngoài ra còn do xâm nhập mặn, nhiễm phèn tự nhiên.”",
        ],
        studentActions: [
          "- HS quan sát Hình 1–4 SGK, thảo luận nhóm 4 và điền phiếu:\n+ Do con người: Xả rác bừa bãi, phun thuốc trừ sâu quá mức, nước thải nhà máy chưa xử lí.\n+ Tự nhiên: Nước biển xâm nhập mặn, núi lửa, lũ lụt.",
          "- Đại diện nhóm trình bày và giải thích: Rác nhựa khó phân hủy, hóa chất tồn dư ngấm vào đất làm giảm độ phì nhiêu và ảnh hưởng trực tiếp tới nông sản, nguồn nước.",
          "- HS lắng nghe kết luận của GV và hoàn thiện nội dung vào vở.",
        ],
        learningProducts: ["Phiếu phân loại đúng nguyên nhân gây ô nhiễm đất từ Hình 1–4 SGK."],
      },
    ],
  }),
  makeCuratedExcerpt("curated-tnxh3", {
    generalInfo: {
      subject: "Tự nhiên và Xã hội",
      grade: "Lớp 3",
      lessonTitle: "Bài 2. Phòng tránh hoả hoạn khi ở nhà",
      book: "Bộ sách Thống nhất",
      periods: 2,
      duration: 35,
    },
    outcomes: {
      knowledgeAndSkills: [
        "Chỉ ra được một số nguyên nhân phổ biến dẫn đến cháy nhà qua tranh tình huống SGK.",
        "Nêu được những việc cần làm để phòng cháy và kĩ năng thoát hiểm an toàn, gọi số khẩn cấp 114 khi có hỏa hoạn.",
      ],
      generalCompetencies: [
        "Năng lực giải quyết vấn đề: Nhận diện nhanh nguy cơ mất an toàn điện, bếp đun trong gia đình.",
      ],
      specificCompetencies: [
        "Vận dụng kiến thức, kĩ năng đã học: Thực hành đúng thao tác báo người lớn, cúi thấp người thoát hiểm.",
      ],
      qualities: [
        "Cẩn thận, trách nhiệm: Không nghịch lửa, diêm, bật lửa và nhắc nhở người thân tắt thiết bị điện khi ra khỏi nhà.",
      ],
    },
    materials: {
      teacher: ["SGK Tự nhiên và Xã hội 3 (tr. 12–15), SGV TN&XH 3", "Tranh tình huống Hình 1–4 SGK"],
      students: ["SGK Tự nhiên và Xã hội 3, thẻ Đúng/Sai"],
    },
    activities: [
      {
        id: "tnxh3-p1-warmup",
        phase: "Khởi động",
        title: "Nhận diện số điện thoại khẩn cấp cứu hỏa",
        objective: "Tạo hứng thú và kích hoạt hiểu biết thực tế của HS về lực lượng Cảnh sát phòng cháy chữa cháy.",
        durationMinutes: 5,
        teacherActions: [
          "- GV chiếu hình xe cứu hỏa màu đỏ và đố nhanh cả lớp bằng thẻ số:\n+ Khi phát hiện đám cháy, chúng ta gọi tới số điện thoại khẩn cấp nào: 113, 114 hay 115?",
          "- GV chốt đáp án đúng là 114 và dẫn dắt vào Bài 2: Phòng tránh hoả hoạn khi ở nhà.",
        ],
        studentActions: [
          "- HS giơ thẻ chọn đáp án 114 và nêu ngắn gọn vai trò của xe cứu hỏa khi dập tắt đám cháy.",
          "- HS mở SGK Tự nhiên và Xã hội 3 trang 12.",
        ],
        learningProducts: ["Câu trả lời đúng số điện thoại cứu hỏa khẩn cấp 114."],
      },
      {
        id: "tnxh3-p1-explore",
        phase: "Khám phá",
        title: "Tìm hiểu nguyên nhân gây cháy nhà và thiệt hại do hỏa hoạn",
        objective: "HS quan sát Hình 1–4 SGK tr. 12–13, chỉ đúng các nguy cơ gây cháy trong sinh hoạt gia đình.",
        durationMinutes: 13,
        teacherActions: [
          "- GV yêu cầu HS thảo luận cặp đôi quan sát Hình 1, 2, 3, 4 (SGK tr. 12–13) và trả lời:\n+ Điều gì có thể gây cháy trong mỗi hình? Nếu xảy ra cháy sẽ gây những thiệt hại gì?",
          "- GV mời 3 cặp lên chỉ trực tiếp trên màn hình và nhận xét chéo.",
          "- GV kết luận: “Cháy nhà thường xảy ra do đun nấu quên tắt bếp, cắm quá nhiều thiết bị vào một ổ điện gây chập cháy, để vật dễ cháy gần nguồn nhiệt hoặc trẻ em nghịch bật lửa.”",
        ],
        studentActions: [
          "- HS quan sát tranh SGK theo cặp và xác định:\n+ Hình 1: Đun bếp gas để khăn, giấy sát ngọn lửa.\n+ Hình 2: Ổ cắm điện quá tải bốc tia lửa gần rèm cửa.\n+ Hình 3–4: Thiệt hại tài sản và nguy hiểm tính mạng con người.",
          "- Đại diện cặp chỉ tranh trình bày rõ ràng, các bạn khác nhận xét bổ sung.",
          "- HS lắng nghe kết luận của GV và liên hệ kiểm tra góc học tập, ổ điện ở nhà.",
        ],
        learningProducts: ["Câu trả lời chỉ đúng các nguy cơ gây cháy trên Hình 1–4 SGK."],
      },
    ],
  }),
  makeCuratedExcerpt("curated-th4", {
    generalInfo: {
      subject: "Tin học",
      grade: "Lớp 4",
      lessonTitle: "Bài 1. Phần cứng và phần mềm máy tính",
      book: "Bộ sách Thống nhất",
      periods: 1,
      duration: 35,
    },
    outcomes: {
      knowledgeAndSkills: [
        "Nêu được tên một số thiết bị phần cứng và chương trình phần mềm quen thuộc của máy tính.",
        "Nhận biết được phần cứng và phần mềm phối hợp với nhau để máy tính hoạt động phục vụ con người.",
      ],
      generalCompetencies: [
        "Năng lực tự học và hợp tác: Thảo luận cặp đôi phân loại đúng các thẻ thiết bị và ứng dụng.",
      ],
      specificCompetencies: [
        "Sử dụng và quản lí phương tiện CNTT: Phân biệt đúng lỗi thao tác cơ bản liên quan đến phần cứng hoặc phần mềm.",
      ],
      qualities: [
        "Chăm chỉ, trách nhiệm: Giữ gìn thiết bị máy tính trong phòng Tin học đúng quy định.",
      ],
    },
    materials: {
      teacher: ["SGK Tin học 4 (tr. 5–7), SGV Tin học 4", "Chuột, bàn phím thật và thẻ phân loại"],
      students: ["SGK Tin học 4, bộ thẻ Phần cứng / Phần mềm"],
    },
    activities: [
      {
        id: "th4-p1-warmup",
        phase: "Khởi động",
        title: "Ai chạm tay vào được?",
        objective: "Giúp HS phân biệt trực quan giữa bộ phận vật lí bên ngoài và chương trình chạy bên trong máy tính.",
        durationMinutes: 5,
        teacherActions: [
          "- GV đưa con chuột máy tính và mở cửa sổ phần mềm vẽ Paint trên màn hình, đặt câu hỏi:\n+ Thứ nào em cầm nắm trực tiếp bằng tay được, thứ nào chỉ nhìn thấy và điều khiển trên màn hình?",
          "- GV dẫn dắt từ câu trả lời của HS vào Bài 1: Phần cứng và phần mềm máy tính.",
        ],
        studentActions: [
          "- HS quan sát và trả lời: Chuột, bàn phím, màn hình cầm chạm được; còn chương trình vẽ Paint chạy bên trong máy tính.",
          "- HS lắng nghe và mở SGK Tin học 4 trang 5.",
        ],
        learningProducts: ["Câu trả lời phân biệt thiết bị vật lí với chương trình máy tính."],
      },
      {
        id: "th4-p1-explore",
        phase: "Khám phá",
        title: "Nhận biết phần cứng, phần mềm và mối quan hệ giữa chúng",
        objective: "HS phân loại đúng ví dụ phần cứng – phần mềm trong SGK và giải thích được vì sao thiếu một trong hai thì máy tính không làm việc được.",
        durationMinutes: 14,
        teacherActions: [
          "- GV tổ chức hoạt động nhóm đôi đọc mục Khám phá SGK tr. 5–6 và xếp 8 thẻ (Thân máy, Màn hình, Bàn phím, Loa, Windows, Word, Paint, Trình duyệt web) vào 2 cột.",
          "- GV nêu câu hỏi tư duy:\n+ Nếu có đủ màn hình, thân máy, chuột nhưng không cài hệ điều hành và phần mềm thì em có soạn thảo hay vẽ tranh được không?",
          "- GV nhận xét, chốt kiến thức khung ghi nhớ SGK: “Thân máy, màn hình, bàn phím, chuột... là phần cứng. Hệ điều hành, trình soạn thảo, phần mềm vẽ... là phần mềm. Phần mềm chạy trên phần cứng giúp máy tính làm việc.”",
        ],
        studentActions: [
          "- HS thảo luận theo cặp và ghép thẻ:\n+ Phần cứng: Thân máy, Màn hình, Bàn phím, Loa.\n+ Phần mềm: Windows, Word, Paint, Trình duyệt web.",
          "- HS suy nghĩ và trả lời: Nếu chỉ có phần cứng mà không có phần mềm thì máy tính không thể hiển thị và thực hiện công việc theo ý muốn.",
          "- HS nhắc lại khung ghi nhớ SGK và ghi từ khóa chính vào vở.",
        ],
        learningProducts: ["Bảng ghép đúng 8 thẻ Phần cứng – Phần mềm của các cặp đôi."],
      },
    ],
  }),
];

export function mergeShowcaseLessons(liveItems: ShowcaseLessonItem[], maxItems = 6): ShowcaseLessonItem[] {
  const bySubject = new Map<string, ShowcaseLessonItem>();

  for (const item of liveItems) {
    const key = item.subject.toLowerCase();
    if (!bySubject.has(key)) {
      bySubject.set(key, item);
    }
  }

  for (const curated of CURATED_SHOWCASE_LESSONS) {
    const key = curated.subject.toLowerCase();
    if (!bySubject.has(key)) {
      bySubject.set(key, curated);
    }
  }

  return Array.from(bySubject.values()).slice(0, maxItems);
}
