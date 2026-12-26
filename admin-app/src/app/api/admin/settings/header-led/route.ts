import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminError, requireAdmin, writeAuditLog } from "@/lib/admin-auth";
import { getFirebaseDb } from "@/lib/firebase-admin";
import {
  HEADER_LED_SCHEMA_VERSION,
  type HeaderLedConfig,
  isHeaderLedScrapeDue,
  normalizeHeaderLedConfig,
  normalizeHeaderLedMessages,
  normalizeHeaderLedSourceMode,
  normalizeHeaderLedSpeed,
  normalizeHeaderLedTheme,
  normalizeHiddenScrapedIds,
  normalizeScrapeIntervalHours,
  normalizeScrapedNewsItems,
} from "@shared/header-led-contract";
import { scrapeLatestVietnameseEducationNews } from "@shared/education-news-scraper";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

async function readCurrentConfig(): Promise<HeaderLedConfig> {
  const snapshot = await getFirebaseDb().collection("app_settings").doc("header_led").get();
  const raw = snapshot.exists ? (snapshot.data() as Record<string, unknown>) : null;
  return normalizeHeaderLedConfig(raw);
}

export async function GET() {
  try {
    await requireAdmin();
    let current = await readCurrentConfig();

    if (isHeaderLedScrapeDue(current)) {
      const fresh = await scrapeLatestVietnameseEducationNews(14).catch(() => []);
      if (fresh.length > 0) {
        current = {
          ...current,
          schemaVersion: HEADER_LED_SCHEMA_VERSION,
          lastScrapedAt: new Date().toISOString(),
          scrapedItems: fresh,
        };
        await getFirebaseDb()
          .collection("app_settings")
          .doc("header_led")
          .set({ ...current, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      }
    }

    return NextResponse.json({ led: current }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    const { message, status } = adminError(error, "Không thể tải cấu hình chữ chạy đầu trang.");
    return NextResponse.json({ error: message }, { status });
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdmin();
    const existing = await readCurrentConfig();
    const body = (await request.json()) as Partial<HeaderLedConfig>;

    const normalized: HeaderLedConfig = {
      schemaVersion: HEADER_LED_SCHEMA_VERSION,
      enabled: typeof body.enabled === "boolean" ? body.enabled : existing.enabled,
      messages:
        body.messages !== undefined
          ? normalizeHeaderLedMessages(body.messages)
          : existing.messages,
      sourceMode:
        body.sourceMode !== undefined
          ? normalizeHeaderLedSourceMode(body.sourceMode)
          : existing.sourceMode,
      autoScrapeEnabled:
        typeof body.autoScrapeEnabled === "boolean"
          ? body.autoScrapeEnabled
          : existing.autoScrapeEnabled,
      scrapeIntervalHours:
        body.scrapeIntervalHours !== undefined
          ? normalizeScrapeIntervalHours(body.scrapeIntervalHours)
          : existing.scrapeIntervalHours,
      clickableLinks:
        typeof body.clickableLinks === "boolean" ? body.clickableLinks : existing.clickableLinks,
      lastScrapedAt:
        typeof body.lastScrapedAt === "string" ? body.lastScrapedAt : existing.lastScrapedAt,
      scrapedItems:
        body.scrapedItems !== undefined
          ? normalizeScrapedNewsItems(body.scrapedItems)
          : existing.scrapedItems,
      hiddenScrapedIds:
        body.hiddenScrapedIds !== undefined
          ? normalizeHiddenScrapedIds(body.hiddenScrapedIds)
          : existing.hiddenScrapedIds,
      speedPxPerSec:
        body.speedPxPerSec !== undefined
          ? normalizeHeaderLedSpeed(body.speedPxPerSec)
          : existing.speedPxPerSec,
      durationSeconds: Math.min(
        120,
        Math.max(6, Math.round(Number(body.durationSeconds ?? existing.durationSeconds ?? 18))),
      ),
      theme: body.theme !== undefined ? normalizeHeaderLedTheme(body.theme) : existing.theme,
    };

    await getFirebaseDb()
      .collection("app_settings")
      .doc("header_led")
      .set(
        {
          ...normalized,
          updatedAt: FieldValue.serverTimestamp(),
          updatedBy: admin.uid,
        },
        { merge: true },
      );

    await writeAuditLog(admin, "UPDATE_HEADER_LED", {
      enabled: normalized.enabled,
      sourceMode: normalized.sourceMode,
      scrapeIntervalHours: normalized.scrapeIntervalHours,
      theme: normalized.theme,
      speedPxPerSec: normalized.speedPxPerSec,
      messagesCount: normalized.messages.length,
    });

    return NextResponse.json({ led: normalized }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    const { message, status } = adminError(error, "Không thể lưu cấu hình chữ chạy đầu trang.");
    return NextResponse.json({ error: message }, { status });
  }
}

/**
 * POST /api/admin/settings/header-led — Force an immediate live scrape of Vietnamese education news
 * and reset the 48-hour auto-scrape timer.
 */
export async function POST() {
  try {
    const admin = await requireAdmin();
    const existing = await readCurrentConfig();
    const freshItems = await scrapeLatestVietnameseEducationNews(14);

    const nowIso = new Date().toISOString();
    const nextItems = freshItems.length > 0 ? freshItems : existing.scrapedItems;
    const validIds = new Set(nextItems.map((it) => it.id));
    const nextHidden = existing.hiddenScrapedIds.filter((id) => validIds.has(id));

    const updated: HeaderLedConfig = {
      ...existing,
      schemaVersion: HEADER_LED_SCHEMA_VERSION,
      lastScrapedAt: nowIso,
      scrapedItems: nextItems,
      hiddenScrapedIds: nextHidden,
    };

    await getFirebaseDb()
      .collection("app_settings")
      .doc("header_led")
      .set(
        {
          ...updated,
          updatedAt: FieldValue.serverTimestamp(),
          updatedBy: admin.uid,
        },
        { merge: true },
      );

    await writeAuditLog(admin, "SCRAPE_HEADER_EDUCATION_NEWS", {
      scrapedCount: freshItems.length,
      lastScrapedAt: nowIso,
    });

    return NextResponse.json(
      { led: updated, scrapedCount: freshItems.length },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    const { message, status } = adminError(error, "Không thể cào tin Giáo dục lúc này.");
    return NextResponse.json({ error: message }, { status });
  }
}
