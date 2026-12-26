import type { LessonInput, LessonPlan, MathThinkingFocus } from "@/types/lesson";

export type MathThinkingFocusOption = {
  id: MathThinkingFocus;
  label: string;
  shortLabel: string;
  description: string;
  promptRule: string;
};

export const MATH_THINKING_FOCUS_OPTIONS: readonly MathThinkingFocusOption[] = [
  {
    id: "auto",
    label: "Tự động theo bài học",
    shortLabel: "Tự động",
    description: "AI tự chọn hướng tư duy phù hợp nhất với dạng bài Toán & khối lớp.",
    promptRule:
      "Tự chọn 1–2 hướng tư duy Toán học phù hợp nhất với bản chất bài học (CPA trực quan → khái quát, lập luận đa cách giải, bắt lỗi sai/ước lượng hoặc bài toán mở thực tế).",
  },
  {
    id: "cpa",
    label: "Trực quan → Khái quát (CPA)",
    shortLabel: "Trực quan CPA",
    description: "Đi từ vật thật/hình ảnh → mô hình/sơ đồ → ký hiệu để HS tự rút quy tắc.",
    promptRule:
      "Tổ chức mạch Khám phá theo tiến trình CPA (Cụ thể: vật thật/tranh → Hình ảnh/Sơ đồ/Mô hình → Trừu tượng: phép tính/quy tắc) để học sinh tự phát hiện quy luật thay vì GV giảng sẵn.",
  },
  {
    id: "reasoning",
    label: "Lập luận & Đa cách giải",
    shortLabel: "Đa cách giải",
    description: "Khuyến khích HS giải thích 'Vì sao?', so sánh 2 cách làm và chọn cách tối ưu.",
    promptRule:
      "Cài câu hỏi gợi mở 'Vì sao em làm như vậy?', tổ chức so sánh ít nhất 2 cách giải/cách tính khác nhau và hướng dẫn HS tự rút ra cách làm thuận tiện nhất.",
  },
  {
    id: "error_check",
    label: "Phản biện lỗi sai & Kiểm chứng",
    shortLabel: "Bắt lỗi sai",
    description: "Dùng tình huống 'tìm lỗi sai mẫu', ước lượng trước khi tính và thử lại kết quả.",
    promptRule:
      "Trong Luyện tập, cài 1 tình huống ngắn 2–3 phút kiểu 'phát hiện lỗi sai điển hình của bạn' để HS chỉ ra chỗ sai, giải thích vì sao sai và sửa lại đúng; kèm bước ước lượng hoặc phép tính ngược để tự kiểm chứng.",
  },
  {
    id: "open_problem",
    label: "Sáng tạo & Bài toán mở",
    shortLabel: "Bài toán mở",
    description: "Tình huống thực tế mở nhiều phương án hoặc HS tự đặt đề toán ngược.",
    promptRule:
      "Tại Luyện tập/Vận dụng, thiết kế 1 bài toán mở thực tế ngắn có nhiều đáp án/phương án hợp lí hoặc yêu cầu HS tự đặt đề toán từ phép tính/sơ đồ đã học và giải thích lựa chọn.",
  },
] as const;

export type ThinkingProfile = {
  key: string;
  toggleLabel: string;
  badge: string;
  tooltip: string;
  competencyLabel: string;
  coreStrategies: string[];
  gradeBandGuidance: (gradeNum: number) => string;
  auditPatterns: RegExp[];
  auditHint: string;
};

export function isMathSubjectLabel(subject?: string): boolean {
  return /\btoán\b/i.test((subject || "").trim());
}

export function normalizeMathThinkingFocus(value: unknown): MathThinkingFocus {
  const raw = String(value ?? "").trim().toLowerCase();
  if (raw === "cpa" || raw === "reasoning" || raw === "error_check" || raw === "open_problem") {
    return raw;
  }
  return "auto";
}

function parseGradeNumber(grade?: string): number {
  const m = String(grade || "").match(/\d+/);
  const n = m ? Number.parseInt(m[0], 10) : 3;
  return Number.isFinite(n) && n >= 1 && n <= 5 ? n : 3;
}

export function getThinkingDevelopmentProfile(subject?: string): ThinkingProfile {
  const s = (subject || "").trim().toLowerCase();

  if (/\btoán\b/i.test(s)) {
    return {
      key: "math",
      toggleLabel: "Tích hợp phát triển tư duy Toán học",
      badge: "TD Toán",
      tooltip:
        "Tích hợp tư duy lập luận, chuỗi trực quan CPA, so sánh đa cách giải, bắt lỗi sai và bài toán mở gắn thực tế vào đúng 4 pha bài Toán.",
      competencyLabel: "Năng lực tư duy và lập luận toán học",
      coreStrategies: [
        "Tại Khám phá: đi theo mạch Dự đoán ban đầu → Thao tác/Sơ đồ/Mô hình → So sánh cách nghĩ → HS tự phát biểu quy tắc bằng lời của mình.",
        "Tại Luyện tập: ngoài bài SGK, lồng ghép 1 câu hỏi tư duy ngắn 2–3 phút (giải thích 'Vì sao?', so sánh 2 cách tính hoặc phát hiện lỗi sai mẫu của bạn).",
        "Tại Vận dụng: đặt 1 tình huống mở thực tế ngắn đòi hỏi ước lượng, chọn phương án hợp lí hoặc tự đặt đề toán tương tự; có gợi ý hỗ trợ và thử thách mở rộng.",
      ],
      gradeBandGuidance: (g) =>
        g <= 2
          ? "Lớp 1–2: ưu tiên tư duy trực quan hành động (que tính, hình vẽ, so sánh, tìm quy luật đơn giản, giải thích ngắn gọn trong 1 câu)."
          : g === 3
            ? "Lớp 3: tăng cường tư duy sơ đồ đoạn thẳng, so sánh 2 cách làm, ước lượng kết quả hợp lí và nhận diện lỗi sai từng bước tính."
            : "Lớp 4–5: đẩy mạnh tư duy khái quát hóa, lập luận đa bước, biện luận nhiều phương án giải quyết vấn đề thực tế và tự đặt bài toán mở rộng.",
      auditPatterns: [
        /vì sao|tại sao|giải thích cách|so sánh.*cách|cách nào nhanh|cách tính thuận tiện|dự đoán|ước lượng|thử lại|kiểm tra lại|lỗi sai|đúng hay sai|nhận xét cách làm/i,
      ],
      auditHint:
        "Bổ sung câu hỏi gợi mở lập luận ('Vì sao?', so sánh 2 cách làm, ước lượng/kiểm chứng hoặc tình huống bắt lỗi sai) trực tiếp vào cặp hành động GV–HS.",
    };
  }

  if (/tiếng việt/i.test(s)) {
    return {
      key: "vietnamese",
      toggleLabel: "Tích hợp phát triển tư duy ngôn ngữ",
      badge: "TD Ngôn ngữ",
      tooltip:
        "Tăng chiều sâu suy luận khi đọc hiểu, dự đoán từ nhan đề/tranh, lập ý và chọn từ biểu đạt linh hoạt (không gây nặng cho bước luyện đọc cơ học).",
      competencyLabel: "Tư duy ngôn ngữ và đọc hiểu sâu",
      coreStrategies: [
        "Tại Khởi động/Trước khi đọc: đặt câu hỏi dự đoán từ tranh minh họa hoặc nhan đề bài học (HS nêu dự đoán kèm lí do ngắn gọn).",
        "Tại Khám phá/Đọc hiểu: có ít nhất 1 câu hỏi suy luận/liên hệ (Vì sao nhân vật hành động như vậy? Chi tiết nào cho em biết điều đó?), không áp đặt máy móc vào bước luyện đánh vần cơ học.",
        "Tại Luyện tập/Vận dụng: khuyến khích HS lập ý, lựa chọn từ ngữ/cách diễn đạt của riêng mình hoặc chia sẻ góc nhìn cá nhân có dẫn chứng từ bài.",
      ],
      gradeBandGuidance: (g) =>
        g <= 2
          ? "Lớp 1–2: đặt câu hỏi dự đoán/giải thích rất ngắn gọn gắn trực tiếp với tranh và chi tiết rõ trong bài, có gợi ý lựa chọn cho HS yếu."
          : g === 3
            ? "Lớp 3: rèn tìm dẫn chứng trong đoạn văn để giải thích ý nhân vật, so sánh cách dùng từ và mở rộng câu nói/viết."
            : "Lớp 4–5: rèn câu hỏi suy luận đa tầng, đánh giá hành động nhân vật có bằng chứng văn bản, tự rà soát và chỉnh sửa lập ý đoạn văn.",
      auditPatterns: [
        /vì sao|tại sao|theo em|dự đoán|chi tiết nào|dẫn chứng|nhận xét|cảm nhận|liên hệ|cách diễn đạt|so sánh/i,
      ],
      auditHint:
        "Bổ sung ít nhất 1 câu hỏi suy luận/dự đoán hoặc yêu cầu HS giải thích dựa trên chi tiết/tranh SGK trong cặp hoạt động GV–HS.",
    };
  }

  if (/tự nhiên|xã hội|khoa học|tnxh/i.test(s)) {
    return {
      key: "science",
      toggleLabel: "Tích hợp phát triển tư duy khoa học",
      badge: "TD Khoa học",
      tooltip:
        "Tổ chức mạch đặt giả thuyết dự đoán → quan sát/thí nghiệm kiểm chứng → so sánh, phân loại → giải thích nguyên nhân – kết quả.",
      competencyLabel: "Tư duy khoa học và tìm tòi khám phá",
      coreStrategies: [
        "Tại Khám phá: dẫn dắt theo mạch Nêu câu hỏi thắc mắc → Dự đoán ban đầu → Quan sát tranh/mẫu vật/thí nghiệm kiểm chứng → Đối chiếu với dự đoán để rút kết luận.",
        "Tại Luyện tập: cài nhiệm vụ phân loại, so sánh điểm giống – khác hoặc giải thích nguyên nhân – kết quả dựa trên bằng chứng quan sát được.",
        "Tại Vận dụng: giải quyết 1 tình huống đời sống cụ thể (bảo vệ sức khỏe/môi trường/an toàn) yêu cầu HS giải thích 'vì sao chọn cách xử lí này'.",
      ],
      gradeBandGuidance: (g) =>
        g <= 2
          ? "Lớp 1–2: dự đoán đơn giản, quan sát trực quan, phân loại 2 nhóm rõ ràng và nói nguyên nhân – việc nên làm bằng câu ngắn."
          : g === 3
            ? "Lớp 3: so sánh theo tiêu chí cụ thể, lập bảng quan sát ngắn và giải thích mối liên hệ nguyên nhân – hệ quả gần gũi."
            : "Lớp 4–5: đặt giả thuyết thí nghiệm, giải thích hiện tượng bằng chứng cứ khoa học, đề xuất và đánh giá giải pháp thực tế.",
      auditPatterns: [
        /dự đoán|giả thuyết|kiểm chứng|vì sao|nguyên nhân|kết quả|so sánh|phân loại|bằng chứng|giải thích/i,
      ],
      auditHint:
        "Bổ sung mạch dự đoán → quan sát/kiểm chứng và câu hỏi giải thích nguyên nhân – kết quả trong bảng hoạt động GV–HS.",
    };
  }

  if (/lịch sử|địa lí|địa lý/i.test(s)) {
    return {
      key: "history-geo",
      toggleLabel: "Tích hợp tư duy nhân quả & không gian",
      badge: "TD LS–ĐL",
      tooltip:
        "Rèn khai thác lược đồ/tư liệu để giải thích mối liên hệ điều kiện tự nhiên – đời sống và nguyên nhân – diễn biến – ý nghĩa sự kiện.",
      competencyLabel: "Tư duy không gian – thời gian và nhân quả",
      coreStrategies: [
        "Tại Khám phá: hướng dẫn HS đọc lược đồ/bản đồ/tư liệu hình ảnh để tự rút ra thông tin và liên hệ nguyên nhân – hệ quả thay vì GV kể một chiều.",
        "Tại Luyện tập: thiết kế câu hỏi so sánh vùng miền/giai đoạn hoặc lập sơ đồ tư duy ngắn nối Nguyên nhân → Sự kiện/Đặc điểm → Tác động.",
        "Tại Vận dụng: liên hệ thực tế địa phương hoặc đề xuất hành động gìn giữ di sản/môi trường kèm lí do thuyết phục.",
      ],
      gradeBandGuidance: () =>
        "Lớp 4–5: rèn đọc bản đồ/tư liệu có dẫn chứng, giải thích mối quan hệ giữa thiên nhiên – con người hoặc nguyên nhân – ý nghĩa lịch sử vừa sức Tiểu học.",
      auditPatterns: [
        /lược đồ|bản đồ|tư liệu|vì sao|nguyên nhân|tác động|mối liên hệ|so sánh|giải thích|ý nghĩa/i,
      ],
      auditHint:
        "Bổ sung bước HS khai thác lược đồ/tư liệu và trả lời câu hỏi nhân quả/so sánh trong tiến trình dạy học.",
    };
  }

  if (/đạo đức|trải nghiệm|hđtn/i.test(s)) {
    return {
      key: "ethics-exp",
      toggleLabel: "Tích hợp tư duy phản biện & tình huống",
      badge: "TD Tình huống",
      tooltip:
        "Phân tích tình huống mở nhiều góc nhìn, dự đoán hệ quả hành vi và lập luận lựa chọn cách ứng xử văn minh.",
      competencyLabel: "Tư duy phản biện và giải quyết tình huống thực tế",
      coreStrategies: [
        "Tại Khám phá: đưa tình huống có mâu thuẫn nhẹ/nhiều góc nhìn để HS tranh luận lịch sự ('Nếu là nhân vật A, em chọn cách nào và vì sao?').",
        "Tại Luyện tập: tổ chức phân tích hệ quả ('Nếu làm cách 1 thì chuyện gì xảy ra? Cách 2 thì sao?') thay vì chỉ hỏi Đúng/Sai máy móc.",
        "Tại Vận dụng: HS tự lập cam kết hoặc kế hoạch hành động cụ thể, có tiêu chí tự đánh giá khả thi trong tuần.",
      ],
      gradeBandGuidance: (g) =>
        g <= 2
          ? "Lớp 1–2: tình huống gần gũi trong gia đình/lớp học với 2 phương án chọn rõ ràng và giải thích ngắn gọn bằng lời."
          : "Lớp 3–5: tình huống mở nhiều sắc thái, khuyến khích đặt mình vào vị trí người khác, dự đoán hệ quả và bảo vệ quan điểm có lí lẽ.",
      auditPatterns: [
        /vì sao|tại sao|nếu em là|tình huống|hệ quả|lựa chọn|phương án|bày tỏ ý kiến|giải thích|xử lí/i,
      ],
      auditHint:
        "Bổ sung phân tích tình huống mở (dự đoán hệ quả, giải thích lí do chọn cách ứng xử) vào cặp hoạt động GV–HS.",
    };
  }

  if (/tin học|công nghệ/i.test(s)) {
    return {
      key: "tech-cs",
      toggleLabel: "Tích hợp tư duy máy tính & thiết kế",
      badge: "TD Thiết kế",
      tooltip:
        "Rèn phân rã quy trình từng bước, phát hiện – sửa lỗi thao tác (debug) và tối ưu hóa sản phẩm thực hành.",
      competencyLabel: "Tư duy máy tính và tư duy thiết kế quy trình",
      coreStrategies: [
        "Tại Khám phá: hướng dẫn HS phân rã nhiệm vụ/sản phẩm thành các bước tuần tự rõ ràng, so sánh vật liệu/công cụ hoặc dự đoán kết quả trước khi thực hiện.",
        "Tại Luyện tập: cài 1 tình huống phát hiện và sửa lỗi quy trình/thao tác sai thường gặp để HS tự chẩn đoán nguyên nhân và khắc phục.",
        "Tại Vận dụng: khuyến khích cải tiến 1 chi tiết nhỏ trên sản phẩm/tệp tin theo nhu cầu thực tế và giải thích lí do chọn cách làm.",
      ],
      gradeBandGuidance: () =>
        "Lớp 3–5: rèn tư duy từng bước (tuần tự), kiểm tra – phát hiện – sửa lỗi thao tác và đánh giá sản phẩm theo tiêu chí quan sát được.",
      auditPatterns: [
        /quy trình|từng bước|lỗi|khắc phục|sửa lỗi|vì sao|so sánh|cải tiến|tối ưu|dự đoán|giải thích/i,
      ],
      auditHint:
        "Bổ sung bước phân rã quy trình, phát hiện/sửa lỗi thao tác hoặc giải thích lựa chọn thiết kế trong hoạt động thực hành.",
    };
  }

  return {
    key: "creative-arts-lang",
    toggleLabel: subject
      ? `Tích hợp phát triển tư duy sáng tạo (${subject})`
      : "Tích hợp phát triển tư duy theo đặc thù môn",
    badge: "TD Sáng tạo",
    tooltip:
      "Khơi gợi tư duy cảm thụ, tìm cách biểu đạt linh hoạt, nhận xét chéo có lí do cụ thể và vận dụng sáng tạo theo đúng đặc thù môn học.",
    competencyLabel: `Tư duy sáng tạo và vận dụng linh hoạt môn ${subject || "học"}`,
    coreStrategies: [
      "Tại Khám phá: đặt câu hỏi quan sát/cảm thụ gợi mở để HS tự nhận xét điểm đặc sắc (nhịp điệu, màu sắc, động tác, mẫu câu...) thay vì chỉ lặp lại máy móc.",
      "Tại Luyện tập: cho HS không gian lựa chọn/biến thể nhỏ trong khuôn khổ bài học và nhận xét sản phẩm của bạn kèm ít nhất 1 lí do cụ thể.",
      "Tại Vận dụng: tạo tình huống ứng dụng sáng tạo ngắn gắn với đời sống/nhóm lớp trong đúng thời lượng 3–5 phút cuối tiết.",
    ],
    gradeBandGuidance: (g) =>
      g <= 2
        ? "Lớp 1–2: gợi mở cảm nhận bằng câu hỏi ngắn, khuyến khích chọn 1 điểm sáng tạo nhỏ (nhịp gõ, màu vẽ, câu chào, biến thể vận động) phù hợp lứa tuổi."
        : "Lớp 3–5: khuyến khích chủ động đề xuất cách thể hiện/phối hợp nhóm, giải thích ý tưởng và góp ý xây dựng cho bạn theo tiêu chí rõ ràng.",
    auditPatterns: [
      /vì sao|ý tưởng|sáng tạo|cảm nhận|nhận xét|so sánh|biến thể|lựa chọn|giải thích|cách thể hiện/i,
    ],
    auditHint:
      "Bổ sung câu hỏi gợi mở cảm thụ/ý tưởng, nhiệm vụ biểu đạt linh hoạt hoặc nhận xét có lí do cụ thể vào bảng GV–HS.",
  };
}

export function buildThinkingDevelopmentInstruction(input: LessonInput): string {
  if (!input.enableThinkingDevelopment) return "";

  const profile = getThinkingDevelopmentProfile(input.subject);
  const gradeNum = parseGradeNumber(input.grade);
  const isMath = isMathSubjectLabel(input.subject);
  const mathFocus = isMath ? normalizeMathThinkingFocus(input.mathThinkingFocus) : "auto";
  const mathFocusOption = MATH_THINKING_FOCUS_OPTIONS.find((item) => item.id === mathFocus);

  return `
TÍCH HỢP PHÁT TRIỂN TƯ DUY ĐẶC THÙ MÔN HỌC (${profile.competencyLabel.toUpperCase()}):
Người dùng đã BẬT chế độ tích hợp phát triển tư duy cho môn ${input.subject || "Tiểu học"} (${input.grade || "Tiểu học"}).
Nguyên tắc cốt lõi: KHÔNG viết khẩu hiệu chung chung, KHÔNG tạo mục/bảng lạ ngoài mẫu Công văn 2345, KHÔNG làm vượt quỹ thời gian ${input.duration || 35} phút/tiết. Tư duy phải thể hiện thực chất trong lời hỏi của GV và phản hồi/lập luận dự kiến của HS:
1. Mục I.3 (Năng lực đặc thù môn học -> specificCompetencies): chọn các năng lực thành phần khác nhau theo CT GDPT 2018 của đúng môn, phù hợp nhiệm vụ bài học (ví dụ môn Toán: Tư duy và lập luận toán học, Giao tiếp toán học, Giải quyết vấn đề toán học).
Mỗi thành phần đúng một phần tử, một dòng "Tên năng lực: biểu hiện đo được". Tích hợp 1–2 biểu hiện về ${profile.competencyLabel} vào dòng phù hợp. Nếu nhãn đã có, gộp các biểu hiện vào dòng đó. Tuyệt đối không lặp nhãn, kể cả khi thêm tiền tố "Năng lực". Kiểm tra lại toàn mục trước khi trả kết quả.
2. Chiến lược cài điểm chạm tư duy trong Mục III (Tiến trình 4 hoạt động):
${profile.coreStrategies.map((line) => `   - ${line}`).join("\n")}
${isMath && mathFocusOption ? `3. Trọng tâm tư duy Toán học GV đã chọn (${mathFocusOption.label}):\n   - ${mathFocusOption.promptRule}` : ""}
4. Phân tầng vừa sức khối lớp:
   - ${profile.gradeBandGuidance(gradeNum)}
5. Trong cặp teacherActions/studentActions: ghi rõ câu hỏi mở của GV (VD: "Vì sao...?", "Còn cách nào khác?", "Theo em bạn đúng hay sai?") và câu trả lời/lập luận dự kiến cụ thể của HS.`;
}

export function auditThinkingDevelopment(lesson: LessonPlan, input: LessonInput): string[] {
  if (!input.enableThinkingDevelopment) return [];
  const profile = getThinkingDevelopmentProfile(input.subject);
  const periods = lesson.periodPlans?.length ? lesson.periodPlans : [{ periodNumber: 1, activities: lesson.activities }];
  const allActivities = periods.flatMap((p) => p.activities || []);
  const combinedScript = allActivities
    .flatMap((a) => [
      a.title || "",
      a.objective || "",
      ...(a.teacherActions || []),
      ...(a.studentActions || []),
      a.expectedAnswer || "",
    ])
    .join(" ");

  const hasThinkingSignal = profile.auditPatterns.some((pattern) => pattern.test(combinedScript));
  if (!hasThinkingSignal) {
    return [
      `Chế độ ${profile.toggleLabel} đang bật nhưng tiến trình GV–HS chưa rõ hoạt động kích hoạt tư duy. ${profile.auditHint}`,
    ];
  }
  return [];
}
