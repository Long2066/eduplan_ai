import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseDb } from "@/lib/firebase-admin";
import {
  DEFAULT_HEADER_LED_CONFIG,
  HEADER_LED_SCHEMA_VERSION,
  LIVE_REALTIME_SCRAPE_COOLDOWN_MS,
  type HeaderLedConfig,
  type ScrapedEducationNewsItem,
  isHeaderLedScrapeDue,
  normalizeHeaderLedConfig,
} from "@shared/header-led-contract";
import { scrapeLatestVietnameseEducationNews } from "@shared/education-news-scraper";

// 30s server RAM cache: absorbs concurrent traffic spikes to max ~2 Firestore reads/minute total
const SERVER_RAM_CACHE_TTL_MS = 30_000;
// Only touch Firestore timestamp if news items are unchanged after 30 minutes (cuts writes by ~95%)
const UNCHANGED_FIRESTORE_HEARTBEAT_MS = 30 * 60_000;

let ramCachedConfig: HeaderLedConfig | null = null;
let ramCachedAtMs = 0;
let lastInMemoryRssCheckMs = 0;
let refreshInFlight: Promise<HeaderLedConfig> | null = null;

function haveScrapedItemsChanged(
  prev: ScrapedEducationNewsItem[],
  next: ScrapedEducationNewsItem[],
): boolean {
  if (prev.length !== next.length) return true;
  for (let i = 0; i < prev.length; i++) {
    if (
      prev[i]?.id !== next[i]?.id ||
      prev[i]?.imageUrl !== next[i]?.imageUrl ||
      prev[i]?.link !== next[i]?.link
    ) {
      return true;
    }
  }
  return false;
}

export async function readHeaderLedFromFirestore(bypassRamCache = false): Promise<HeaderLedConfig> {
  const now = Date.now();
  if (!bypassRamCache && ramCachedConfig && now - ramCachedAtMs < SERVER_RAM_CACHE_TTL_MS) {
    return ramCachedConfig;
  }

  const snapshot = await getFirebaseDb().collection("app_settings").doc("header_led").get();
  const raw = snapshot.exists ? (snapshot.data() as Record<string, unknown>) : null;
  const normalized = normalizeHeaderLedConfig(raw);
  ramCachedConfig = normalized;
  ramCachedAtMs = Date.now();
  return normalized;
}

/**
 * Scrapes fresh Vietnamese education news, filters safely, and persists to Firestore
 * ONLY when headlines actually changed (or heartbeat > 30m), deduplicating concurrent calls.
 */
export async function refreshHeaderLedEducationNews(
  force = false,
): Promise<{ led: HeaderLedConfig; refreshed: boolean; scrapedCount: number }> {
  const now = Date.now();
  const current = await readHeaderLedFromFirestore(force);

  // Respect in-memory 3-minute RSS check cooldown unless forced
  if (
    !force &&
    current.scrapeIntervalHours <= 0 &&
    lastInMemoryRssCheckMs > 0 &&
    now - lastInMemoryRssCheckMs < LIVE_REALTIME_SCRAPE_COOLDOWN_MS
  ) {
    return {
      led: current,
      refreshed: false,
      scrapedCount: current.scrapedItems.length,
    };
  }

  if (!force && !isHeaderLedScrapeDue(current, now)) {
    return {
      led: current,
      refreshed: false,
      scrapedCount: current.scrapedItems.length,
    };
  }

  if (refreshInFlight) {
    const led = await refreshInFlight;
    return {
      led,
      refreshed: true,
      scrapedCount: led.scrapedItems.length,
    };
  }

  refreshInFlight = (async () => {
    try {
      lastInMemoryRssCheckMs = Date.now();
      const freshItems = await scrapeLatestVietnameseEducationNews(14);
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const nextItems = freshItems.length > 0 ? freshItems : current.scrapedItems;

      const validIds = new Set(nextItems.map((it) => it.id));
      const nextHidden = current.hiddenScrapedIds.filter((id) => validIds.has(id));

      const changed = haveScrapedItemsChanged(current.scrapedItems, nextItems);
      const lastPersistedMs = current.lastScrapedAt ? Date.parse(current.lastScrapedAt) : 0;
      const heartbeatDue =
        !Number.isFinite(lastPersistedMs) ||
        nowMs - lastPersistedMs >= UNCHANGED_FIRESTORE_HEARTBEAT_MS;

      const nextConfig: HeaderLedConfig = {
        ...current,
        schemaVersion: HEADER_LED_SCHEMA_VERSION,
        lastScrapedAt: nowIso,
        scrapedItems: nextItems,
        hiddenScrapedIds: nextHidden,
      };

      // Update RAM cache immediately so all subsequent visitors get 0ms response
      ramCachedConfig = nextConfig;
      ramCachedAtMs = nowMs;

      // Write to Firestore ONLY ifforced, news actually changed, or 30m heartbeat elapsed
      if (force || changed || heartbeatDue) {
        await getFirebaseDb()
          .collection("app_settings")
          .doc("header_led")
          .set(
            {
              ...nextConfig,
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true },
          );
      }

      return nextConfig;
    } finally {
      refreshInFlight = null;
    }
  })();

  const updated = await refreshInFlight;
  return {
    led: updated,
    refreshed: true,
    scrapedCount: updated.scrapedItems.length,
  };
}

/**
 * Public `GET /api/settings/header-led`:
 * - Serves directly from 30s RAM cache in ~0ms.
 * - On cold empty database, awaits the ~0.6s initial RSS scrape once.
 * - Afterwards, triggers background RSS checks at most once every 3 minutes (stale-while-revalidate),
 *   writing to Firestore only when new articles are published.
 */
export async function getHeaderLedWithAuto48hRefresh(): Promise<HeaderLedConfig> {
  try {
    const now = Date.now();
    const current = await readHeaderLedFromFirestore(false);

    const needsColdBootstrap =
      current.scrapedItems.length === 0 ||
      current.scrapedItems.every((it) => !it.link) ||
      current.scrapedItems.every((it) => !it.imageUrl && !it.summary);

    if (needsColdBootstrap && isHeaderLedScrapeDue(current, now)) {
      const { led } = await refreshHeaderLedEducationNews(true);
      return led;
    }

    const inMemoryCooldownElapsed =
      lastInMemoryRssCheckMs === 0 ||
      now - lastInMemoryRssCheckMs >= LIVE_REALTIME_SCRAPE_COOLDOWN_MS;

    if (inMemoryCooldownElapsed && isHeaderLedScrapeDue(current, now)) {
      // Non-blocking background revalidate: user gets instant 0ms response
      void refreshHeaderLedEducationNews(false).catch(() => undefined);
    }

    return current;
  } catch {
    return DEFAULT_HEADER_LED_CONFIG;
  }
}
