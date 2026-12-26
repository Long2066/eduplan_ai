import { describe, expect, it } from "vitest";
import { activityPhaseKey, canonicalizeOrderedActivityPhases, cleanActorPrefix, normalizeActionActor, pairedActivityActions, requiredActivityPhases, sanitizeMaterials } from "./lesson-format";
import type { LessonActivity } from "@/types/lesson";
import { ensureNonEmptyOutcomes } from "./lesson-format";

it("gộp nhãn theo thứ tự đầu tiên và giữ dòng không nhãn", () => {
  const items = ["- Hợp tác: chia sẻ.", "Dòng riêng", "• HỢP TÁC: lắng nghe.", "Hợp tác: chia sẻ."];
  const outcomes = ensureNonEmptyOutcomes({
    generalCompetencies: items, specificCompetencies: items, qualities: items,
  });
  for (const list of [outcomes.generalCompetencies, outcomes.specificCompetencies, outcomes.qualities]) {
    expect(list).toEqual(["Hợp tác: chia sẻ; lắng nghe.", "Dòng riêng"]);
  }
  expect(ensureNonEmptyOutcomes({}, "Phép cộng").specificCompetencies.join(" ")).not.toContain("ngôn ngữ");
});

function activity(phase: string, title: string): LessonActivity {
  return {
    phase,
    title,
    objective: "Hoàn thành nhiệm vụ.",
    teacherActions: ["GV giao nhiệm vụ."],
    studentActions: ["HS thực hiện nhiệm vụ."],
  };
}

describe("activity phase resolution", () => {
  it("prioritizes the explicit phase over phase words in the lesson title", () => {
    expect(activityPhaseKey(activity("Luyện tập", "Cùng khám phá trường học"))).toBe("Luyện tập");
    expect(activityPhaseKey(activity("Vận dụng", "Thực hành khám phá trường em"))).toBe("Vận dụng");
  });

  it("falls back to the title only when the explicit phase is missing", () => {
    expect(activityPhaseKey(activity("", "Khám phá các khu vực trong trường"))).toBe("Khám phá");
  });

  it("canonically relabels an already ordered four-activity period without changing content", () => {
    const activities = [
      activity("Mở đầu", "Trò chơi trường em"),
      activity("Hoạt động 2", "Cùng khám phá trường học"),
      activity("Hoạt động 3", "Luyện tập với sơ đồ trường"),
      activity("Hoạt động 4", "Vận dụng điều đã học"),
    ];

    const repaired = canonicalizeOrderedActivityPhases(activities);

    expect(repaired.map((item) => item.phase)).toEqual([...requiredActivityPhases]);
    expect(repaired.map((item) => item.title)).toEqual(activities.map((item) => item.title));
  });
});

describe("materials sanitization", () => {
  it("strips pseudo-instructions, contingency plans, and action details from verbose materials", () => {
    const rawTeacher = [
      "- Máy tính giáo viên kết nối TV và Wifi của lớp học trường thành phố; mở slide câu hỏi, hình ảnh/sơ đồ tủ lạnh và video ngắn về cách sắp xếp thực phẩm trong tủ lạnh.",
      "- Phương án thay thế khi mất mạng: slide/tệp hình ảnh đã tải sẵn trên máy tính giáo viên hoặc tranh in hình tủ lạnh, thực phẩm và tình huống sử dụng tủ lạnh an toàn.",
      "- Slide khởi động mô phỏng tủ lạnh gia đình ở khu chung cư/nhà phố: GV chiếu hình các loại thực phẩm, mời HS quan sát và chọn ngăn tủ phù hợp.",
      "- Bộ thẻ hình/thẻ từ gồm: khoang cấp đông, khoang làm lạnh, làm đá, bảo quản đông lạnh, bảo quản lạnh và các loại thực phẩm; dùng để GV tổ chức cho HS kéo-thả trên slide hoặc ghép thẻ khi không dùng mạng.",
      "- Phiếu học tập mẫu phân hóa: câu hỏi lựa chọn, nối cột, đánh dấu đúng/sai cho HS cần hỗ trợ; câu hỏi giải thích, đề xuất cách sắp xếp tiết kiệm và an toàn cho HS khá giỏi.",
      "- Bảng phụ hoặc bảng lớp, bút dạ, nam châm/thẻ dán để tổng hợp đáp án và chốt quy tắc sử dụng tủ lạnh.",
    ];

    const rawStudents = [
      "- SGK hoặc bản in các hình/tình huống về tác dụng, khoang tủ lạnh, sắp xếp thực phẩm, dấu hiệu bất thường và an toàn khi sử dụng tủ lạnh.",
      "- Phiếu học tập cá nhân/cặp đôi: quan sát hình GV chiếu trên TV hoặc tranh in thay thế; khoanh/chọn đáp án, nối khoang với vai trò, đánh dấu cách bảo quản đúng hoặc chưa đúng.",
      "- Bộ thẻ thực phẩm và thẻ tên khoang để HS làm việc theo cặp: quan sát slide trên TV, kéo-thả/chọn vị trí trên phiếu hoặc ghép thẻ vào sơ đồ tủ lạnh khi mất mạng.",
      "- Bút chì, bút màu; HS dùng để đánh dấu thực phẩm cần cấp đông/làm lạnh và ghi một lời nhắc an toàn.",
      "- Nhiệm vụ trao đổi cặp đôi: quan sát hình/video ngắn do GV chiếu bằng máy tính kết nối TV, trả lời ngắn phù hợp và cách xử lí khi tủ lạnh bất thường; dùng tranh in nếu Wifi không ổn định.",
      "- Nhiệm vụ vận dụng tại gia đình thành thị: quan sát tủ lạnh gia đình (nếu được cho phép), chia sẻ với người thân cách sắp xếp, bọc đựng thực phẩm và báo ngu có dấu hiệu bất thường.",
    ];

    const cleaned = sanitizeMaterials({ teacher: rawTeacher, students: rawStudents });

    // Should drop "Phương án thay thế", "Nhiệm vụ trao đổi", "Nhiệm vụ vận dụng"
    expect(cleaned.teacher.some((t: string) => t.includes("Phương án thay thế"))).toBe(false);
    expect(cleaned.students.some((s: string) => s.includes("Nhiệm vụ trao đổi"))).toBe(false);
    expect(cleaned.students.some((s: string) => s.includes("Nhiệm vụ vận dụng"))).toBe(false);

    // Should strip trailing action clauses
    expect(cleaned.teacher.some((t: string) => t.includes("mở slide câu hỏi"))).toBe(false);
    expect(cleaned.teacher.some((t: string) => t.includes("dùng để GV tổ chức"))).toBe(false);
    expect(cleaned.teacher.some((t: string) => t.includes("để tổng hợp đáp án"))).toBe(false);
    expect(cleaned.students.some((s: string) => s.includes("HS dùng để đánh dấu"))).toBe(false);

    // Should retain clean items
    expect(cleaned.teacher.some((t: string) => t.includes("Máy tính, ti vi / màn chiếu"))).toBe(true);
    expect(cleaned.students.some((s: string) => s.includes("Bút chì, bút màu"))).toBe(true);
    expect(cleaned.students.some((s: string) => s.includes("Phiếu học tập"))).toBe(true);
  });
});

describe("cleanActorPrefix & pairedActivityActions", () => {
  it("cleans messy actor prefixes without duplicates", () => {
    expect(cleanActorPrefix("- GV + GV hỏi:")).toBe("hỏi:");
    expect(cleanActorPrefix("+ GV: Quan sát tranh")).toBe("Quan sát tranh");
    expect(cleanActorPrefix('GV "GV nhận xét câu trả lời"')).toBe("nhận xét câu trả lời");
    expect(cleanActorPrefix("- HS + HS trả lời: 8 x 3 = 24")).toBe("trả lời: 8 x 3 = 24");
    expect(cleanActorPrefix("+ HS: Thưa cô bằng 24")).toBe("Thưa cô bằng 24");
  });

  it("generates pedagogically meaningful student actions on dialogue mismatch without generic placeholder", () => {
    const act: LessonActivity = {
      phase: "Khám phá",
      title: "Hình thành bảng nhân 8",
      objective: "Nhận biết bảng nhân 8",
      teacherActions: [
        "GV gắn 1 tấm bìa có 8 chấm tròn lên bảng, hỏi: Có mấy chấm tròn?",
        "GV gắn thêm tấm bìa thứ 2, hỏi: 8 chấm tròn lấy 2 lần bằng mấy?",
        "GV yêu cầu HS nêu phép nhân tương ứng.",
      ],
      studentActions: [
        "HS quan sát và trả lời: Có 8 chấm tròn.",
      ],
    };

    const paired = pairedActivityActions(act);
    expect(paired.length).toBe(3);
    for (const step of paired) {
      expect(step.student).not.toMatch(/bước \d+ của hoạt động/i);
      expect(step.teacher).toBeTruthy();
      expect(step.student).toBeTruthy();
    }
  });

  it("preserves exact 1:1 row alignment when array items contain internal newlines instead of shifting rows", () => {
    const act: LessonActivity = {
      phase: "Khám phá",
      title: "Quan sát tranh Hình 1-4",
      objective: "Nêu nguyên nhân gây cháy.",
      teacherActions: [
        "- GV chiếu Hình 1, 2, 3, 4.\n+ Quan sát Hình 1, em thấy nguy cơ gì?\n+ Vì sao đặt xăng gần bếp dễ cháy?",
        "- GV chốt kiến thức về các nguyên nhân gây cháy.",
      ],
      studentActions: [
        "- HS quan sát tranh và thảo luận.\n+ Hình 1 có rèm gần bếp lửa; xăng dễ bén lửa.",
        "- HS lắng nghe và nhắc lại kết luận.",
      ],
    };

    const paired = pairedActivityActions(act);
    expect(paired).toHaveLength(2);
    expect(paired[0].teacher).toContain("Hình 1, 2, 3, 4");
    expect(paired[0].student).toContain("rèm gần bếp lửa");
    expect(paired[1].teacher).toContain("chốt kiến thức");
    expect(paired[1].student).toContain("nhắc lại kết luận");
  });

  it("formats direct spoken teacher questions naturally instead of awkward GV prefix", () => {
    expect(normalizeActionActor("+ Trong phép tính 10 + ? = 14, số 10 gọi là gì?", "GV", "")).toBe(
      "GV hỏi: Trong phép tính 10 + ? = 14, số 10 gọi là gì?",
    );
    expect(normalizeActionActor("+ Cô nêu một việc, nếu đúng các em vỗ tay nhé.", "GV", "")).toBe(
      "GV nói: Cô nêu một việc, nếu đúng các em vỗ tay nhé.",
    );
    expect(normalizeActionActor("- GV chiếu tranh lên bảng.", "GV", "")).toBe(
      "GV chiếu tranh lên bảng.",
    );
  });
});
