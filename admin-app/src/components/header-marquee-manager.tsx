"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_HEADER_LED_CONFIG,
  DEFAULT_HEADER_LED_MESSAGES,
  type HeaderLedConfig,
  type HeaderLedSourceMode,
  type HeaderLedTheme,
  buildEffectiveMarqueeEntries,
  getNextScheduledScrapeIso,
  normalizeHeaderLedConfig,
} from "@shared/header-led-contract";

type SaveState = "idle" | "dirty" | "saving" | "saved" | "error";

const THEME_OPTIONS: Array<{
  id: HeaderLedTheme;
  label: string;
  swatch: string;
  bg: string;
  border: string;
  text: string;
}> = [
  {
    id: "blue",
    label: "Xanh thương hiệu (Đồng bộ Logo · Khuyên dùng)",
    swatch: "#2563EB",
    bg: "#EFF6FF",
    border: "#BFDBFE",
    text: "#1E3A8A",
  },
  {
    id: "red",
    label: "Đỏ tươi nổi bật",
    swatch: "#DC2626",
    bg: "#FEF2F2",
    border: "#FECACA",
    text: "#DC2626",
  },
  {
    id: "crimson",
    label: "Đỏ đô trang trọng",
    swatch: "#991B1B",
    bg: "#FFF5F5",
    border: "#FECACA",
    text: "#991B1B",
  },
];

const SOURCE_MODES: Array<{
  id: HeaderLedSourceMode;
  title: string;
  desc: string;
}> = [
  {
    id: "manual_only",
    title: "Chỉ hiển thị thông điệp chuyên môn EduPlan AI (Khuyên dùng)",
    desc: "Tắt tin báo mạng ngoài luồng, chỉ xoay vòng các dòng chuẩn sư phạm & tính năng do Admin quản lý (căn giữa, chuyển hiệu ứng 12 giây/dòng).",
  },
  {
    id: "hybrid",
    title: "Trộn Tin Giáo dục tự cào + Nội dung Tool",
    desc: "Đan xen tin Giáo dục từ nguồn RSS với các dòng thông điệp EduPlan AI bên dưới.",
  },
  {
    id: "auto_only",
    title: "Chỉ hiển thị Tin Giáo dục tự cào (Internet)",
    desc: "Hiển thị 100% các tin Giáo dục quét từ báo chính thống.",
  },
];

const SPEED_PRESETS = [
  { label: "Chậm (44 px/s)", value: 44 },
  { label: "Vừa chuẩn (62 px/s)", value: 62 },
  { label: "Nhanh (88 px/s)", value: 88 },
];

const INTERVAL_OPTIONS = [
  { label: "Tức thời / Liên tục — Tin mới ra là có ngay (Mặc định)", hours: 0 },
  { label: "Mỗi 1 giờ / lần", hours: 1 },
  { label: "Mỗi 6 giờ / lần", hours: 6 },
  { label: "Mỗi 24 giờ / lần", hours: 24 },
  { label: "Mỗi 48 giờ / lần", hours: 48 },
];

function formatDateTimeVi(iso: string): string {
  if (!iso) return "Chưa cào lần nào";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "Chưa xác định";
  return new Date(ms).toLocaleString("vi-VN");
}

function formatRemainingUntil(nextIso: string): string {
  if (!nextIso) return "";
  const diffMs = Date.parse(nextIso) - Date.now();
  if (!Number.isFinite(diffMs)) return "";
  if (diffMs <= 0) return "Đã đến hạn tự động làm mới";
  const hours = Math.floor(diffMs / 3600_000);
  const mins = Math.floor((diffMs % 3600_000) / 60_000);
  return `còn ${hours} giờ ${mins} phút`;
}

export function HeaderMarqueeManager() {
  const [config, setConfig] = useState<HeaderLedConfig>(DEFAULT_HEADER_LED_CONFIG);
  const [loading, setLoading] = useState(true);
  const [isScrapingNow, setIsScrapingNow] = useState(false);
  const [newLine, setNewLine] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [savedTimeLabel, setSavedTimeLabel] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const debounceTimerRef = useRef<number | null>(null);
  const latestConfigRef = useRef<HeaderLedConfig>(config);
  latestConfigRef.current = config;

  const previewTrackRef = useRef<HTMLDivElement | null>(null);
  const previewBatchRef = useRef<HTMLDivElement | null>(null);
  const previewOffsetRef = useRef(0);
  const previewPausedRef = useRef(false);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await fetch(`/api/admin/settings/header-led?t=${Date.now()}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as { led?: Record<string, unknown>; error?: string };
      if (!res.ok) throw new Error(data.error || "Không thể tải cấu hình chữ chạy.");
      if (data.led) {
        const normalized = normalizeHeaderLedConfig(data.led);
        setConfig(normalized);
        latestConfigRef.current = normalized;
      }
      setSaveState("idle");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi tải cấu hình chữ chạy.");
      setSaveState("error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConfig();
    return () => {
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
    };
  }, [loadConfig]);

  const persistImmediately = useCallback(async (nextConfig: HeaderLedConfig) => {
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const cleanMessages = nextConfig.messages
      .map((m) => m.replace(/\s+/g, " ").trim())
      .filter(Boolean);

    if (cleanMessages.length === 0) {
      setErrorMsg("Cần giữ ít nhất 1 dòng nội dung dự phòng (hoặc tắt công tắc hiển thị).");
      setSaveState("error");
      return;
    }

    setSaveState("saving");
    setErrorMsg("");
    try {
      const res = await fetch("/api/admin/settings/header-led", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...nextConfig,
          messages: cleanMessages,
        }),
      });
      const data = (await res.json()) as { led?: Record<string, unknown>; error?: string };
      if (!res.ok) throw new Error(data.error || "Không thể lưu cấu hình.");
      if (data.led) {
        const normalized = normalizeHeaderLedConfig(data.led);
        setConfig(normalized);
        latestConfigRef.current = normalized;
      }
      setSavedTimeLabel(new Date().toLocaleTimeString("vi-VN"));
      setSaveState("saved");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể lưu cấu hình.");
      setSaveState("error");
    }
  }, []);

  const scheduleAutoSave = useCallback(
    (nextConfig: HeaderLedConfig) => {
      setConfig(nextConfig);
      latestConfigRef.current = nextConfig;
      setSaveState("dirty");
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        void persistImmediately(latestConfigRef.current);
      }, 750);
    },
    [persistImmediately],
  );

  const applyAndSaveNow = useCallback(
    (nextConfig: HeaderLedConfig) => {
      setConfig(nextConfig);
      latestConfigRef.current = nextConfig;
      void persistImmediately(nextConfig);
    },
    [persistImmediately],
  );

  const handleScrapeNow = async () => {
    setIsScrapingNow(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/admin/settings/header-led", {
        method: "POST",
      });
      const data = (await res.json()) as {
        led?: Record<string, unknown>;
        scrapedCount?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Không thể cào tin Giáo dục mới.");
      if (data.led) {
        const normalized = normalizeHeaderLedConfig(data.led);
        setConfig(normalized);
        latestConfigRef.current = normalized;
      }
      setSavedTimeLabel(new Date().toLocaleTimeString("vi-VN"));
      setSaveState("saved");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể cào tin Giáo dục lúc này.");
      setSaveState("error");
    } finally {
      setIsScrapingNow(false);
    }
  };

  const handleToggleHideNews = (newsId: string) => {
    const exists = config.hiddenScrapedIds.includes(newsId);
    const nextHidden = exists
      ? config.hiddenScrapedIds.filter((id) => id !== newsId)
      : [...config.hiddenScrapedIds, newsId];
    applyAndSaveNow({ ...config, hiddenScrapedIds: nextHidden });
  };

  const handleAddLine = () => {
    const trimmed = newLine.replace(/\s+/g, " ").trim();
    if (!trimmed) return;
    const next: HeaderLedConfig = {
      ...config,
      messages: [trimmed, ...config.messages].slice(0, 24),
    };
    setNewLine("");
    applyAndSaveNow(next);
  };

  const handleUpdateLine = (idx: number, value: string) => {
    const nextMessages = config.messages.map((item, i) => (i === idx ? value : item));
    scheduleAutoSave({ ...config, messages: nextMessages });
  };

  const handleMoveLine = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= config.messages.length) return;
    const copy = [...config.messages];
    const [picked] = copy.splice(idx, 1);
    copy.splice(target, 0, picked);
    applyAndSaveNow({ ...config, messages: copy });
  };

  const handleDeleteLine = (idx: number) => {
    if (config.messages.length <= 1) {
      setErrorMsg("Cần giữ tối thiểu 1 dòng nội dung dự phòng.");
      return;
    }
    const copy = config.messages.filter((_, i) => i !== idx);
    applyAndSaveNow({ ...config, messages: copy });
  };

  const handleRestoreDefaults = () => {
    if (!window.confirm("Khôi phục bộ 6 câu thông tin Giáo dục Tiểu học & EduPlan AI mặc định và lưu ngay?")) {
      return;
    }
    applyAndSaveNow({
      ...config,
      messages: [...DEFAULT_HEADER_LED_MESSAGES],
    });
  };

  const activeTheme = useMemo(
    () => THEME_OPTIONS.find((t) => t.id === config.theme) || THEME_OPTIONS[0],
    [config.theme],
  );

  const previewEntries = useMemo(() => {
    const entries = buildEffectiveMarqueeEntries(config);
    if (!entries.length) {
      return [{ id: "empty", text: "(Chưa có nội dung)", isNews: false }];
    }
    return entries.length >= 3 ? entries : [...entries, ...entries, ...entries];
  }, [config]);

  const nextScrapeIso = useMemo(() => getNextScheduledScrapeIso(config), [config]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtSec = Math.min(0.08, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      if (!previewPausedRef.current && config.enabled) {
        const trackEl = previewTrackRef.current;
        const batchEl = previewBatchRef.current;
        if (trackEl && batchEl) {
          const w = batchEl.getBoundingClientRect().width;
          if (w > 40) {
            previewOffsetRef.current += config.speedPxPerSec * dtSec;
            if (previewOffsetRef.current >= w) {
              previewOffsetRef.current %= w;
            }
            trackEl.style.transform = `translate3d(-${previewOffsetRef.current.toFixed(2)}px, 0, 0)`;
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [config.enabled, config.speedPxPerSec, previewEntries]);

  return (
    <div style={{ display: "grid", gap: 16, marginTop: 14 }}>
      {/* ── CARD 1: LIVE PREVIEW & INSTANT DISPLAY CONTROLS ── */}
      <div className="card form-card">
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <p className="eyebrow" style={{ color: "#1D4ED8" }}>
              Đồng bộ tức khắc · Căn giữa &amp; Chuyển hiệu ứng ngẫu nhiên 12 giây/dòng
            </p>
            <h2 style={{ margin: "3px 0 4px", fontSize: 18, fontWeight: 900 }}>
              Quản lý Thanh thông điệp chuyên môn đầu trang
            </h2>
            <p className="muted" style={{ margin: 0 }}>
              Hiển thị từng dòng thông điệp EduPlan AI căn giữa, đồng bộ màu xanh thương hiệu logo và tự đổi hiệu ứng mượt mỗi 10–15 giây.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {saveState === "saving" ? (
              <span className="status-pill new">Đang lưu tức khắc...</span>
            ) : saveState === "dirty" ? (
              <span className="status-pill new">Đang tự động lưu...</span>
            ) : saveState === "saved" ? (
              <span className="status-pill success-pill">✓ Đã áp dụng lúc {savedTimeLabel}</span>
            ) : null}

            <button
              type="button"
              className="button"
              style={{ minHeight: 40, padding: "0 18px", fontWeight: 800 }}
              disabled={loading || saveState === "saving"}
              onClick={() => void persistImmediately(config)}
            >
              ⚡ Lưu &amp; Cập nhật ngay
            </button>
          </div>
        </div>

        {errorMsg ? (
          <div className="message error" style={{ marginBottom: 12 }}>
            {errorMsg}
          </div>
        ) : null}

        {/* Live Running Preview Strip */}
        <div
          style={{
            borderRadius: 12,
            border: "1px solid #e2e8f0",
            background: "#f8fafc",
            overflow: "hidden",
            marginBottom: 16,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "8px 14px",
              background: "#ffffff",
              borderBottom: "1px solid #e2e8f0",
              fontSize: 12,
              fontWeight: 700,
              color: "#475569",
            }}
          >
            <span>Xem trước trực tiếp dải chữ đang phát ra trang chủ</span>
            <span
              style={{
                color: config.enabled ? "#059669" : "#94a3b8",
                fontWeight: 800,
              }}
            >
              {config.enabled ? "● Đang BẬT trên trang chủ" : "○ Đang TẮT"}
            </span>
          </div>

          <div
            onMouseEnter={() => {
              previewPausedRef.current = true;
            }}
            onMouseLeave={() => {
              previewPausedRef.current = false;
            }}
            style={{
              height: 40,
              display: "flex",
              alignItems: "center",
              padding: "0 14px",
              background: activeTheme.bg,
              borderBottom: `1px solid ${activeTheme.border}`,
              opacity: config.enabled ? 1 : 0.45,
              overflow: "hidden",
              whiteSpace: "nowrap",
            }}
          >
            <div ref={previewTrackRef} style={{ display: "inline-flex", willChange: "transform" }}>
              <div ref={previewBatchRef} style={{ display: "inline-flex", alignItems: "center" }}>
                {previewEntries.map((entry, idx) => (
                  <span
                    key={`pa-${entry.id}-${idx}`}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 14,
                      paddingRight: 38,
                      fontSize: 14.5,
                      fontWeight: 700,
                      color: activeTheme.text,
                    }}
                  >
                    <span>{entry.text}</span>
                    <span style={{ opacity: 0.55 }}>✦</span>
                  </span>
                ))}
              </div>
              <div aria-hidden="true" style={{ display: "inline-flex", alignItems: "center" }}>
                {previewEntries.map((entry, idx) => (
                  <span
                    key={`pb-${entry.id}-${idx}`}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 14,
                      paddingRight: 38,
                      fontSize: 14.5,
                      fontWeight: 700,
                      color: activeTheme.text,
                    }}
                  >
                    <span>{entry.text}</span>
                    <span style={{ opacity: 0.55 }}>✦</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Display Controls: On/Off + Theme + Speed */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
            gap: 14,
            alignItems: "end",
          }}
        >
          <div>
            <span className="label">Trạng thái hiển thị</span>
            <button
              type="button"
              onClick={() => applyAndSaveNow({ ...config, enabled: !config.enabled })}
              style={{
                width: "100%",
                minHeight: 42,
                borderRadius: 10,
                border: config.enabled ? "1px solid #86efac" : "1px solid #cbd5e1",
                background: config.enabled ? "#ecfdf5" : "#f8fafc",
                color: config.enabled ? "#047857" : "#475569",
                fontWeight: 800,
                fontSize: 13,
                padding: "0 14px",
                textAlign: "left",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <span>{config.enabled ? "✓ Đang bật hiển thị đầu trang" : "Đang ẩn thanh chữ chạy"}</span>
              <span style={{ fontSize: 11, textDecoration: "underline" }}>
                {config.enabled ? "Tắt" : "Bật ngay"}
              </span>
            </button>
          </div>

          <div>
            <span className="label">Tông màu chữ chạy</span>
            <div style={{ display: "flex", gap: 6 }}>
              {THEME_OPTIONS.map((opt) => {
                const selected = config.theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => applyAndSaveNow({ ...config, theme: opt.id })}
                    style={{
                      flex: 1,
                      minHeight: 42,
                      borderRadius: 10,
                      border: selected ? `2px solid ${opt.swatch}` : "1px solid #cbd5e1",
                      background: selected ? opt.bg : "#ffffff",
                      color: opt.text,
                      fontWeight: 800,
                      fontSize: 12,
                      padding: "0 8px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                    }}
                  >
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 999,
                        background: opt.swatch,
                        flexShrink: 0,
                      }}
                    />
                    <span>
                      {opt.label.split(" ")[0]} {opt.label.split(" ")[1]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="label">Tốc độ chạy ({config.speedPxPerSec} px/giây)</span>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <select
                className="select"
                value={
                  SPEED_PRESETS.some((p) => p.value === config.speedPxPerSec)
                    ? String(config.speedPxPerSec)
                    : "custom"
                }
                onChange={(e) => {
                  if (e.target.value !== "custom") {
                    applyAndSaveNow({ ...config, speedPxPerSec: Number(e.target.value) });
                  }
                }}
              >
                {SPEED_PRESETS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
                <option value="custom">Tùy chỉnh ({config.speedPxPerSec} px/s)</option>
              </select>
              <input
                type="range"
                min={30}
                max={130}
                step={2}
                value={config.speedPxPerSec}
                onChange={(e) =>
                  scheduleAutoSave({ ...config, speedPxPerSec: Number(e.target.value) })
                }
                aria-label="Điều chỉnh tốc độ chạy"
                style={{ width: 96, accentColor: "#DC2626" }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ── CARD 2: 48-HOUR INTERNET EDUCATION NEWS AUTO-SCRAPER ── */}
      <div className="card form-card">
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <p className="eyebrow" style={{ color: "#0284c7" }}>
              Nguồn RSS Chính thống · Tự động lọc an toàn sư phạm
            </p>
            <h2 style={{ margin: "3px 0 4px", fontSize: 16.5, fontWeight: 900 }}>
              🌐 Tự động cào tin Giáo dục trên Internet (
              {config.scrapeIntervalHours === 0
                ? "Chế độ Tức thời — Liên tục"
                : `Chu kỳ ${config.scrapeIntervalHours} giờ`}
              )
            </h2>
            <p className="muted" style={{ margin: 0 }}>
              Nguồn trực tiếp: Báo Giáo dục &amp; Thời đại, VietNamNet, Dân Trí, Thanh Niên, VnExpress, Tuổi Trẻ (link bài gốc trực tiếp, tự loại bỏ tin tiêu cực).
            </p>
          </div>

          <button
            type="button"
            className="button"
            disabled={isScrapingNow || loading}
            onClick={() => void handleScrapeNow()}
            style={{
              background: "#0284c7",
              minHeight: 42,
              padding: "0 18px",
              fontWeight: 800,
            }}
          >
            {isScrapingNow ? "🔄 Đang quét báo Giáo dục..." : "🔄 Cào tin Giáo dục mới ngay"}
          </button>
        </div>

        {/* Source Mode Selector */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
            gap: 10,
            marginBottom: 14,
          }}
        >
          {SOURCE_MODES.map((m) => {
            const active = config.sourceMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => applyAndSaveNow({ ...config, sourceMode: m.id })}
                style={{
                  textAlign: "left",
                  padding: "12px 14px",
                  borderRadius: 12,
                  border: active ? "2px solid #DC2626" : "1px solid #e2e8f0",
                  background: active ? "#FEF2F2" : "#f8fafc",
                  display: "grid",
                  gap: 4,
                }}
              >
                <strong style={{ fontSize: 13, color: active ? "#B91C1C" : "#0f172a" }}>
                  {active ? "● " : "○ "}
                  {m.title}
                </strong>
                <span style={{ fontSize: 12, color: "#64748b", lineHeight: 1.4 }}>{m.desc}</span>
              </button>
            );
          })}
        </div>

        {/* 48h Schedule & Status Strip */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 12,
            padding: "12px 14px",
            borderRadius: 12,
            background: "#f0f9ff",
            border: "1px solid #bae6fd",
            marginBottom: 14,
            alignItems: "center",
          }}
        >
          <div>
            <span className="label" style={{ marginBottom: 2 }}>
              Lần tự động cào gần nhất
            </span>
            <strong style={{ fontSize: 13.5, color: "#0f172a" }}>
              {formatDateTimeVi(config.lastScrapedAt)}
            </strong>
          </div>

          <div>
            <span className="label" style={{ marginBottom: 2 }}>
              Trạng thái làm mới tự động
            </span>
            <strong style={{ fontSize: 13.5, color: "#0369a1" }}>
              {config.autoScrapeEnabled && config.sourceMode !== "manual_only"
                ? config.scrapeIntervalHours === 0
                  ? "⚡ Liên tục tức thời (Tin mới ra là tự cập nhật ngay)"
                  : nextScrapeIso
                    ? `${formatDateTimeVi(nextScrapeIso)} (${formatRemainingUntil(nextScrapeIso)})`
                    : "Sẽ tự cào ngay lượt đầu tiên"
                : "Đang tắt tự động cào"}
            </strong>
          </div>

          <div>
            <span className="label" style={{ marginBottom: 4 }}>
              Chu kỳ làm mới tự động
            </span>
            <select
              className="select"
              value={config.scrapeIntervalHours}
              onChange={(e) =>
                applyAndSaveNow({ ...config, scrapeIntervalHours: Number(e.target.value) })
              }
              style={{ background: "#ffffff" }}
            >
              {INTERVAL_OPTIONS.map((opt) => (
                <option key={opt.hours} value={opt.hours}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: "grid", gap: 6 }}>
            <label className="switch-row" style={{ fontSize: 12.5 }}>
              <input
                type="checkbox"
                checked={config.autoScrapeEnabled}
                onChange={(e) =>
                  applyAndSaveNow({ ...config, autoScrapeEnabled: e.target.checked })
                }
              />
              <span>
                {config.scrapeIntervalHours === 0
                  ? "Tự động quét tin mới liên tục (Tức thời)"
                  : `Tự động cào mới khi đủ ${config.scrapeIntervalHours}h`}
              </span>
            </label>
            <label className="switch-row" style={{ fontSize: 12.5 }}>
              <input
                type="checkbox"
                checked={config.clickableLinks}
                onChange={(e) =>
                  applyAndSaveNow({ ...config, clickableLinks: e.target.checked })
                }
              />
              <span>Cho bấm vào tin mở bài báo gốc</span>
            </label>
          </div>
        </div>

        {/* Scraped Headlines List with 1-Click Hide/Show */}
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 8,
            }}
          >
            <strong style={{ fontSize: 13.5 }}>
              Các tin Giáo dục đang cào được ({config.scrapedItems.length} tin)
            </strong>
            <span className="muted">
              Tự động đồng bộ cho cả dải chữ đỏ đầu trang và cột Điểm tin Giáo dục có ảnh bên phải khung Đăng nhập
            </span>
          </div>

          {config.scrapedItems.length === 0 ? (
            <div className="empty-state">
              Chưa có dữ liệu tin cào. Hãy bấm nút &ldquo;🔄 Cào tin Giáo dục mới ngay&rdquo; ở góc trên bên phải để lấy loạt tin đầu tiên.
            </div>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {config.scrapedItems.map((item) => {
                const isHidden = config.hiddenScrapedIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    style={{
                      display: "grid",
                      gridTemplateColumns: item.imageUrl
                        ? "52px auto minmax(0, 1fr) auto"
                        : "auto minmax(0, 1fr) auto",
                      gap: 10,
                      alignItems: "center",
                      padding: "8px 12px",
                      borderRadius: 10,
                      border: "1px solid #e2e8f0",
                      background: isHidden ? "#f1f5f9" : "#ffffff",
                      opacity: isHidden ? 0.6 : 1,
                    }}
                  >
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        style={{
                          width: 52,
                          height: 36,
                          objectFit: "cover",
                          borderRadius: 6,
                          border: "1px solid #e2e8f0",
                          background: "#f8fafc",
                        }}
                      />
                    ) : null}

                    <span
                      style={{
                        borderRadius: 6,
                        padding: "3px 8px",
                        background: "#fee2e2",
                        color: "#b91c1c",
                        fontSize: 11.5,
                        fontWeight: 800,
                        whiteSpace: "nowrap",
                      }}
                    >
                      {item.source}
                    </span>

                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: 13,
                          color: "#0f172a",
                          textDecoration: isHidden ? "line-through" : "none",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                        title={item.title}
                      >
                        {item.title}
                      </div>
                      {item.summary ? (
                        <div
                          style={{
                            fontSize: 11.5,
                            color: "#64748b",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            marginTop: 1,
                          }}
                          title={item.summary}
                        >
                          {item.summary}
                        </div>
                      ) : null}
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      {item.link ? (
                        <a
                          href={item.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: "#0284c7",
                            textDecoration: "none",
                            padding: "4px 8px",
                          }}
                        >
                          Bài gốc ↗
                        </a>
                      ) : null}
                      <button
                        type="button"
                        className={`button ${isHidden ? "" : "secondary"}`}
                        onClick={() => handleToggleHideNews(item.id)}
                        style={{ minHeight: 32, padding: "0 10px", fontSize: 12 }}
                      >
                        {isHidden ? "Hiện lại" : "Ẩn tin"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── CARD 3: PINNED EDUPLAN AI / ADMIN MESSAGES EDITOR ── */}
      <div className="card form-card">
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 900 }}>
              Danh sách nội dung cố định của Tool / Admin ({config.messages.length} dòng)
            </h2>
            <p className="muted" style={{ margin: "2px 0 0" }}>
              Hệ thống tự động gắn nhãn <strong>[EduPlan - AI]</strong> phía trước mỗi dòng của Tool khi chạy đan xen với tin Giáo dục tự cào trên trang chủ.
            </p>
          </div>

          <button
            type="button"
            className="button secondary"
            onClick={handleRestoreDefaults}
            style={{ fontSize: 12.5, fontWeight: 700 }}
          >
            ↺ Khôi phục bộ nội dung Tiểu học mặc định
          </button>
        </div>

        <div
          style={{
            display: "flex",
            gap: 8,
            marginBottom: 14,
            padding: 12,
            borderRadius: 12,
            background: "#FEF2F2",
            border: "1px solid #FECACA",
          }}
        >
          <input
            className="input"
            placeholder="Nhập thêm dòng thông báo mới của Admin rồi nhấn Enter..."
            value={newLine}
            onChange={(e) => setNewLine(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddLine();
              }
            }}
            style={{ background: "#ffffff" }}
          />
          <button
            type="button"
            className="button"
            disabled={!newLine.trim()}
            onClick={handleAddLine}
            style={{
              whiteSpace: "nowrap",
              background: "#DC2626",
              minHeight: 40,
              padding: "0 16px",
              fontWeight: 800,
            }}
          >
            + Thêm &amp; Lưu ngay
          </button>
        </div>

        {loading ? (
          <p className="muted">Đang tải danh sách nội dung...</p>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {config.messages.map((line, idx) => (
              <div
                key={idx}
                style={{
                  display: "grid",
                  gridTemplateColumns: "36px minmax(0, 1fr) auto",
                  gap: 8,
                  alignItems: "center",
                  padding: "8px 10px",
                  borderRadius: 12,
                  border: "1px solid #e2e8f0",
                  background: "#f8fafc",
                }}
              >
                <span
                  style={{
                    display: "inline-flex",
                    height: 28,
                    width: 28,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 8,
                    background: "#fee2e2",
                    color: "#b91c1c",
                    fontSize: 12,
                    fontWeight: 800,
                  }}
                >
                  {idx + 1}
                </span>

                <input
                  className="input"
                  value={line}
                  onChange={(e) => handleUpdateLine(idx, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void persistImmediately(latestConfigRef.current);
                    }
                  }}
                  aria-label={`Nội dung chạy dòng ${idx + 1}`}
                  style={{ background: "#ffffff", fontWeight: 600, color: "#0f172a" }}
                />

                <div style={{ display: "flex", gap: 4 }}>
                  <button
                    type="button"
                    className="button secondary"
                    disabled={idx === 0}
                    onClick={() => handleMoveLine(idx, -1)}
                    title="Đẩy lên trên"
                    style={{ minWidth: 34, minHeight: 36, padding: "0 8px" }}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    disabled={idx === config.messages.length - 1}
                    onClick={() => handleMoveLine(idx, 1)}
                    title="Đẩy xuống dưới"
                    style={{ minWidth: 34, minHeight: 36, padding: "0 8px" }}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="button danger"
                    onClick={() => handleDeleteLine(idx)}
                    title="Xóa dòng này"
                    style={{ minWidth: 36, minHeight: 36, padding: "0 10px" }}
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
