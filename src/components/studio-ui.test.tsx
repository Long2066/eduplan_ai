import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { StudioEmptyPreview } from "@/components/studio-empty-preview";
import { PedagogyAuditCard } from "@/components/pedagogy-audit-card";
import { PreviewToolbar } from "@/components/preview-toolbar";
import { LessonPreview } from "@/components/lesson-preview";
import { LessonForm } from "@/components/lesson-form";
import { TaphuanLessonSelector } from "@/components/taphuan-lesson-selector";
import { LiveGenerationPipeline } from "@/components/live-generation-pipeline";
import { StudioHeroBanner } from "@/components/studio-hero-banner";
import { stagedJobToLiveProgress } from "@/lib/generation/live-progress";
import { humanizeAuditIssue } from "@/lib/pedagogy-audit-presentation";
import { defaultLessonInput } from "@/lib/defaults";
import { SAMPLE_DEMO_AUDIT, SAMPLE_DEMO_LESSON } from "@/lib/sample-lesson";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

describe("EduPlan AI Studio UI Overhaul", () => {
  it("renders authoritative Studio Overview with 56 SGK/SGV metrics and sample CTA when empty", () => {
    const html = renderToStaticMarkup(
      <StudioEmptyPreview onLoadSampleLesson={vi.fn()} />,
    );
    expect(html).toContain("56 SGK + 56 SGV");
    expect(html).toContain("1.438 bài học");
    expect(html).toContain("Xem thử giáo án mẫu");
  });

  it("switches StudioEmptyPreview to Live Textbook & SGV Inspector when SGK pages are loaded", () => {
    const html = renderToStaticMarkup(
      <StudioEmptyPreview
        uploadedAssets={[
          {
            id: "a1",
            name: "lop-4-toan-tap-2-trang-53.jpg",
            type: "image",
            order: 1,
            dataUrl: "data:image/jpeg;base64,AAAA",
            taphuanPage: 53,
          },
        ]}
        selectedLesson={{
          title: "Bài 54. Phân số và phép chia số tự nhiên",
          bookTitle: "SGK Toán 4, tập hai",
          sgkRange: "tr. 52–55",
          sgvRange: "tr. 208–210",
          sgvPageCount: 3,
        }}
        useTeacherGuide
      />,
    );
    expect(html).toContain("Đã nạp 1 trang SGK");
    expect(html).toContain("SGV tự động đối chiếu");
    expect(html).toContain("Bài 54. Phân số và phép chia số tự nhiên");
  });

  it("renders executive PedagogyAuditCard with verified CV 2345 status and SGV source pill", () => {
    const html = renderToStaticMarkup(
      <PedagogyAuditCard
        audit={SAMPLE_DEMO_AUDIT}
        sgkPageCount={4}
        sgvRange="tr. 208–210"
      />,
    );
    expect(html).toContain("Đạt kiểm định sư phạm CV 2345");
    expect(html).toContain("SGK: 4 trang");
    expect(html).toContain("Đối chiếu SGV (tr. 208–210)");
    expect(html).toContain("Chi tiết kiểm định (5)");
  });

  it("renders PreviewToolbar with period jump buttons, SGK comparison toggle, and Export Word CTA", () => {
    const html = renderToStaticMarkup(
      <PreviewToolbar
        onExportWord={vi.fn()}
        periodNumbers={[1, 2]}
        canCompareSgk
        isComparingSgk={false}
        onToggleCompareSgk={vi.fn()}
      />,
    );
    expect(html).toContain("Tiết 1");
    expect(html).toContain("Tiết 2");
    expect(html).toContain("Đối chiếu SGK gốc");
    expect(html).toContain("Xuất Word (.docx)");
  });

  it("renders sample lesson cleanly in LessonPreview with side-by-side SGK reference panel when enabled", () => {
    const html = renderToStaticMarkup(
      <LessonPreview
        lesson={SAMPLE_DEMO_LESSON}
        showSgkComparison
        uploadedAssets={[
          {
            id: "sgk-53",
            name: "Toán 4 Tập 2 - Trang 53.jpg",
            type: "image",
            order: 1,
            dataUrl: "data:image/jpeg;base64,AAAA",
            taphuanPage: 53,
          },
        ]}
      />,
    );
    expect(html).toContain("SGK gốc đối chiếu");
    expect(html).toContain("PHÂN SỐ VÀ PHÉP CHIA SỐ TỰ NHIÊN");
    expect(html).toContain("period-page-1");
  });

  it("renders clean LessonForm toggle label without duplicate (SGV) and neutral lesson catalog header", () => {
    const formHtml = renderToStaticMarkup(
      <LessonForm
        input={{ ...defaultLessonInput, grade: "Lớp 1", subject: "Toán", useTeacherGuide: false }}
        errors={{}}
        isGenerating={false}
        generationUsageLabel="Còn 5 lượt"
        onChange={vi.fn()}
        onGenerate={vi.fn()}
      />,
    );
    expect(formHtml).toContain("Tự động đối chiếu Sách giáo viên");
    expect(formHtml).not.toContain("Tự động đối chiếu Sách giáo viên (SGV)");

    const selectorHtml = renderToStaticMarkup(
      <TaphuanLessonSelector
        grade="Lớp 1"
        subject="Toán"
        bookVolume="Tập một"
        useTeacherGuide={false}
        uploadedCount={0}
        isBusy={false}
        currentBook={null}
        onBookVolumeChange={vi.fn()}
        onToggleTeacherGuide={vi.fn()}
        onLessonAutoLoaded={vi.fn(async () => {})}
        onOpenManualPicker={vi.fn()}
        onUploadFromDevice={vi.fn()}
      />,
    );
    expect(selectorHtml).toContain("Danh mục bài học");
    expect(selectorHtml).not.toContain("SGK + SGV tự động");
    expect(selectorHtml).not.toContain("+ SGV");
  });

  it("humanizes internal audit codes and renders live 5-station generation pipeline for all subjects", () => {
    expect(
      humanizeAuditIssue("TV-ANS-01 Luyện tập: Bài tập cần từ cụ thể nhưng expectedAnswer chưa ghi đủ đáp án."),
    ).toBe("Luyện tập: Bài tập cần từ cụ thể nhưng đáp án dự kiến chưa ghi đủ đáp án.");
    expect(
      humanizeAuditIssue("TV-PAIR-02 Khám phá: hành động GV/HS chưa ăn khớp."),
    ).toBe("Khám phá: hành động GV/HS chưa ăn khớp.");

    const pipelineHtml = renderToStaticMarkup(
      <LiveGenerationPipeline
        progress={{
          stage: "draft",
          percent: 58,
          label: "Soạn kịch bản Tiếng Việt — Tiết 1/2",
          detail: "Đang soạn lời dẫn GV, thao tác HS cho Tiết 1...",
          periodNumber: 1,
          totalPeriods: 2,
          subject: "Tiếng Việt",
          lessonTitle: "Bài 6: O o",
        }}
        history={[
          {
            stage: "ocr",
            percent: 10,
            label: "Quét OCR & nhận diện ngữ liệu SGK",
            detail: "Đã quét 2 trang SGK",
            elapsedSeconds: 3,
          },
        ]}
        input={{ grade: "Lớp 1", subject: "Tiếng Việt", lessonTitle: "Bài 6: O o", periods: 2, duration: 35 }}
        useTeacherGuide
      />,
    );
    expect(pipelineHtml).toContain("Quét OCR SGK");
    expect(pipelineHtml).toContain("Đối chiếu SGV");
    expect(pipelineHtml).toContain("Tiến trình CV 2345");
    expect(pipelineHtml).toContain("Soạn bảng GV–HS");
    expect(pipelineHtml).toContain("Hậu kiểm &amp; Tối ưu");
    expect(pipelineHtml).toContain("Bài 6: O o");
    expect(pipelineHtml).toContain("Âm vần &amp; Mẫu chữ 5 ô li");
  });

  it("renders GPT 4-layer StudioHeroBanner with rotating Dong Son drum and both wings", () => {
    const html = renderToStaticMarkup(<StudioHeroBanner />);
    expect(html).toContain("SOẠN KẾ HOẠCH");
    expect(html).toContain("BÀI DẠY");
    expect(html).toContain("Công văn 2345/BGDĐT-GDTH");
    expect(html).toContain("Chương trình GDPT 2018");
    expect(html).toContain("Xuất Word (.docx)");
    expect(html).toContain("studio-drum-spin");
    expect(html).toContain("studio-banner-left.webp");
    expect(html).toContain("studio-banner-right.webp");
  });

  it("maps staged generation job updates cleanly into unified LiveGenerationPipeline with cancel button", () => {
    const mapped = stagedJobToLiveProgress({
      status: "running",
      currentStage: "period-generation",
      progress: {
        percent: 62,
        message: "Đã tạo song song đến tiết 2/4.",
        currentPeriod: 2,
        totalPeriods: 4,
      },
      stageCursor: { position: 2, total: 4 },
      inputSummary: { subject: "Mĩ thuật", grade: "Lớp 5", lessonTitle: "Gia đình", periods: 4 },
    });
    expect(mapped.stage).toBe("draft");
    expect(mapped.percent).toBe(62);
    expect(mapped.periodNumber).toBe(2);
    expect(mapped.totalPeriods).toBe(4);

    const html = renderToStaticMarkup(
      <LiveGenerationPipeline
        progress={mapped}
        history={[{ ...mapped, elapsedSeconds: 45 }]}
        input={{ grade: "Lớp 5", subject: "Mĩ thuật", lessonTitle: "Gia đình", periods: 4, duration: 35 }}
        onCancel={() => undefined}
        stagedNote="Giữ tab trình duyệt mở để tiến trình chạy liên tục."
      />,
    );
    expect(html).toContain("62%");
    expect(html).toContain("Tiết 2/4");
    expect(html).toContain("Hủy yêu cầu");
    expect(html).toContain("Giữ tab trình duyệt mở");
  });
});
