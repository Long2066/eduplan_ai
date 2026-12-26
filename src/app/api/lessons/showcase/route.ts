import { NextResponse } from "next/server";
import { getFirebaseDb } from "@/lib/firebase-admin";
import {
  CURATED_SHOWCASE_LESSONS,
  extractShowcaseLesson,
  mergeShowcaseLessons,
  type ShowcaseLessonItem,
} from "@/lib/lesson-showcase";
import type { LessonPlan } from "@/types/lesson";

export const runtime = "nodejs";

const CACHE_TTL_MS = 10 * 60 * 1000;
let cachedShowcaseA4: { expiresAt: number; items: ShowcaseLessonItem[] } | null = null;

export async function GET() {
  const now = Date.now();
  if (
    cachedShowcaseA4 &&
    cachedShowcaseA4.expiresAt > now &&
    cachedShowcaseA4.items.every((it) => Boolean(it?.lesson?.generalInfo))
  ) {
    return NextResponse.json(
      { items: cachedShowcaseA4.items },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
    );
  }

  try {
    const snapshot = await getFirebaseDb()
      .collection("lessons")
      .orderBy("createdAt", "desc")
      .limit(45)
      .get();

    const liveItems: ShowcaseLessonItem[] = [];
    for (const doc of snapshot.docs) {
      const data = doc.data();
      const extracted = extractShowcaseLesson(
        doc.id,
        data?.lesson as LessonPlan | undefined,
        typeof data?.validationStatus === "string" ? data.validationStatus : undefined,
      );
      if (extracted) liveItems.push(extracted);
    }

    const items = mergeShowcaseLessons(liveItems, 7);
    cachedShowcaseA4 = { expiresAt: now + CACHE_TTL_MS, items };

    return NextResponse.json(
      { items },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
    );
  } catch {
    return NextResponse.json(
      { items: CURATED_SHOWCASE_LESSONS },
      { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300" } },
    );
  }
}
