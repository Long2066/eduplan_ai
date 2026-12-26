import { NextResponse } from "next/server";
import { getHeaderLedWithAuto48hRefresh } from "@/lib/header-led-service";
import { DEFAULT_HEADER_LED_CONFIG } from "@shared/header-led-contract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

export async function GET() {
  try {
    const led = await getHeaderLedWithAuto48hRefresh();
    return NextResponse.json({ led }, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json(
      { led: DEFAULT_HEADER_LED_CONFIG },
      { headers: NO_STORE_HEADERS },
    );
  }
}
