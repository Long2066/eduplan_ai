import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AuthPanel } from "@/components/auth-panel";

describe("AuthPanel public landing sections & clean login card", () => {
  it("renders clean Login & Register card without any simulated ghost demo cursor", () => {
    const loginHtml = renderToStaticMarkup(<AuthPanel onSessionReady={() => undefined} />);
    expect(loginHtml).toContain("Đăng nhập vào EduPlan AI");
    expect(loginHtml).not.toContain("auth-ghost-cursor");
    expect(loginHtml).not.toContain("Ví dụ thao tác");
    expect(loginHtml).not.toContain("data-ghost-target");

    const regPhoneHtml = renderToStaticMarkup(
      <AuthPanel
        onSessionReady={() => undefined}
        initialMode="register"
        initialMethod="phone"
      />,
    );
    expect(regPhoneHtml).toContain("Mã code khôi phục (6 số)");
    expect(regPhoneHtml).not.toContain("auth-ghost-cursor");
  });

  it("renders full-screen Trang chủ (with Style 1B pipeline), Tính năng, Hướng dẫn, Giới thiệu sections with dynamic hrefs", () => {
    const homeHtml = renderToStaticMarkup(
      <AuthPanel onSessionReady={() => undefined} initialSection="home" />,
    );
    expect(homeHtml).toContain('href="/"');
    expect(homeHtml).toContain('href="/tinh-nang"');
    expect(homeHtml).toContain('href="/huong-dan"');
    expect(homeHtml).toContain('href="/gioi-thieu"');
    expect(homeHtml).toContain("Trang chủ");
    expect(homeHtml).toContain("01 · NẠP SÁCH");
    expect(homeHtml).toContain("236 mã");
    expect(homeHtml).not.toContain("Bảng giá");
    expect(homeHtml).not.toContain('role="dialog"');

    const featuresHtml = renderToStaticMarkup(
      <AuthPanel onSessionReady={() => undefined} initialSection="features" />,
    );
    expect(featuresHtml).toContain("Từ 1 chạm chọn bài đến Giáo án Word A4 chuẩn in");
    expect(featuresHtml).toContain("Chọn thử bài học thật");
    expect(featuresHtml).toContain("1.438 bài");
    expect(featuresHtml).not.toContain('role="dialog"');

    const guideHtml = renderToStaticMarkup(
      <AuthPanel onSessionReady={() => undefined} initialSection="guide" />,
    );
    expect(guideHtml).toContain("Hướng dẫn soạn giáo án chuẩn trong 4 bước");
    expect(guideHtml).not.toContain('role="dialog"');

    const introHtml = renderToStaticMarkup(
      <AuthPanel onSessionReady={() => undefined} initialSection="intro" />,
    );
    expect(introHtml).toContain("Giới thiệu về EduPlan AI");
    expect(introHtml).toContain("Tối ưu hóa thời gian chuẩn bị bài giảng Tiểu học");
    expect(introHtml).not.toContain("Đội ngũ phát triển");
    expect(introHtml).not.toContain('role="dialog"');
  });
});
