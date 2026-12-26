import type { LessonPlan, PedagogyAudit } from "@/types/lesson";

export const SAMPLE_DEMO_LESSON: LessonPlan = {
  generalInfo: {
    subject: "Toán",
    grade: "Lớp 4",
    lessonTitle: "Bài 54. Phân số và phép chia số tự nhiên",
    book: "Bộ sách Thống nhất",
    periods: 1,
    duration: 35,
  },
  outcomes: {
    knowledgeAndSkills: [
      "Nhận biết được thương của phép chia một số tự nhiên cho một số tự nhiên (khác 0) có thể viết thành một phân số, tử số là số bị chia và mẫu số là số chia.",
      "Viết được thương của phép chia số tự nhiên dưới dạng phân số và viết được mỗi số tự nhiên dưới dạng phân số có mẫu số bằng 1.",
      "Vận dụng kiến thức về phân số và phép chia số tự nhiên để giải quyết các bài toán chia đều trong thực tế.",
    ],
    generalCompetencies: [
      "Năng lực tự chủ và tự học: Chủ động quan sát mô hình chia bánh, nêu nhận xét và tự hoàn thành bài tập vào bảng con, vở.",
      "Năng lực giao tiếp và hợp tác: Trao đổi theo cặp đôi, trình bày rõ ràng cách viết thương phép chia dưới dạng phân số trước lớp.",
    ],
    specificCompetencies: [
      "Năng lực tư duy và lập luận toán học: Khái quát hóa từ ví dụ chia đều các chiếc bánh thành quy tắc viết thương phép chia số tự nhiên dưới dạng phân số.",
      "Năng lực giải quyết vấn đề toán học: Giải quyết đúng tình huống chia đều đồ vật, bánh, quả trong thực tế gắn với phân số.",
    ],
    qualities: [
      "Chăm chỉ: Tích cực thực hành luyện tập, hoàn thành đầy đủ các ý trong bài học.",
      "Trung thực và trách nhiệm: Tự kiểm tra kết quả bài làm và chia sẻ công bằng khi hoạt động nhóm.",
    ],
  },
  materials: {
    teacher: [
      "SGK Toán 4 Tập hai (trang 52–53), SGV Toán 4",
      "Tranh minh họa tình huống chia bánh, hình tròn chia phần bằng nhau",
      "Phiếu bài tập nhóm và bảng phụ",
    ],
    students: [
      "SGK Toán 4 Tập hai, vở ghi, bảng con, phấn",
      "Các hình tròn bằng giấy (mô hình chiếc bánh) và kéo thủ công",
    ],
  },
  activities: [
    {
      id: "demo-p1-warmup",
      phase: "Khởi động",
      title: "Trò chơi “Chia quà công bằng”",
      objective: "Ôn lại phép chia hết và khái niệm phân số đã học, tạo tình huống có vấn đề dẫn vào bài mới.",
      durationMinutes: 5,
      organization: "whole_class",
      teacherActions: [
        "- GV chiếu 2 tình huống lên màn hình và tổ chức trò chơi nhanh trên bảng con:\n+ Tình huống 1: Có 8 chiếc bánh chia đều cho 4 bạn. Mỗi bạn được mấy chiếc bánh?\n+ Tình huống 2: Có 3 chiếc bánh chia đều cho 4 bạn. Mỗi bạn được mấy phần của chiếc bánh?",
        "- GV nhận xét bài làm bảng con của HS và dẫn dắt: “Với phép chia \\(8 : 4 = 2\\) ta tìm được ngay thương là số tự nhiên. Vậy còn \\(3 : 4\\) thì viết kết quả như thế nào? Chúng ta cùng tìm hiểu Bài 54: Phân số và phép chia số tự nhiên.”",
      ],
      studentActions: [
        "- HS suy nghĩ và viết nhanh phép tính vào bảng con:\n+ Tình huống 1: \\(8 : 4 = 2\\) (chiếc bánh).\n+ Tình huống 2: HS nêu băn khoăn vì 3 không chia hết cho 4, cần chia nhỏ từng chiếc bánh.",
        "- HS lắng nghe, mở SGK Toán 4 Tập hai trang 52 và ghi tên bài vào vở.",
      ],
      learningProducts: ["Phép tính \\(8 : 4 = 2\\) trên bảng con và câu hỏi khám phá cho phép chia \\(3 : 4\\)."],
      successCriteria: ["Tính đúng phép chia hết và nêu được thắc mắc khi số bị chia nhỏ hơn số chia."],
    },
    {
      id: "demo-p1-explore",
      phase: "Khám phá",
      title: "Hình thành cách viết thương của phép chia số tự nhiên dưới dạng phân số",
      objective: "HS tự thao tác chia mô hình 3 hình tròn cho 4 phần bằng nhau và rút ra quy tắc viết thương phép chia số tự nhiên dưới dạng phân số.",
      durationMinutes: 13,
      organization: "pair",
      teacherActions: [
        "- GV giao nhiệm vụ cặp đôi sử dụng 3 hình tròn bằng giấy tượng trưng cho 3 chiếc bánh chia đều cho 4 bạn:\n+ Làm thế nào để chia đều 3 chiếc bánh cho 4 bạn? Nếu chia mỗi chiếc bánh thành 4 phần bằng nhau thì mỗi bạn nhận được mấy phần của mỗi chiếc bánh?",
        "- GV chiếu hình minh họa trực quan 3 chiếc bánh đều được chia làm 4 phần bằng nhau, mời 2 cặp trình bày:\n+ Sau khi lấy 1 phần ở mỗi chiếc bánh, mỗi bạn có tất cả bao nhiêu phần của một chiếc bánh? Ta viết phân số đó như thế nào?",
        "- GV ghi bảng \\(3 : 4 = \\frac{3}{4}\\), nêu thêm ví dụ \\(5 : 4 = \\frac{5}{4}\\), \\(8 : 4 = \\frac{8}{4} = 2\\) và hỏi:\n+ Em có nhận xét gì về mối quan hệ giữa tử số, mẫu số của phân số với số bị chia và số chia trong phép chia?",
        "- GV nhận xét, chốt kiến thức trọng tâm: “Thương của phép chia một số tự nhiên cho một số tự nhiên (khác 0) có thể viết thành một phân số, tử số là số bị chia và mẫu số là số chia. Ví dụ: \\(3 : 4 = \\frac{3}{4}\\); \\(8 : 4 = \\frac{8}{4} = 2\\).”",
      ],
      studentActions: [
        "- HS thao tác trên 3 hình tròn giấy theo cặp đôi, gấp mỗi hình tròn thành 4 phần bằng nhau:\n+ Chia mỗi chiếc bánh thành 4 phần bằng nhau, mỗi bạn nhận \\(\\frac{1}{4}\\) chiếc bánh ở mỗi chiếc.",
        "- Đại diện 2 cặp trình bày trước lớp, các cặp khác đối chiếu:\n+ Mỗi bạn nhận được 3 phần như thế, tức là \\(\\frac{3}{4}\\) chiếc bánh. Vậy \\(3 : 4 = \\frac{3}{4}\\).",
        "- HS quan sát các ví dụ trên bảng và rút ra nhận xét:\n+ Tử số chính là số bị chia, mẫu số chính là số chia (khác 0).",
        "- HS lắng nghe, nhắc lại nhận xét trong khung ghi nhớ SGK và ghi ví dụ vào vở.",
      ],
      learningProducts: ["Mô hình chia bánh của cặp đôi và quy tắc viết thương phép chia dưới dạng phân số."],
      successCriteria: ["Giải thích đúng vì sao \\(3 : 4 = \\frac{3}{4}\\) và phát biểu đúng vị trí tử số, mẫu số."],
      supportForStudentsNeedingHelp: [
        "GV dùng trực tiếp 3 hình tròn đã kẻ sẵn 4 phần bằng nhau để HS đếm số phần \\(\\frac{1}{4}\\) mỗi bạn nhận được.",
      ],
      extensionForEarlyFinishers: [
        "HS viết thêm 2 phép chia có thương là phân số lớn hơn 1 và 1 phép chia có thương là số tự nhiên.",
      ],
    },
    {
      id: "demo-p1-practice",
      phase: "Luyện tập",
      title: "Thực hành viết thương dưới dạng phân số và viết số tự nhiên dưới dạng phân số",
      objective: "HS viết thành thạo thương của phép chia dưới dạng phân số và biểu diễn số tự nhiên dưới dạng phân số có mẫu số bằng 1.",
      durationMinutes: 12,
      organization: "individual",
      teacherActions: [
        "- GV hướng dẫn Bài 1 (SGK tr. 53): Viết thương của mỗi phép chia sau dưới dạng phân số: \\(7 : 9\\); \\(5 : 8\\); \\(6 : 19\\); \\(1 : 3\\). Yêu cầu HS làm cá nhân vào vở và 2 HS làm bảng phụ.",
        "- GV hướng dẫn Bài 2 (SGK tr. 53): Viết theo mẫu \\(24 : 8 = \\frac{24}{8} = 3\\) với các phép tính \\(36 : 9\\); \\(88 : 11\\); \\(0 : 5\\); \\(7 : 7\\). Hỏi:\n+ Với phép chia \\(0 : 5\\), tử số và kết quả bằng bao nhiêu?",
        "- GV tổ chức chữa bài, nhấn mạnh lưu ý tránh lỗi đặt ngược tử số và mẫu số, và chốt cách viết mọi số tự nhiên thành phân số có mẫu số là 1 (ví dụ \\(5 = \\frac{5}{1}\\)).",
      ],
      studentActions: [
        "- HS làm cá nhân vào vở và đối chiếu với bài trên bảng phụ:\n+ \\(7 : 9 = \\frac{7}{9}\\); \\(5 : 8 = \\frac{5}{8}\\); \\(6 : 19 = \\frac{6}{19}\\); \\(1 : 3 = \\frac{1}{3}\\).",
        "- HS hoàn thành Bài 2 và trả lời:\n+ \\(36 : 9 = \\frac{36}{9} = 4\\); \\(88 : 11 = \\frac{88}{11} = 8\\); \\(0 : 5 = \\frac{0}{5} = 0\\); \\(7 : 7 = \\frac{7}{7} = 1\\).",
        "- HS đổi vở kiểm tra chéo theo cặp, tự sửa nếu viết nhầm vị trí tử số – mẫu số.",
      ],
      learningProducts: ["Bài làm hoàn chỉnh Bài 1 và Bài 2 trong vở Toán."],
      successCriteria: ["Viết đúng tử số là số bị chia, mẫu số là số chia và tính đúng thương nguyên khi chia hết."],
      supportForStudentsNeedingHelp: [
        "Gợi ý HS gạch chân số đứng trước dấu chia đưa lên trên gạch ngang (tử số), số đứng sau dấu chia đặt xuống dưới (mẫu số).",
      ],
      extensionForEarlyFinishers: [
        "Tìm 2 cách viết khác nhau của số 4 dưới dạng phân số (ví dụ \\(\\frac{4}{1}\\), \\(\\frac{8}{2}\\)).",
      ],
    },
    {
      id: "demo-p1-apply",
      phase: "Vận dụng",
      title: "Giải quyết tình huống chia nước cam trong buổi liên hoan lớp",
      objective: "Vận dụng cách viết thương phép chia dưới dạng phân số vào tình huống đời sống gần gũi.",
      durationMinutes: 5,
      organization: "whole_class",
      teacherActions: [
        "- GV nêu tình huống thực tế: “Trong buổi liên hoan lớp 4A, cô giáo rót đều 2 lít nước cam vào 5 chiếc cốc giống nhau. Hỏi mỗi cốc có mấy phần lít nước cam?”",
        "- GV nhận xét câu trả lời, tuyên dương HS nắm chắc bài và dặn chuẩn bị tiết 2 Luyện tập.",
      ],
      studentActions: [
        "- HS suy nghĩ nhanh và trả lời trước lớp: “Ta thực hiện phép chia \\(2 : 5 = \\frac{2}{5}\\). Vậy mỗi cốc có \\(\\frac{2}{5}\\) lít nước cam.”",
        "- HS lắng nghe nhận xét của GV và ghi nhớ bài học.",
      ],
      learningProducts: ["Câu trả lời miệng đúng phép tính \\(2 : 5 = \\frac{2}{5}\\) lít nước cam."],
      successCriteria: ["Nêu đúng phép chia và đọc đúng phân số kèm đơn vị lít."],
    },
  ],
  assessment: {
    criteria: [
      "Viết đúng thương của phép chia số tự nhiên dưới dạng phân số",
      "Giải thích được tử số là số bị chia và mẫu số là số chia (khác 0)",
    ],
    evidence: [
      "Mô hình chia 3 hình tròn giấy theo cặp đôi",
      "Bài làm cá nhân Bài 1, Bài 2 trong vở và bảng con",
    ],
    comments: [
      "Nhận xét trực tiếp thao tác cặp đôi và đổi vở kiểm tra chéo cuối pha Luyện tập.",
    ],
  },
  adjustments: {
    suitablePoints: ["Tình huống chia bánh trực quan giúp HS tự phát hiện mối liên hệ giữa phép chia và phân số."],
    pointsToAdjust: ["Điều chỉnh tốc độ thao tác chia hình tròn giấy phù hợp thực tế lớp học."],
    nextLessonDirection: ["Chuẩn bị các bài tập củng cố viết số tự nhiên thành phân số ở Tiết 2."],
  },
  contextFit: {
    notes: ["Bám sát SGK Toán 4 Tập hai (KNTT) trang 52–53 và định hướng SGV Toán 4."],
  },
  meta: {
    style: "Dạy thật trên lớp",
    modelUsed: "Mẫu tham khảo EduPlan AI",
    createdAt: "2026-12-22T00:00:00.000Z",
    plan: "plus",
  },
};

export const SAMPLE_DEMO_AUDIT: PedagogyAudit = {
  subject: "Toán",
  grade: "Lớp 4",
  status: "passed",
  repairApplied: false,
  checkedAt: "2026-12-22T00:00:00.000Z",
  issues: [],
  checks: [
    "Đủ 4 mục cấu trúc Kế hoạch bài dạy theo Công văn 2345/BGDĐT-GDTH",
    "Đủ 4 pha dạy học: Khởi động (5') → Khám phá (13') → Luyện tập (12') → Vận dụng (5') = 35/35 phút",
    "Kịch bản đối thoại 1:1 giữa Hoạt động của GV và Hoạt động của HS, có công thức toán chuẩn",
    "Bám sát ngữ liệu SGK Toán 4 Tập hai (trang 52–53) và định hướng SGV Toán 4",
    "Có phương án hỗ trợ HS cần giúp đỡ và mở rộng cho HS hoàn thành sớm ở pha trọng tâm",
  ],
};
