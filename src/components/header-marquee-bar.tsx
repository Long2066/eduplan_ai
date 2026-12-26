"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSharedHeaderLed } from "@/lib/header-led-client";
import {
  type HeaderLedTheme,
  type MarqueeDisplayEntry,
  TOOL_BRAND_LABEL,
  buildEffectiveMarqueeEntries,
} from "@shared/header-led-contract";

type TransitionVariant =
  | "slide-up"
  | "slide-down"
  | "blur-zoom"
  | "drift-x"
  | "flip-x"
  | "clip-wipe";

const TRANSITION_VARIANTS: readonly TransitionVariant[] = [
  "slide-up",
  "slide-down",
  "blur-zoom",
  "drift-x",
  "flip-x",
  "clip-wipe",
] as const;

const EXIT_DURATION_MS = 440;
const MIN_HOLD_SECONDS = 10;
const MAX_HOLD_SECONDS = 15;
const DEFAULT_HOLD_SECONDS = 12;

const THEME_STYLES: Record<
  HeaderLedTheme,
  { bar: string; badge: string; text: string; progress: string }
> = {
  blue: {
    bar: "border-brand-200/80 bg-gradient-to-r from-[#EFF6FF] via-[#F8FBFF] to-[#EFF6FF]",
    badge: "bg-brand-600 text-white shadow-2xs ring-1 ring-brand-700/15",
    text: "text-[#1E3A8A]",
    progress: "bg-gradient-to-r from-brand-400/50 via-brand-600/65 to-sky-400/50",
  },
  red: {
    bar: "border-red-200/90 bg-gradient-to-r from-[#FEF2F2] via-[#FFF8F8] to-[#FEF2F2]",
    badge: "bg-[#DC2626] text-white shadow-2xs",
    text: "text-[#991B1B]",
    progress: "bg-red-400/60",
  },
  crimson: {
    bar: "border-red-200 bg-gradient-to-r from-[#FFF5F5] via-[#FFFAFA] to-[#FFF5F5]",
    badge: "bg-[#991B1B] text-white shadow-2xs",
    text: "text-[#7F1D1D]",
    progress: "bg-red-500/55",
  },
};

function pickNextRandomVariant(previous: TransitionVariant): TransitionVariant {
  const pool = TRANSITION_VARIANTS.filter((variant) => variant !== previous);
  return pool[Math.floor(Math.random() * pool.length)] || "slide-up";
}

function splitEntryLabel(entry: MarqueeDisplayEntry): { badge: string; body: string } {
  const match = entry.text.match(/^\[([^\]]+)\]\s*(.+)$/);
  if (match) {
    return { badge: match[1].trim(), body: match[2].trim() };
  }
  return { badge: entry.source || TOOL_BRAND_LABEL, body: entry.text.trim() };
}

export function HeaderMarqueeBar() {
  const led = useSharedHeaderLed();

  const entries = useMemo(() => buildEffectiveMarqueeEntries(led), [led]);
  const holdSeconds = useMemo(() => {
    const raw = Number(led.durationSeconds);
    if (!Number.isFinite(raw)) return DEFAULT_HOLD_SECONDS;
    return Math.min(MAX_HOLD_SECONDS, Math.max(MIN_HOLD_SECONDS, Math.round(raw)));
  }, [led.durationSeconds]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [phase, setPhase] = useState<"enter" | "exit">("enter");
  const [variant, setVariant] = useState<TransitionVariant>("slide-up");
  const [cycleKey, setCycleKey] = useState(0);
  const lastVariantRef = useRef<TransitionVariant>("slide-up");

  // Clamp index safely if admin edits the list length
  useEffect(() => {
    if (entries.length > 0 && activeIndex >= entries.length) {
      setActiveIndex(0);
    }
  }, [entries.length, activeIndex]);

  // Rotate one centered announcement every 10–15s (default 12s) with a fresh random exit + enter effect
  useEffect(() => {
    if (typeof window === "undefined" || !led.enabled || entries.length <= 1) return;

    const holdMs = holdSeconds * 1000;
    let exitTimer: number | null = null;

    const holdTimer = window.setTimeout(() => {
      const exitVariant = pickNextRandomVariant(lastVariantRef.current);
      lastVariantRef.current = exitVariant;
      setVariant(exitVariant);
      setPhase("exit");

      exitTimer = window.setTimeout(() => {
        const enterVariant = pickNextRandomVariant(lastVariantRef.current);
        lastVariantRef.current = enterVariant;
        setActiveIndex((prev) => (prev + 1) % entries.length);
        setVariant(enterVariant);
        setPhase("enter");
        setCycleKey((k) => k + 1);
      }, EXIT_DURATION_MS);
    }, holdMs);

    return () => {
      window.clearTimeout(holdTimer);
      if (exitTimer !== null) window.clearTimeout(exitTimer);
    };
  }, [led.enabled, entries.length, holdSeconds, activeIndex]);

  if (!led.enabled || !entries.length) {
    return null;
  }

  const currentEntry = entries[activeIndex % entries.length]!;
  const { badge, body } = splitEntryLabel(currentEntry);
  const palette = THEME_STYLES[led.theme] || THEME_STYLES.blue;
  const animClass = phase === "exit" ? `hb-exit-${variant}` : `hb-enter-${variant}`;

  return (
    <div
      role="region"
      aria-label="Thông điệp chuyên môn EduPlan AI"
      aria-live="polite"
      className={`auth-editorial-marquee relative w-full overflow-hidden border-b ${palette.bar}`}
    >
      <div className="mx-auto flex min-h-[40px] w-full max-w-[1540px] items-center justify-center px-4 py-1.5 sm:px-6 lg:px-8">
        <div
          key={`${currentEntry.id}-${cycleKey}`}
          className={`flex max-w-full items-center justify-center gap-2 text-center will-change-transform ${animClass}`}
        >
          <span
            className={`inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[10.5px] font-extrabold tracking-wide ${palette.badge}`}
          >
            {badge}
          </span>
          {currentEntry.href ? (
            <a
              href={currentEntry.href}
              target="_blank"
              rel="noopener noreferrer"
              className={`truncate text-[13px] font-semibold leading-snug tracking-normal hover:underline underline-offset-4 sm:text-[14px] ${palette.text}`}
              title={body}
            >
              {body}
            </a>
          ) : (
            <span
              className={`line-clamp-1 text-[13px] font-semibold leading-snug tracking-normal sm:text-[14px] ${palette.text}`}
              title={body}
            >
              {body}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
