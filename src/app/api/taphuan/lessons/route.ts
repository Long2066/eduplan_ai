import { NextResponse } from "next/server";
import { getTaphuanBookByKey, getTaphuanBooksByGradeSubject } from "@/lib/taphuan-catalog";
import { getBookLessonIndex, getLessonsForGradeSubject } from "@/lib/taphuan-lesson-index";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const bookKey = searchParams.get("bookKey")?.trim() || "";
  const grade = searchParams.get("grade")?.trim() || "";
  const subject = searchParams.get("subject")?.trim() || "";
  const volume = searchParams.get("volume")?.trim() || "";

  if (bookKey) {
    const book = getTaphuanBookByKey(bookKey);
    if (!book) {
      return NextResponse.json({ error: "Không tìm thấy sách trong danh mục chuẩn." }, { status: 404 });
    }
    const index = getBookLessonIndex(book.key);
    const lessons = index?.lessons || [];
    return NextResponse.json({
      books: [
        {
          key: book.key,
          title: book.title,
          grade: book.grade,
          subject: book.subject,
          volume: book.volume,
          sgvTitle: book.sgvTitle,
          hasSgv: Boolean(book.sgvReaderUrl),
          sgkTotalPages: index?.sgkTotalPages || 0,
          sgvTotalPages: index?.sgvTotalPages || 0,
          lessonCount: lessons.length,
          lessons,
        },
      ],
      lessons,
    });
  }

  if (!grade || !subject) {
    return NextResponse.json({ error: "Thiếu tham số grade và subject (hoặc bookKey)." }, { status: 400 });
  }

  const matched = getTaphuanBooksByGradeSubject(grade, subject);
  if (!matched.length) {
    return NextResponse.json({ books: [], lessons: [] });
  }

  const entries = getLessonsForGradeSubject(grade, subject, volume || undefined);
  return NextResponse.json({
    books: entries.map(({ book, lessons }) => {
      const idx = getBookLessonIndex(book.key);
      return {
        key: book.key,
        title: book.title,
        grade: book.grade,
        subject: book.subject,
        volume: book.volume,
        sgvTitle: book.sgvTitle,
        hasSgv: Boolean(book.sgvReaderUrl),
        sgkTotalPages: idx?.sgkTotalPages || 0,
        sgvTotalPages: idx?.sgvTotalPages || 0,
        lessonCount: lessons.length,
        lessons,
      };
    }),
    lessons: entries.flatMap(({ lessons }) => lessons),
  });
}
