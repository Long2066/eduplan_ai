import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LessonShowcaseTicker } from "@/components/lesson-showcase-ticker";
import {
  CURATED_SHOWCASE_LESSONS,
  extractShowcaseLesson,
  mergeShowcaseLessons,
  sanitizeShowcaseText,
} from "@/lib/lesson-showcase";
import { SAMPLE_DEMO_LESSON } from "@/lib/sample-lesson";

describe("lesson-showcase", () => {
  it("strips personal emails, phone numbers, school names, teacher names, and class codes while keeping LaTeX math", () => {
    const dirty =
      "GV cô Nguyễn Thị Lan tại Trường Tiểu học Nguyễn Trãi lớp 4A gửi bài qua lan@school.edu.vn hoặc 0912345678 cho HS làm \\(3 : 4 = \\frac{3}{4}\\).";
    const cleaned = sanitizeShowcaseText(dirty, 240);
    expect(cleaned).not.toContain("Nguyễn Thị Lan");
    expect(cleaned).not.toContain("Nguyễn Trãi");
    expect(cleaned).not.toContain("4A");
    expect(cleaned).not.toContain("lan@school.edu.vn");
    expect(cleaned).not.toContain("0912345678");
    expect(cleaned).toContain("\\(3 : 4 = \\frac{3}{4}\\)");
  });

  it("extracts full A4 LessonPlan excerpt from start through the end of Khám phá", () => {
    const item = extractShowcaseLesson("doc-1234567890", SAMPLE_DEMO_LESSON, "passed");
    expect(item).not.toBeNull();
    expect(item?.subject).toBe("Toán");
    expect(item?.grade).toBe("Lớp 4");
    expect(item?.lesson.outcomes.knowledgeAndSkills.length).toBeGreaterThan(0);
    expect(item?.lesson.materials.teacher.length).toBeGreaterThan(0);
    expect(item?.lesson.activities).toHaveLength(2);
    expect(item?.lesson.activities[0]?.phase).toContain("Khởi động");
    expect(item?.lesson.activities[1]?.phase).toContain("Khám phá");
    expect(item?.source).toBe("community");
  });

  it("rejects rejected lessons or generic titles", () => {
    expect(extractShowcaseLesson("doc-bad", SAMPLE_DEMO_LESSON, "rejected")).toBeNull();
    const generic = {
      ...SAMPLE_DEMO_LESSON,
      generalInfo: { ...SAMPLE_DEMO_LESSON.generalInfo, lessonTitle: "Bài học Toán" },
    };
    expect(extractShowcaseLesson("doc-gen", generic, "passed")).toBeNull();
  });

  it("merges live items with curated fallback while keeping diverse subjects", () => {
    const live = extractShowcaseLesson("doc-live-1", SAMPLE_DEMO_LESSON, "passed")!;
    const merged = mergeShowcaseLessons([live], 5);
    expect(merged).toHaveLength(5);
    expect(merged[0]?.id).toBe(live.id);
    const subjects = new Set(merged.map((m) => m.subject));
    expect(subjects.size).toBe(5);
    expect(CURATED_SHOWCASE_LESSONS.length).toBeGreaterThanOrEqual(5);
  });

  it("renders authentic A4 lesson sheets from document heading through Hoạt động 2 (Khám phá)", () => {
    const html = renderToStaticMarkup(React.createElement(LessonShowcaseTicker));
    expect(html).toContain("a4-page a4-showcase-excerpt");
    expect(html).toContain("KẾ HOẠCH BÀI DẠY");
    expect(html).toContain("I. YÊU CẦU CẦN ĐẠT");
    expect(html).toContain("II. THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU");
    expect(html).toContain("III. TIẾN TRÌNH DẠY HỌC");
    expect(html).toContain("Hoạt động của giáo viên");
    expect(html).toContain("Hoạt động của học sinh");
    expect(html).toContain("Khởi động");
    expect(html).toContain("Khám phá");
  });
});
