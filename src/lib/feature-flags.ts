/**
 * Feature flags tập trung để bật/tắt nhanh các thành phần giao diện mà KHÔNG xóa code lõi.
 * - `SHOW_PLANS_MANAGEMENT_UI`: ẩn/hiện mục "Quản lý gói" và hộp thoại nâng cấp gói / PayOS trên giao diện.
 *   Mặc định đang ẩn (`false`). Để bật lại ngay lập tức: đặt `NEXT_PUBLIC_SHOW_PLANS_UI=true` hoặc đổi mặc định thành `true`.
 * - `isPaidPlansEnabled()`: khi `false` (mặc định lúc tạm tắt trả phí), 100% tài khoản mới và cũ
 *   tự động chạy ở gói Miễn phí (không bao giờ rơi vào trạng thái Trả phí/hết hạn), đồng thời vẫn giữ nguyên
 *   dữ liệu lịch sử gói trong Firestore để mở lại sau này chỉ bằng 1 biến môi trường.
 */
export const SHOW_PLANS_MANAGEMENT_UI =
  process.env.NEXT_PUBLIC_SHOW_PLANS_UI === "true";

export function isPaidPlansEnabled(): boolean {
  return (
    process.env.NEXT_PUBLIC_SHOW_PLANS_UI === "true" ||
    process.env.EDUPLAN_ENABLE_PAID_PLANS === "true"
  );
}
