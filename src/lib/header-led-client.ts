"use client";

import { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_HEADER_LED_CONFIG,
  type HeaderLedConfig,
  normalizeHeaderLedConfig,
} from "@shared/header-led-contract";

let sharedLedCache: HeaderLedConfig = DEFAULT_HEADER_LED_CONFIG;
let sharedInFlight: Promise<HeaderLedConfig> | null = null;
let lastFetchedMs = 0;
const listeners = new Set<(next: HeaderLedConfig) => void>();

const MIN_CLIENT_REFETCH_GAP_MS = 30_000;
const CLIENT_BACKGROUND_POLL_MS = 60_000;

async function fetchSharedHeaderLed(force = false): Promise<HeaderLedConfig> {
  const now = Date.now();
  if (!force && lastFetchedMs > 0 && now - lastFetchedMs < MIN_CLIENT_REFETCH_GAP_MS) {
    return sharedLedCache;
  }
  if (sharedInFlight) {
    return sharedInFlight;
  }

  sharedInFlight = (async () => {
    try {
      const res = await fetch(`/api/settings/header-led?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const payload = (await res.json()) as { led?: Record<string, unknown> };
        if (payload?.led) {
          sharedLedCache = normalizeHeaderLedConfig(payload.led);
          lastFetchedMs = Date.now();
          for (const listener of listeners) {
            listener(sharedLedCache);
          }
        }
      }
    } catch {
      // Keep last known config on transient network error
    } finally {
      sharedInFlight = null;
    }
    return sharedLedCache;
  })();

  return sharedInFlight;
}

/**
 * Shared client hook so HeaderMarqueeBar and EducationNewsReel stay 100% synchronized
 * through a single lightweight background poll without duplicating network calls.
 */
export function useSharedHeaderLed(): HeaderLedConfig {
  const [led, setLed] = useState<HeaderLedConfig>(sharedLedCache);

  const triggerRefresh = useCallback(() => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    void fetchSharedHeaderLed(false);
  }, []);

  useEffect(() => {
    listeners.add(setLed);
    void fetchSharedHeaderLed(false);

    window.addEventListener("focus", triggerRefresh);
    document.addEventListener("visibilitychange", triggerRefresh);
    const intervalId = window.setInterval(triggerRefresh, CLIENT_BACKGROUND_POLL_MS);

    return () => {
      listeners.delete(setLed);
      window.removeEventListener("focus", triggerRefresh);
      document.removeEventListener("visibilitychange", triggerRefresh);
      window.clearInterval(intervalId);
    };
  }, [triggerRefresh]);

  return led;
}
