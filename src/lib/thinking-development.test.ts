import { describe, expect, it } from "vitest";
import {
  MATH_THINKING_FOCUS_OPTIONS,
  auditThinkingDevelopment,
  buildThinkingDevelopmentInstruction,
  getThinkingDevelopmentProfile,
  isMathSubjectLabel,
} from "@/lib/thinking-development";
import { defaultLessonInput } from "@/lib/defaults";
import { pedagogyProfileGuidance } from "@/lib/subject-prompts";
import type { LessonInput, LessonPlan } from "@/types/lesson";

const ALL_13_SUBJECTS = [
  "Toán",
  "Tiếng Việt",
  "Tự nhiên và Xã hội",
  "Khoa học",
  "Lịch sử và Địa lí",
  "Đạo đức",
  "Tin học",
  "Công nghệ",
  "Âm nhạc",
  "Mĩ thuật",
  "Giáo dục thể chất",
  "Hoạt động trải nghiệm",
  "Tiếng Anh",
];

function makeInput(overrides: Partial<LessonInput>): LessonInput {
  return {
    ...defaultLessonInput,
    subject: "Toán",
    grade: "Lớp 4",
    lessonTitle: "Bài 12: Tính chất kết hợp của phép cộng",
    enableThinkingDevelopment: true,
    mathThinkingFocus: "auto",
    ...overrides,
  };
}

describe("thinking-development (Method 2: All 13 subjects + Math focus specialization)", () => {
  it("provides distinct, pedagogically accurate thinking profiles for all 13 primary subjects", () => {
    for (const subject of ALL_13_SUBJECTS) {
      const profile = getThinkingDevelopmentProfile(subject);
      expect(profile.toggleLabel.length).toBeGreaterThan(10);
      expect(profile.coreStrategies.length).toBeGreaterThanOrEqual(3);
      expect(profile.auditPatterns.length).toBeGreaterThanOrEqual(1);
    }

    expect(isMathSubjectLabel("Toán")).toBe(true);
    expect(isMathSubjectLabel("Tiếng Việt")).toBe(false);
    expect(getThinkingDevelopmentProfile("Toán").toggleLabel).toContain("Toán học");
    expect(getThinkingDevelopmentProfile("Tiếng Việt").toggleLabel).toContain("ngôn ngữ");
    expect(getThinkingDevelopmentProfile("Khoa học").toggleLabel).toContain("khoa học");
    expect(getThinkingDevelopmentProfile("Đạo đức").toggleLabel).toContain("tình huống");
    expect(getThinkingDevelopmentProfile("Tin học").toggleLabel).toContain("máy tính");
  });

  it("generates empty instruction when toggle is off and specialized prompts for all 5 Math focus modes when on", () => {
    expect(
      buildThinkingDevelopmentInstruction(makeInput({ enableThinkingDevelopment: false })),
    ).toBe("");

    for (const option of MATH_THINKING_FOCUS_OPTIONS) {
      const prompt = buildThinkingDevelopmentInstruction(
        makeInput({ subject: "Toán", grade: "Lớp 4", mathThinkingFocus: option.id }),
      );
      expect(prompt).toContain("TÍCH HỢP PHÁT TRIỂN TƯ DUY ĐẶC THÙ MÔN HỌC");
      expect(prompt).toContain(option.label);
      expect(prompt).toContain("Lớp 4–5");
    }

    const grade1Prompt = buildThinkingDevelopmentInstruction(
      makeInput({ subject: "Toán", grade: "Lớp 1", mathThinkingFocus: "cpa" }),
    );
    expect(grade1Prompt).toContain("Lớp 1–2");
    expect(grade1Prompt).toContain("CPA");

    // Verify pedagogyProfileGuidance automatically injects thinking block
    const combinedGuidance = pedagogyProfileGuidance(
      makeInput({ subject: "Toán", grade: "Lớp 3", mathThinkingFocus: "error_check" }),
    );
    expect(combinedGuidance).toContain("Phản biện lỗi sai & Kiểm chứng");
  });

  it("audits lessons when thinking toggle is enabled and catches shallow scripts lacking reasoning questions", () => {
    const shallowLesson = {
      generalInfo: { subject: "Toán", grade: "Lớp 3", lessonTitle: "Bài 1", book: "Bộ sách Thống nhất", periods: 1, duration: 35 },
      outcomes: { knowledgeAndSkills: ["Tính đúng"], generalCompetencies: ["Tự học"], specificCompetencies: ["Phát triển tư duy"], qualities: ["Chăm chỉ"] },
      materials: { teacher: ["SGK"], students: ["Vở"] },
      activities: [
        {
          phase: "Khám phá",
          title: "Hình thành phép tính",
          objective: "Biết tính",
          durationMinutes: 15,
          teacherActions: ["GV viết phép tính lên bảng và làm mẫu."],
          studentActions: ["HS chép bài vào vở."],
        },
      ],
    } as LessonPlan;

    const inputOn = makeInput({ subject: "Toán", enableThinkingDevelopment: true });
    expect(auditThinkingDevelopment(shallowLesson, inputOn).length).toBeGreaterThan(0);

    const deepLesson: LessonPlan = {
      ...shallowLesson,
      activities: [
        {
          phase: "Khám phá",
          title: "So sánh cách tính thuận tiện",
          objective: "Lập luận chọn cách tính",
          durationMinutes: 15,
          teacherActions: [
            "GV đặt câu hỏi: Vì sao nhóm hai số tròn chục trước lại tính nhanh hơn? Bạn An tính ra 95 đúng hay sai?",
          ],
          studentActions: [
            "HS giải thích cách làm, so sánh 2 cách tính và thử lại bằng phép trừ ngược để kiểm tra kết quả.",
          ],
        },
      ],
    };
    expect(auditThinkingDevelopment(deepLesson, inputOn)).toEqual([]);
  });
});
