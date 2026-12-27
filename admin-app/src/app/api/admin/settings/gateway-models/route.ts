import { NextResponse } from "next/server";
import { adminError, requireAdmin } from "@/lib/admin-auth";
import { getFirebaseDb } from "@/lib/firebase-admin";
import { mergeLiveGatewayModels, normalizeAiGatewaySettings } from "@shared/ai-gateway-catalog";
import { pickPoolApiKey } from "@shared/ai-key-pool";

export const runtime = "nodejs";

type RawGatewayModel = {
  id?: unknown;
  name?: unknown;
  owned_by?: unknown;
  provider?: unknown;
};

export async function GET() {
  try {
    await requireAdmin();
    const settings = normalizeAiGatewaySettings(
      (await getFirebaseDb().collection("app_settings").doc("system").get()).data()?.aiGateway,
    );
    const savedBaseUrl = settings.baseUrl.replace(/\/+$/, "");
    const activeGatewayKey = pickPoolApiKey("admin-gateway-models", settings.apiKey);
    if (!savedBaseUrl || !activeGatewayKey) {
      return NextResponse.json(
        { ok: false, error: "Hãy lưu Link Gateway (Base URL) và API Key trước khi đồng bộ danh sách model." },
        { status: 400 },
      );
    }

    let url: URL;
    try {
      url = new URL(savedBaseUrl);
    } catch {
      return NextResponse.json({ ok: false, error: "URL Gateway không hợp lệ." }, { status: 400 });
    }
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      !url.hostname.includes(".") ||
      /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|::|\[)/i.test(url.hostname)
    ) {
      return NextResponse.json({ ok: false, error: "Gateway phải dùng HTTPS trên tên miền công khai." }, { status: 400 });
    }

    const endpoint = `${savedBaseUrl}/models`;
    const startedAt = Date.now();
    const response = await fetch(endpoint, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${activeGatewayKey}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(12_000),
      cache: "no-store",
      redirect: "error",
    });

    const latencyMs = Date.now() - startedAt;
    if (!response.ok) {
      return NextResponse.json(
        { ok: false, error: `CLI Gateway trả HTTP ${response.status} khi đọc /models.`, httpStatus: response.status, latencyMs },
        { status: 502 },
      );
    }

    const payload = (await response.json()) as { data?: RawGatewayModel[]; models?: RawGatewayModel[] };
    const rawList = Array.isArray(payload.data)
      ? payload.data
      : Array.isArray(payload.models)
        ? payload.models
        : [];

    const liveModels = rawList
      .map((item) => {
        const rawId = typeof item.id === "string" ? item.id : typeof item.name === "string" ? item.name : "";
        const id = rawId.trim();
        if (!id || !/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,120}$/.test(id)) return null;
        const ownedBy =
          typeof item.owned_by === "string"
            ? item.owned_by
            : typeof item.provider === "string"
              ? item.provider
              : undefined;
        return { id, ownedBy };
      })
      .filter((item): item is { id: string; ownedBy: string | undefined } => Boolean(item));

    const hydrogenCount = liveModels.filter((m) => /hydrogen/i.test(m.id)).length;
    const merged = mergeLiveGatewayModels(liveModels);

    return NextResponse.json({
      ok: true,
      liveCount: liveModels.length,
      hydrogenCount,
      latencyMs,
      liveModels,
      models: merged,
    });
  } catch (error) {
    const { message, status } = adminError(error, "Không thể đồng bộ danh sách model từ CLI Gateway.");
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}
