import type { LessonInput } from "@/types/lesson";

export type TeacherGuideReference = {
  bookTitle: string;
  lessonTitle: string;
  guidanceNote: string;
};

/**
 * Ánh xạ thông tin bài học SGK sang định hướng Sách giáo viên (SGV) tương ứng.
 */
export function resolveTeacherGuideReference(input: Pick<LessonInput, "subject" | "grade" | "bookVolume" | "lessonTitle">): TeacherGuideReference {
  const volumePart = input.bookVolume && input.bookVolume !== "auto" ? `, ${input.bookVolume}` : "";
  const bookTitle = `SGV ${input.subject} ${input.grade}${volumePart} (Bộ Kết nối tri thức với cuộc sống)`;
  const lessonTitle = input.lessonTitle?.trim() || "Bài học theo trang SGK đã chọn";

  return {
    bookTitle,
    lessonTitle,
    guidanceNote:
      "Bám sát mục tiêu yêu cầu cần đạt, trình tự hoạt động trọng tâm và lưu ý lỗi thường gặp của học sinh trong SGV; không tự ý sáng tạo thêm ngữ liệu ngoài SGK.",
  };
}

/**
 * Tạo đoạn chỉ dẫn phân bổ tiết & bao phủ nội dung SGK theo cấu trúc SGV + PPCT KNTT.
 */
export function buildTeacherGuidePeriodAllocationHint(input: Pick<LessonInput, "subject" | "grade" | "periods" | "duration">): string {
  const subject = (input.subject || "").trim().toLowerCase();
  const periods = Math.max(1, Number(input.periods || 1));
  const gradeNum = parseInt(String(input.grade || "").replace(/\D/g, ""), 10) || 3;

  if (/^(toán|toan)$/.test(subject)) {
    return [
      `[ĐỊNH HƯỚNG PHÂN BỔ TIẾT & BAO PHỦ SGK THEO SGV TOÁN ${gradeNum} KNTT (${periods} tiết, ${input.duration || 35} phút/tiết)]`,
      periods >= 2
        ? `- Với bài Toán ${periods} tiết: chia rạch ròi từng mạch kiến thức đúng theo thứ tự SGK & SGV (ví dụ bài có 2 phần Khám phá như Tìm số hạng trong tổng ở Tiết 1 và Tìm số bị trừ/số trừ ở Tiết 2, hoặc Bảng nhân ở Tiết 1 và Bảng chia ở Tiết 2). TUYỆT ĐỐI KHÔNG dạy trước kiến thức/bài tập của tiết sau ở Tiết 1 và KHÔNG kéo bài đã giải ở Tiết 1 sang lặp lại ở Tiết 2.`
        : `- Bám đúng trình tự SGV Toán: Khởi động (ôn nền, KHÔNG lộ quy tắc/số liệu bài chính) → Khám phá (trực quan → phân tích quan hệ → quy tắc) → Hoạt động/Luyện tập → Vận dụng thực tế.`,
      `- BẮT BUỘC bao phủ 100% từng ý nhỏ (a, b, c...), từng dấu ? cần điền trong bảng (phân biệt rõ cột Mẫu đã điền sẵn với các cột dấu ? cần tính), từng câu trắc nghiệm (A, B, C, D — đối chiếu đúng chữ cái với giá trị tính được) và từng bài toán có lời văn trong SGK. CẤM bỏ sót ý hoặc ghi "các ý còn lại làm tương tự".`,
    ].join("\n");
  }

  if (/tự\s*nhiên\s*và\s*xã\s*hội|tu\s*nhien\s*va\s*xa\s*hoi|tnxh/.test(subject)) {
    return [
      `[ĐỊNH HƯỚNG PHÂN BỔ TIẾT & BAO PHỦ SGK THEO SGV TN&XH ${gradeNum} KNTT (${periods} tiết, ${input.duration || 35} phút/tiết)]`,
      periods >= 2
        ? `- Với bài TN&XH ${periods} tiết: phân bổ đúng theo thứ tự trang SGK & SGV. Tiết 1 hoàn thành mạch đầu (nhận diện, quan sát các hình đầu, nguyên nhân/đặc điểm/thiệt hại, hoạt động thực hành/điều tra phần 1). Tiết 2 hoàn thành mạch sau (quan sát các hình tiếp theo về cách ứng xử/phòng tránh, thực hành đóng vai/xử lí tình huống, vận dụng ở nhà và chốt Khung ghi nhớ Con ong cuối bài). KHÔNG bỏ sót bất kỳ hình đánh số nào (Hình 1..N) và KHÔNG lặp lại cùng một tình huống ở hai pha.`
        : `- Bám đúng mạch SGV TN&XH: Khởi động → Khám phá (quan sát đủ các Hình SGK) → Thực hành/Luyện tập → Vận dụng thực tế + chốt Khung ghi nhớ SGK.`,
      `- Nếu SGK có bảng điều tra/phân loại (như bảng 3 cột kèm dòng mẫu), phải triển khai đầy đủ đúng các cột và dòng mẫu đó trong giáo án.`,
      `- Tổng thời lượng 4 hoạt động của mỗi tiết TN&XH 35 phút nên ở mức 33 phút (dành 2 phút dự phòng chuyển hoạt động, phát/thu đồ dùng).`,
    ].join("\n");
  }

  if (/tiếng\s*việt|tieng\s*viet/.test(subject)) {
    const tvSplit = gradeNum === 1
      ? `- Lớp 1: phân biệt rõ bài Học vần (Tiết 1: nhận biết âm/vần, đánh vần, đọc từ, viết bảng con; Tiết 2: luyện đọc đoạn/câu ứng dụng, viết vở tập viết, nói-nghe), bài Đọc hiểu Tập 2 và bài Ôn tập/Kể chuyện.`
      : periods >= 4
        ? `- Bài Tiếng Việt ${periods} tiết (Lớp ${gradeNum} KNTT): chia rạch ròi theo từng mạch kỹ năng đúng SGV: Tiết 1 Đọc văn bản + giải nghĩa từ (đúng nguyên văn chú thích SGK) + đủ các câu hỏi đọc hiểu (1..N) + luyện đọc lại/học thuộc lòng; Tiết 2 Viết (ôn chữ hoa/tên riêng/câu ứng dụng hoặc nghe-viết chính tả + bài tập chính tả); Tiết 3 Luyện tập / Luyện từ và câu (triển khai ĐỦ mọi bài tập 1, 2, 3... theo tranh/bảng/cột nối SGK); Tiết 4 Luyện viết đoạn / Nói và nghe (đủ bước so sánh mẫu, soạn viết, đọc soát sửa lỗi) + Vận dụng / Đọc mở rộng cuối bài. TUYỆT ĐỐI KHÔNG lấy nhiệm vụ chính của Tiết 4 (như soạn tin nhắn/viết đoạn) đưa lên làm Vận dụng ở Tiết 1 hay Tiết 2.`
        : periods === 3
          ? `- Bài Tiếng Việt 3 tiết (Lớp ${gradeNum} KNTT): Tiết 1–2 Đọc văn bản, giải nghĩa từ đúng SGK, trả lời đủ mọi câu hỏi đọc hiểu và luyện đọc lại/học thuộc lòng (kết hợp phần Luyện tập/Chính tả theo SGK); Tiết 3 Nói và nghe hoặc Luyện viết đoạn + Vận dụng/Đọc mở rộng.`
          : `- Bám đúng mạch kỹ năng của bài Tiếng Việt trong SGK & SGV, triển khai đủ từng câu hỏi và bài tập (a, b, c) của trang SGK.`;

    return [
      `[ĐỊNH HƯỚNG PHÂN BỔ TIẾT & BAO PHỦ SGK THEO SGV TIẾNG VIỆT ${gradeNum} KNTT (${periods} tiết, ${input.duration || 35} phút/tiết)]`,
      tvSplit,
      `- Nguyên văn chú thích từ ngữ SGK (ví dụ nghĩa từ khó), toàn bộ câu hỏi đọc hiểu, mẫu chữ viết hoa, tên riêng, câu ca dao/ứng dụng và đáp án từng bài tập phải khớp 100% SGK, không tự đoán sai nghĩa hoặc lược bớt ý.`,
    ].join("\n");
  }

  return `[ĐỊNH HƯỚNG PHÂN BỔ TIẾT THEO SGV ${input.subject} ${input.grade} (${periods} tiết)]: Phân bổ rõ mạch từng tiết đúng thứ tự SGK/SGV, không dạy trước hoặc lặp lại nội dung giữa các tiết, bao phủ 100% câu hỏi/hình/bài tập trong trang SGK.`;
}

/**
 * Tạo đoạn chỉ dẫn phân vai giữa SGV (chốt mục tiêu & chuẩn kiến thức)
 * và Cấu hình nâng cao của GV (quyết định hình thức tổ chức & phân hóa HS khá/giỏi).
 * Nếu có nội dung SGV trích xuất thực tế (teacherGuideText), đính kèm trực tiếp làm kênh tham chiếu sư phạm.
 */
export function buildTeacherGuidePromptSection(
  input: LessonInput,
  teacherGuideText?: string,
): string {
  if (!input.useTeacherGuide) {
    return "";
  }

  const ref = resolveTeacherGuideReference(input);
  const resolvedSgvText = (teacherGuideText ?? input.teacherGuideContext ?? "").trim();
  const lines = [
    `[THAM KHẢO SÁCH GIÁO VIÊN TỰ ĐỘNG]`,
    `- Tài liệu đối chiếu: ${ref.bookTitle} — Bài: ${ref.lessonTitle}.`,
    `- Vai trò của SGV (Phần CỨNG - không được sai): Chốt đúng Yêu cầu cần đạt, trọng tâm kiến thức, phân bổ nội dung từng tiết, đáp án chuẩn, ngữ liệu chuẩn và lưu ý lỗi sai thường gặp của học sinh trong SGV; tuyệt đối không tự bịa thêm ngữ liệu ngoài SGK và không bỏ sót bất kỳ ý bài tập/câu hỏi/hình ảnh nào trong SGK.`,
    `- Vai trò của Cấu hình nâng cao (Phần MỀM - linh hoạt): Dựa trên yêu cầu riêng của giáo viên và cơ sở vật chất thực tế của lớp để thiết kế hình thức tổ chức sinh động (trò chơi, thảo luận nhóm, câu hỏi mở rộng phân hóa học sinh khá/giỏi) mà không làm sai lệch mục tiêu SGV.`,
    buildTeacherGuidePeriodAllocationHint(input),
  ];

  if (resolvedSgvText) {
    lines.push(
      `[NỘI DUNG TRÍCH TỪ CÁC TRANG SÁCH GIÁO VIÊN (SGV) THỰC TẾ CỦA BÀI HỌC — DÙNG ĐỂ CHỐT MỤC TIÊU, PHÂN BỔ TIẾT, ĐÁP ÁN VÀ LƯU Ý SƯ PHẠM; KHÔNG TỰ ĐƯA CHỮ SGV THÀNH NGỮ LIỆU SGK]`,
      resolvedSgvText.slice(0, 9500),
    );
  }

  return lines.join("\n");
}
