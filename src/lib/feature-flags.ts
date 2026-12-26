/**
 * Feature flags tập trung để bật/tắt nhanh các thành phần giao diện mà KHÔNG xóa code lõi.
 * - `SHOW_PLANS_MANAGEMENT_UI`: ẩn/hiện mục "Quản lý gói" và hộp thoại nâng cấp gói / PayOS trên giao diện.
 *   Mặc định đang ẩn (`false`). Để bật lại ngay lập tức: đặt `NEXT_PUBLIC_SHOW_PLANS_UI=true` hoặc đổi mặc định thành `true`.
 */
export const SHOW_PLANS_MANAGEMENT_UI =
  process.env.NEXT_PUBLIC_SHOW_PLANS_UI === "true";
