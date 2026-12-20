export type LoaiNoiDung = 'tin' | 'lich_su' | 'sach' | 'anh' | 'video';
export type TrangThai = 'nhap' | 'cho_duyet' | 'da_duyet' | 'tra_lai' | 'go';
export type VaiTro = 'quan_tri_xa' | 'duyet_noi_dung' | 'can_bo_ap' | 'chu_the_ocop' | 'ky_thuat';
export type LoaiDiem = 'di_tich' | 'diem_van_hoa' | 'nha_van_hoa' | 'du_lich' | 'co_so_ocop' | 'cho_dich_vu' | 'co_quan';
export type Kieu = 'noi_dung' | 'diem' | 'san_pham';

export interface Ap { id: number; ma: string; ten: string; thu_tu: number }
export interface HoSoAp extends Ap {
  gioi_thieu: string; so_ho: number | null; so_dan: number | null; dia_chi_nvh: string;
  vi_do: number | null; kinh_do: number | null; anh_bia: string | null; du_lieu_mau: boolean;
}
export interface Toi { id: string; ho_ten: string; vai_tro: VaiTro[]; ap_ma: string | null; ap_id: number | null; ap_ten?: string | null }

interface QuyTrinh {
  id: number; ap_id: number | null; ap_ma: string | null; ap_ten?: string | null;
  trang_thai: TrangThai; ly_do: string | null; nguoi_gui: string; nguoi_gui_ten: string | null;
  nguoi_sua_cuoi: string | null; nguoi_duyet: string | null; ngay_duyet: string | null; ngay_tao: string; ngay_sua: string;
  anh_bia: string | null; nguon: string; du_lieu_mau: boolean;
}
export interface NoiDung extends QuyTrinh {
  loai: LoaiNoiDung; tieu_de: string; tom_tat: string; than_bai: string;
  lich_dang: string | null; lich_go: string | null; ngon_ngu: string; ai_ho_tro: boolean; so_trang: number;
}
export interface NoiDungVao {
  loai: LoaiNoiDung; tieu_de: string; tom_tat: string; than_bai: string; ap_id: number | null;
  lich_dang: string | null; lich_go: string | null; ngon_ngu: string; ai_ho_tro: boolean; anh_bia: string | null; nguon: string;
}
export interface Diem extends QuyTrinh {
  loai: LoaiDiem; ten: string; mo_ta: string; dia_chi: string; vi_do: number; kinh_do: number;
  gio_mo_cua: string; lien_he: string; cong_khai_lien_he: boolean;
}
export type DiemVao = Pick<Diem, 'loai' | 'ten' | 'mo_ta' | 'ap_id' | 'dia_chi' | 'vi_do' | 'kinh_do' | 'gio_mo_cua' | 'lien_he' | 'cong_khai_lien_he' | 'anh_bia' | 'nguon'>;
export interface SanPham extends QuyTrinh {
  ten: string; chu_the: string; diem_id: number | null; diem_ten: string | null; hang_sao: number | null; nam_cong_nhan: number | null;
  mua_vu: string; mo_ta: string; gia_tham_khao: string; lien_he: string; cong_khai_lien_he: boolean;
}
export type SanPhamVao = Pick<SanPham, 'ten' | 'chu_the' | 'ap_id' | 'diem_id' | 'hang_sao' | 'nam_cong_nhan' | 'mua_vu' | 'mo_ta' | 'gia_tham_khao' | 'lien_he' | 'cong_khai_lien_he' | 'anh_bia' | 'nguon'>;
export interface TrangSach { so_trang?: number; tieu_de: string; noi_dung: string; anh: string | null; chu_thich: string }
export interface MucCho {
  kieu: Kieu; id: number; loai: string; tieu_de: string; tom_tat: string; ap_id: number | null; ap_ten: string | null;
  nguoi_gui: string; nguoi_gui_ten: string | null; nguoi_sua_cuoi: string | null; ngay_sua: string; du_lieu_mau: boolean;
}
export interface DongTongQuan {
  id: number; ma: string; ten: string; so_ho: number | null; so_dan: number | null; co_gioi_thieu: boolean; co_vi_tri: boolean;
  noi_dung_da_dang: number; diem_da_dang: number; san_pham_da_dang: number; cho_duyet: number; tra_lai: number; nhap: number;
  cap_nhat_cuoi: string | null;
}
export interface TongQuan {
  ap: DongTongQuan[];
  tong: null | {
    noi_dung_chung: number; cho_duyet: number; noi_dung_da_dang: number; sach_da_dang: number; diem_da_dang: number;
    san_pham_da_dang: number; ocop_da_dang: number; cho_lau_nhat: string | null;
  };
}
export interface DongNhatKy { id: number; thoi_diem: string; nguoi: string; nguoi_ten: string | null; hanh_dong: string; doi_tuong: string }

export const TEN_LOAI: Record<LoaiNoiDung, string> = {
  tin: 'Tin tức', lich_su: 'Lịch sử, truyền thống', sach: 'Sách điện tử', anh: 'Album ảnh', video: 'Video',
};
export const TEN_LOAI_DIEM: Record<LoaiDiem, string> = {
  di_tich: 'Di tích', diem_van_hoa: 'Điểm văn hóa', nha_van_hoa: 'Nhà văn hóa ấp', du_lich: 'Điểm du lịch',
  co_so_ocop: 'Cơ sở sản xuất, OCOP', cho_dich_vu: 'Chợ, dịch vụ', co_quan: 'Cơ quan, hành chính công',
};
export const TEN_TRANG_THAI: Record<TrangThai, string> = {
  nhap: 'Bản nháp', cho_duyet: 'Chờ duyệt', da_duyet: 'Đã đăng', tra_lai: 'Bị trả lại', go: 'Đã gỡ',
};
export const TEN_KIEU: Record<Kieu, string> = { noi_dung: 'Nội dung', diem: 'Điểm bản đồ', san_pham: 'Sản phẩm' };
export const TEN_VAI_TRO: Record<VaiTro, string> = {
  quan_tri_xa: 'Quản trị xã', duyet_noi_dung: 'Duyệt nội dung', can_bo_ap: 'Cán bộ ấp', chu_the_ocop: 'Chủ thể OCOP', ky_thuat: 'Kỹ thuật',
};
export const laNguoiDuyet = (t: Toi) => t.vai_tro.includes('quan_tri_xa') || t.vai_tro.includes('duyet_noi_dung');

const VN = 'Asia/Ho_Chi_Minh';
/** Ngày dd/mm/yyyy hh:mm theo giờ Việt Nam. */
export function ngayGio(iso: string | null): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: VN }).format(new Date(iso));
}
export function ngay(iso: string | null): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: VN }).format(new Date(iso));
}
/** "3 giờ trước", "2 ngày trước". */
export function truoc(iso: string | null, bayGio = Date.now()): string {
  if (!iso) return '';
  const phut = Math.max(0, Math.round((bayGio - new Date(iso).getTime()) / 60000));
  if (phut < 60) return `${phut} phút trước`;
  if (phut < 60 * 24) return `${Math.round(phut / 60)} giờ trước`;
  return `${Math.round(phut / 1440)} ngày trước`;
}
export const so = (n: number | null | undefined) => (n == null ? '—' : new Intl.NumberFormat('vi-VN').format(n));
