import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ARCHITECTURE_PIPELINE_STAGES,
  EditorialPaperShowcase,
} from "@/components/editorial-paper-showcase";

describe("EditorialPaperShowcase (Style 1B 4-Station Architecture Pipeline)", () => {
  it("renders the 4 connected workflow stations with verified metrics and bridge to A4 KHBD", () => {
    const html = renderToStaticMarkup(<EditorialPaperShowcase />);

    expect(ARCHITECTURE_PIPELINE_STAGES).toHaveLength(4);
    expect(html).toContain("01 · NẠP SÁCH");
    expect(html).toContain("56 SGK/SGV");
    expect(html).toContain("1.438 bài có sẵn");

    expect(html).toContain("02 · SOẠN BÀI");
    expect(html).toContain("35 phút");
    expect(html).toContain("4 Pha · Bảng 2 cột");

    expect(html).toContain("03 · HẬU KIỂM");
    expect(html).toContain("236 mã");
    expect(html).toContain("Quét &amp; Tự sửa lỗi");

    expect(html).toContain("04 · ĐẦU RA");
    expect(html).toContain(".DOCX A4");
    expect(html).toContain("Xuất Word chuẩn in");
    expect(html).toContain("Bản Kế hoạch bài dạy A4 thực tế sinh ra từ quy trình trên");
  });
});
