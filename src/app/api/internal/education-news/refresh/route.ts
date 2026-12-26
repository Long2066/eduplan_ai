import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { refreshHeaderLedEducationNews } from "@/lib/header-led-service";

export const runtime = "nodejs";
export const maxDuration = 60;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET || "";
  const authorization = request.headers.get("authorization") || "";
  const provided = authorization.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : "";
  if (!secret || !provided) return false;
  const expectedBuffer = Buffer.from(secret);
  const providedBuffer = Buffer.from(provided);
  return (
    expectedBuffer.length === providedBuffer.length &&
    timingSafeEqual(expectedBuffer, providedBuffer)
  );
}

export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Không có quyền chạy cập nhật tin giáo dục." }, { status: 401 });
  }
  const result = await refreshHeaderLedEducationNews(false);
  return NextResponse.json({
    ok: true,
    refreshed: result.refreshed,
    scrapedCount: result.scrapedCount,
    lastScrapedAt: result.led.lastScrapedAt,
  });
}
