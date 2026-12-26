import rawIndex from "@/lib/taphuan-lesson-index.json";
import { findTaphuanBook, getTaphuanBooksByGradeSubject, type TaphuanTextbook } from "@/lib/taphuan-catalog";
import type { LessonInput } from "@/types/lesson";

export type TaphuanLessonEntry = {
  id: string;
  bookKey: string;
  order: number;
  topic?: string;
  lessonNumber?: number | string;
  title: string;
  defaultPeriods: number;
  sgkPrintedStart: number;
  sgkPrintedEnd: number;
  sgkPages: number[];
  sgvPrintedStart?: number;
  sgvPrintedEnd?: number;
  sgvPages: number[];
};

export type TaphuanBookLessonIndex = {
  bookKey: string;
  title: string;
  sgkTotalPages: number;
  sgkPageOffset: number;
  sgvTitle?: string;
  sgvTotalPages?: number;
  sgvPageOffset?: number;
  lessons: TaphuanLessonEntry[];
};

type TaphuanLessonIndexPayload = {
  generatedAt: string;
  totalBooks: number;
  totalLessons: number;
  books: Record<string, TaphuanBookLessonIndex>;
};

const indexData = rawIndex as unknown as TaphuanLessonIndexPayload;

const lessonByIdMap: Map<string, TaphuanLessonEntry> = new Map();
for (const bookIdx of Object.values(indexData.books || {})) {
  for (const lesson of bookIdx.lessons || []) {
    lessonByIdMap.set(lesson.id, lesson);
  }
}

export function getBookLessonIndex(bookKey: string): TaphuanBookLessonIndex | null {
  if (!bookKey) return null;
  return indexData.books?.[bookKey] || null;
}

export function getLessonsForBookKey(bookKey: string): TaphuanLessonEntry[] {
  return getBookLessonIndex(bookKey)?.lessons || [];
}

export function getLessonById(lessonId?: string): TaphuanLessonEntry | null {
  if (!lessonId) return null;
  return lessonByIdMap.get(lessonId.trim()) || null;
}

export function getLessonsForGradeSubject(
  grade: string,
  subject: string,
  volume?: string,
): Array<{ book: TaphuanTextbook; lessons: TaphuanLessonEntry[] }> {
  if (!grade || !subject) return [];
  const books = getTaphuanBooksByGradeSubject(grade, subject);
  if (!books.length) return [];

  if (volume && volume !== "auto" && volume !== "Auto") {
    const exact = books.find((b) => b.volume === volume);
    if (exact) {
      return [{ book: exact, lessons: getLessonsForBookKey(exact.key) }];
    }
  }

  return books.map((book) => ({
    book,
    lessons: getLessonsForBookKey(book.key),
  }));
}

function normalizeForMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractLeadingLessonNumber(value: string): string | null {
  const match = value.match(/(?:bài|bai|chủ đề|chu de|tuần|tuan)\s*(\d+[a-z]?)/i);
  return match ? match[1].toLowerCase() : null;
}

export function findMatchingLessonEntry(
  input: Pick<LessonInput, "grade" | "subject" | "bookVolume" | "lessonTitle" | "selectedLessonId">,
): TaphuanLessonEntry | null {
  if (input.selectedLessonId) {
    const exact = getLessonById(input.selectedLessonId);
    if (exact) return exact;
  }

  const title = (input.lessonTitle || "").trim();
  if (!title || !input.grade || !input.subject) return null;

  const book = findTaphuanBook(input.grade, input.subject, input.bookVolume);
  const candidateBooks = book
    ? [book, ...getTaphuanBooksByGradeSubject(input.grade, input.subject).filter((b) => b.key !== book.key)]
    : getTaphuanBooksByGradeSubject(input.grade, input.subject);

  const normTarget = normalizeForMatch(title);
  const targetNum = extractLeadingLessonNumber(title);
  const targetWords = new Set(normTarget.split(" ").filter((w) => w.length >= 2));

  let best: { entry: TaphuanLessonEntry; score: number } | null = null;

  for (const candidateBook of candidateBooks) {
    const lessons = getLessonsForBookKey(candidateBook.key);
    for (const entry of lessons) {
      const normEntry = normalizeForMatch(entry.title);
      if (normEntry === normTarget) return entry;

      let score = 0;
      if (normEntry.includes(normTarget) || normTarget.includes(normEntry)) {
        score += 0.7;
      }
      const entryNum = extractLeadingLessonNumber(entry.title);
      if (targetNum && entryNum && targetNum === entryNum) {
        score += 0.45;
      }

      const entryWords = new Set(normEntry.split(" ").filter((w) => w.length >= 2));
      if (targetWords.size > 0 && entryWords.size > 0) {
        let overlap = 0;
        for (const w of targetWords) {
          if (entryWords.has(w)) overlap += 1;
        }
        score += (overlap / Math.max(targetWords.size, entryWords.size)) * 0.6;
      }

      if (score >= 0.75 && (!best || score > best.score)) {
        best = { entry, score };
      }
    }
  }

  return best?.entry || null;
}
