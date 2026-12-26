import Image from "next/image";

export function SiteFooter() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="site-footer" aria-label="Chân trang EduPlan AI">
      <div className="site-footer-inner">
        <div className="site-footer-brand">
          <span className="site-footer-logo" aria-hidden="true">
            <Image src="/icon.png" alt="" width={44} height={44} sizes="44px" />
          </span>

          <div className="site-footer-identity">
            <div className="flex items-center gap-2">
              <strong>EduPlan AI</strong>
            </div>
            <span>SOẠN GIÁO ÁN THÔNG MINH</span>
            <p>Tạo kế hoạch bài dạy theo Công văn 2345 bằng AI, nhanh và dễ chỉnh sửa.</p>
          </div>
        </div>

        <div className="site-footer-right flex flex-col items-start sm:items-end gap-1 w-full sm:w-auto">
          <p className="site-footer-copyright">© {currentYear} EduPlan AI</p>
        </div>
      </div>
    </footer>
  );
}
