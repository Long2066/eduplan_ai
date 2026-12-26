import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EducationNewsReel } from "@/components/education-news-reel";
import { FeaturesShowcaseModal } from "@/components/features-showcase-modal";
import { GuideModal } from "@/components/guide-modal";
import { HeaderMarqueeBar } from "@/components/header-marquee-bar";
import { LessonShowcaseTicker } from "@/components/lesson-showcase-ticker";
import {
  DEFAULT_HEADER_LED_CONFIG,
  DEFAULT_HEADER_LED_MESSAGES,
  HEADER_LED_SCHEMA_VERSION,
  LIVE_REALTIME_SCRAPE_COOLDOWN_MS,
  buildEffectiveMarqueeEntries,
  decodeVietnameseHtmlEntities,
  isHeaderLedScrapeDue,
  normalizeHeaderLedConfig,
  normalizeScrapedNewsItems,
  withToolBrandPrefix,
} from "@shared/header-led-contract";
import {
  parseAndFilterRssXml,
  scoreEducationHeadline,
  scrapeLatestVietnameseEducationNews,
} from "@shared/education-news-scraper";

describe("header-led-contract, real-time scraper, Frameless News & KHBD Streams", () => {
  it("upgrades legacy v1, v2 & v3 Firestore docs to schemaVersion=4 logo-synced manual_only 12s defaults", () => {
    const legacyV1 = normalizeHeaderLedConfig({
      enabled: true,
      messages: ["Hiện tại đang là bản thử nghiệm"],
      theme: "red",
      durationSeconds: 50,
    });

    expect(legacyV1.schemaVersion).toBe(HEADER_LED_SCHEMA_VERSION);
    expect(legacyV1.theme).toBe("blue");
    expect(legacyV1.sourceMode).toBe("manual_only");
    expect(legacyV1.autoScrapeEnabled).toBe(false);
    expect(legacyV1.durationSeconds).toBe(12);
    expect(legacyV1.messages).toEqual(DEFAULT_HEADER_LED_MESSAGES);

    const legacyV3 = normalizeHeaderLedConfig({
      schemaVersion: 3,
      enabled: true,
      messages: ["Câu tùy chỉnh của Admin"],
      sourceMode: "hybrid",
      autoScrapeEnabled: true,
      theme: "red",
      durationSeconds: 18,
    });
    expect(legacyV3.schemaVersion).toBe(4);
    expect(legacyV3.theme).toBe("blue");
    expect(legacyV3.sourceMode).toBe("manual_only");
    expect(legacyV3.autoScrapeEnabled).toBe(false);
    expect(legacyV3.durationSeconds).toBe(12);
    expect(legacyV3.messages).toEqual(["Câu tùy chỉnh của Admin"]);
  });

  it("enforces continuous real-time scrape cooldown (3 minutes) when scrapeIntervalHours=0 and scraping is enabled", () => {
    const baseMs = Date.parse("2026-12-23T08:00:00.000Z");
    const freshConfig = {
      ...DEFAULT_HEADER_LED_CONFIG,
      sourceMode: "hybrid" as const,
      autoScrapeEnabled: true,
      scrapeIntervalHours: 0,
      lastScrapedAt: "2026-12-23T08:00:00.000Z",
      scrapedItems: [
        {
          id: "n1",
          title: "Tăng cường chuyển đổi số trong trường tiểu học",
          source: "Báo GD&TĐ",
          link: "https://giaoducthoidai.vn/test",
          publishedAt: "2026-12-23T07:59:00.000Z",
          imageUrl: "https://cdn.giaoducthoidai.vn/thumb.jpg",
          summary: "Triển khai đồng bộ học liệu số tại các trường tiểu học.",
        },
      ],
    };

    // Within 3-minute anti-burst window -> NOT due yet
    expect(isHeaderLedScrapeDue(freshConfig, baseMs + 60_000)).toBe(false);
    // Right at 3 minutes -> immediately DUE for real-time refresh!
    expect(
      isHeaderLedScrapeDue(freshConfig, baseMs + LIVE_REALTIME_SCRAPE_COOLDOWN_MS),
    ).toBe(true);
    // When manual_only -> never auto-scrapes
    expect(
      isHeaderLedScrapeDue({ ...freshConfig, sourceMode: "manual_only" }, baseMs + 99 * 3600_000),
    ).toBe(false);
  });

  it("sorts strictly by newest breaking publication time first while filtering out negative news", async () => {
    expect(
      scoreEducationHeadline("Cô giáo dùng hình ảnh ma quỷ dọa trẻ ăn, cơ sở mầm non xin lỗi"),
    ).toBeLessThan(0);

    const fakeXml = `
      <rss><channel>
        <item>
          <title>Bộ Giáo dục và Đào tạo hướng dẫn tích hợp năng lực số sách giáo khoa tiểu học GDPT 2018</title>
          <link>https://giaoducthoidai.vn/tin-hom-qua</link>
          <description><![CDATA[<img src="https://cdn.giaoducthoidai.vn/old.jpg" />Tin đăng ngày hôm qua có rất nhiều từ khóa ưu tiên.]]></description>
          <pubDate>${new Date(Date.now() - 20 * 3600_000).toUTCString()}</pubDate>
        </item>
        <item>
          <title>Trường học toàn quốc triển khai hoạt động giáo dục trải nghiệm mới cho học sinh</title>
          <link>https://vietnamnet.vn/tin-vua-moi-ra</link>
          <description><![CDATA[<img src="https://cdn.vietnamnet.vn/new.jpg" />Bản tin vừa mới xuất bản cách đây 2 phút trên báo chính thống.]]></description>
          <pubDate>${new Date(Date.now() - 2 * 60_000).toUTCString()}</pubDate>
        </item>
      </channel></rss>
    `;

    const mockFetch = (async () =>
      new Response(fakeXml, { status: 200 })) as unknown as typeof fetch;

    const results = await scrapeLatestVietnameseEducationNews(6, mockFetch);
    expect(results.length).toBeGreaterThanOrEqual(2);
    // Breaking news from 2 minutes ago MUST rank #1 ahead of yesterday's higher-keyword article!
    expect(results[0]?.link).toBe("https://vietnamnet.vn/tin-vua-moi-ra");
    expect(results[1]?.link).toBe("https://giaoducthoidai.vn/tin-hom-qua");
  });

  it("parses RSS XML, extracts signed imageUrl & clean summary, and blocks Google News redirect links", () => {
    const sampleXml = `
      <rss><channel>
        <item>
          <title><![CDATA[Đẩy mạnh ứng dụng AI và học liệu số trong dạy học tiểu học - Báo Giáo dục và Thời đại]]></title>
          <link>https://giaoducthoidai.vn/bai-1</link>
          <description><![CDATA[<a href="https://giaoducthoidai.vn/bai-1"><img src="https://i1-vnexpress.vnecdn.net/2026/12/23/edu.jpg?w=1200&amp;h=0&amp;s=abc123" /></a></br>Các trường tiểu học tích cực ứng dụng học liệu số và công cụ AI hỗ trợ giáo viên thiết kế bài dạy sinh động.]]></description>
          <pubDate>Wed, 23 Dec 2026 06:00:00 GMT</pubDate>
        </item>
        <item>
          <title>Bộ Giáo dục và Đào tạo hướng dẫn chuyển đổi số trường tiểu học</title>
          <link>https://news.google.com/rss/articles/CBMiFakeGoogleRedirect</link>
          <enclosure url="https://cdn.vietnamnet.vn/edu-thumb.webp" type="image/webp" />
          <description>Hướng dẫn mới về khung năng lực số cấp tiểu học.</description>
          <pubDate>Wed, 23 Dec 2026 06:00:00 GMT</pubDate>
        </item>
      </channel></rss>
    `;

    const parsed = parseAndFilterRssXml(sampleXml, "Tin Giáo dục", 4, Date.parse("2026-12-23T08:00:00Z"));
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.imageUrl).toBe(
      "https://i1-vnexpress.vnecdn.net/2026/12/23/edu.jpg?w=1200&h=0&s=abc123",
    );
    expect(parsed[1]?.link).toBe("");

    const entries = buildEffectiveMarqueeEntries({
      ...DEFAULT_HEADER_LED_CONFIG,
      sourceMode: "hybrid",
      scrapedItems: parsed,
    });
    expect(entries[0]?.isNews).toBe(true);
    expect(entries[1]?.isNews).toBe(false);
    expect(entries[1]?.text.startsWith("[EduPlan - AI] ")).toBe(true);
  });

  it("prefixes tool lines with [EduPlan - AI] without duplicating and decodes named Vietnamese HTML entities", () => {
    expect(withToolBrandPrefix("Tích hợp trọn bộ 56 SGK & 56 SGV lớp 1–5")).toBe(
      "[EduPlan - AI] Tích hợp trọn bộ 56 SGK & 56 SGV lớp 1–5",
    );
    expect(withToolBrandPrefix("[EduPlan - AI] Đã có nhãn sẵn")).toBe(
      "[EduPlan - AI] Đã có nhãn sẵn",
    );
    expect(withToolBrandPrefix("EduPlan AI: Hỗ trợ 12 môn")).toBe(
      "[EduPlan - AI] Hỗ trợ 12 môn",
    );

    const dirty =
      "SV ĐH Duy T&acirc;n gi&agrave;nh nhiều giải tại Olympic Tin học Sinh vi&ecirc;n &amp;atilde;";
    expect(decodeVietnameseHtmlEntities(dirty)).toBe(
      "SV ĐH Duy Tân giành nhiều giải tại Olympic Tin học Sinh viên ã",
    );

    const normalized = normalizeScrapedNewsItems([
      {
        id: "tn-1",
        title: "SV ĐH Duy T&acirc;n gi&agrave;nh nhiều giải tại Olympic Tin học Sinh vi&ecirc;n",
        summary: "Sinh vi&ecirc;n Đại học Duy T&acirc;n đ&atilde; gi&agrave;nh 5 giải thưởng",
        source: "Thanh Niên",
        link: "https://thanhnien.vn/test",
        publishedAt: "2026-12-23T08:00:00.000Z",
      },
    ]);
    expect(normalized[0]?.title).toBe(
      "SV ĐH Duy Tân giành nhiều giải tại Olympic Tin học Sinh viên",
    );
    expect(normalized[0]?.summary).toBe(
      "Sinh viên Đại học Duy Tân đã giành 5 giải thưởng",
    );
  });

  it("renders the centered logo-synced announcement bar with EduPlan - AI badge and smooth transitions", () => {
    const html = renderToStaticMarkup(<HeaderMarqueeBar />);
    expect(html).toContain("EduPlan - AI");
    expect(html).toContain("Công văn 2345/BGDĐT-GDTH");
    expect(html).toContain("justify-center");
    expect(html).toContain("text-[#0F2A6B]");
    expect(html).toContain("bg-[#1D4ED8]");
    expect(html).not.toContain("will-change-transform");
    expect(html).not.toContain("Thanh Niên");
  });

  it("renders frameless Legal & Pedagogy Standards reel (Method 1) and LessonShowcaseTicker without off-topic web news", () => {
    const stdHtml = renderToStaticMarkup(<EducationNewsReel />);
    expect(stdHtml).toContain("edu-news-vertical-mask");
    expect(stdHtml).toContain("CV 2345/BGDĐT-GDTH");
    expect(stdHtml).toContain("TT 02/2025/TT-BGDĐT");
    expect(stdHtml).toContain("TT 27/2020/TT-BGDĐT");
    expect(stdHtml).toContain("CT GDPT 2018");
    expect(stdHtml).not.toContain("VietNamNet");
    expect(stdHtml).not.toContain("Thanh Niên");

    const khbdHtml = renderToStaticMarkup(<LessonShowcaseTicker />);
    expect(khbdHtml).toContain("KẾ HOẠCH BÀI DẠY");
    expect(khbdHtml).not.toContain("Tạm dừng đọc");
    expect(khbdHtml).not.toContain("Chuẩn CV 2345");
    expect(khbdHtml).not.toContain("Tiếp theo:");
  });

  it("renders the upgraded animated FeaturesShowcaseModal and 4-step GuideModal", () => {
    const featuresHtml = renderToStaticMarkup(
      <FeaturesShowcaseModal isOpen={true} onClose={() => undefined} />,
    );
    expect(featuresHtml).toContain("4 Trụ cột tạo Kế hoạch bài dạy Tiểu học chuẩn xác");
    expect(featuresHtml).toContain("1.438 bài dạy");

    const guideHtml = renderToStaticMarkup(<GuideModal isOpen={true} onClose={() => undefined} />);
    expect(guideHtml).toContain("Hướng dẫn soạn giáo án trong 4 bước");
  });
});
