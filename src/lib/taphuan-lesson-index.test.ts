import { describe, expect, it } from "vitest";
import { taphuanCatalog } from "@/lib/taphuan-catalog";
import {
  findMatchingLessonEntry,
  getBookLessonIndex,
  getLessonById,
  getLessonsForBookKey,
  getLessonsForGradeSubject,
} from "@/lib/taphuan-lesson-index";
import { buildTeacherGuidePromptSection } from "@/lib/teacher-guide-mapping";
import { defaultLessonInput } from "@/lib/defaults";

describe("taphuan-lesson-index", () => {
  it("indexes all 56 elementary textbooks with valid page bounds and high SGV coverage", () => {
    let totalLessons = 0;
    let sgvMatched = 0;

    for (const book of taphuanCatalog) {
      const bookIndex = getBookLessonIndex(book.key);
      expect(bookIndex, `Missing index for ${book.key}`).not.toBeNull();
      expect(bookIndex!.lessons.length, `No lessons indexed for ${book.key}`).toBeGreaterThan(0);

      for (const lesson of bookIndex!.lessons) {
        totalLessons += 1;
        expect(lesson.sgkPages.length).toBeGreaterThan(0);
        for (const p of lesson.sgkPages) {
          expect(p).toBeGreaterThanOrEqual(1);
          expect(p).toBeLessThanOrEqual(bookIndex!.sgkTotalPages);
        }
        expect(lesson.defaultPeriods).toBeGreaterThanOrEqual(1);
        if (lesson.sgvPages.length > 0 && bookIndex!.sgvTotalPages) {
          sgvMatched += 1;
          for (const sp of lesson.sgvPages) {
            expect(sp).toBeGreaterThanOrEqual(1);
            expect(sp).toBeLessThanOrEqual(bookIndex!.sgvTotalPages);
          }
        }
      }
    }

    expect(totalLessons).toBeGreaterThan(1200);
    expect(sgvMatched / totalLessons).toBeGreaterThanOrEqual(0.9);
  });

  it("accurately resolves key reference lessons with calibrated SGK & SGV pages", () => {
    const tv1Lessons = getLessonsForBookKey("lop-1-tieng-viet-tap-1");
    const bai31 = tv1Lessons.find((l) => l.lessonNumber === 31);
    expect(bai31).toBeDefined();
    expect(bai31?.title.toLowerCase()).toContain("an");
    expect(bai31?.sgkPages).toEqual([74, 75]);
    expect(bai31?.sgvPages.length).toBeGreaterThan(0);
    expect(bai31?.defaultPeriods).toBe(2);

    const math4Vol2 = getLessonsForBookKey("lop-4-toan-tap-2");
    const bai54 = math4Vol2.find((l) => l.lessonNumber === 54);
    expect(bai54).toBeDefined();
    expect(bai54?.title.toLowerCase()).toContain("phân số");
    expect(bai54?.sgkPages).toEqual([53, 54, 55, 56]);
    expect(bai54?.sgvPages.length).toBeGreaterThan(0);

    const tnxh3 = getLessonsForBookKey("lop-3-tu-nhien-va-xa-hoi");
    const bai2 = tnxh3.find((l) => l.lessonNumber === 2);
    expect(bai2).toBeDefined();
    expect(bai2?.sgkPages).toEqual([12, 13, 14, 15]);
    expect(bai2?.sgvPages.length).toBeGreaterThan(0);
  });

  it("loads combined multi-volume lesson lists and matches lessons by ID or title", () => {
    const grouped = getLessonsForGradeSubject("Lớp 4", "Toán");
    expect(grouped).toHaveLength(2);
    const lessons = grouped.flatMap((g) => g.lessons);
    expect(lessons.length).toBeGreaterThan(60);

    const sample = lessons[10]!;
    expect(getLessonById(sample.id)?.title).toBe(sample.title);

    const byId = findMatchingLessonEntry({
      grade: "Lớp 4",
      subject: "Toán",
      bookVolume: "auto",
      selectedLessonId: sample.id,
      lessonTitle: "",
    });
    expect(byId?.id).toBe(sample.id);

    const byTitle = findMatchingLessonEntry({
      grade: "Lớp 4",
      subject: "Toán",
      bookVolume: "Tập hai",
      lessonTitle: "Bài 54. Phân số và phép chia số tự nhiên",
    });
    expect(Number(byTitle?.lessonNumber)).toBe(54);
    expect(byTitle?.bookKey).toBe("lop-4-toan-tap-2");
  });

  it("injects real extracted SGV context cleanly into buildTeacherGuidePromptSection", () => {
    const disabled = buildTeacherGuidePromptSection({
      ...defaultLessonInput,
      grade: "Lớp 4",
      subject: "Toán",
      useTeacherGuide: false,
      teacherGuideContext: "[SGV Trang 208]\nMục tiêu bài học...",
    });
    expect(disabled).toBe("");

    const enabled = buildTeacherGuidePromptSection({
      ...defaultLessonInput,
      grade: "Lớp 4",
      subject: "Toán",
      useTeacherGuide: true,
      teacherGuideContext: "[SGV Trang 208]\nMục tiêu: Nhận biết thương phép chia số tự nhiên viết dưới dạng phân số.",
    });
    expect(enabled).toContain("NỘI DUNG TRÍCH TỪ CÁC TRANG SÁCH GIÁO VIÊN (SGV) THỰC TẾ");
    expect(enabled).toContain("SGV Trang 208");
  });
});
