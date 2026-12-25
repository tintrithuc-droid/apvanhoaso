/**
 * Kiểu dữ liệu của bộ hướng dẫn sử dụng gắn trong phần mềm.
 *
 * Nội dung chỉ là dữ liệu (không phụ thuộc React) để trang quản trị và trang công khai
 * dùng chung một nguồn, và để kiểm thử được bằng node:test.
 * Trong chuỗi chữ: **đậm** là tên nút, tên mục trên giao diện; *nghiêng* là thông báo, trạng thái.
 */

/** Mã từng cuốn hướng dẫn: một cuốn chung và sáu cuốn theo vai trò. */
export type MaCuon = 'bat-dau' | 'nguoi-dan' | 'can-bo-ap' | 'duyet' | 'quan-tri' | 'ky-thuat' | 'ocop';

/** Vai trò tài khoản trong phần mềm (trùng với vai trò trên Keycloak). */
export type VaiTro = 'quan_tri_xa' | 'duyet_noi_dung' | 'can_bo_ap' | 'chu_the_ocop' | 'ky_thuat';

export type LoaiLuuY = 'luu-y' | 'quan-trong' | 'meo';

export type Khoi =
  | { loai: 'doan'; chu: string }
  | { loai: 'buoc'; ds: string[] }
  | { loai: 'ds'; ds: string[] }
  | { loai: 'luu-y'; muc: LoaiLuuY; ds: string[] }
  | { loai: 'bang'; cot: string[]; dong: string[][] };

export interface Muc {
  /** Định danh ổn định trong cuốn (dùng làm neo liên kết từ trang chức năng). */
  id: string;
  tieuDe: string;
  khoi: Khoi[];
}

export interface Cuon {
  ma: MaCuon;
  /** Tên ngắn trên thẻ chọn, ví dụ "Cán bộ ấp". */
  ten: string;
  /** Ai đọc cuốn này. */
  danhCho: string;
  /** Một câu nói cuốn này giúp làm gì. */
  tomTat: string;
  muc: Muc[];
}

/** Tên gọi theo đơn vị (xã/phường/đặc khu; ấp/khu vực/khóm…) để nội dung không viết cứng. */
export interface TenGoiHd { capTren: string; CapTren: string; coSo: string; CoSo: string }

export const TEN_LUU_Y: Record<LoaiLuuY, string> = { 'luu-y': 'Lưu ý', 'quan-trong': 'Quan trọng', meo: 'Mẹo' };
