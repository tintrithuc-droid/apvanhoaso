export type LoaiNoiDung = 'tin' | 'lich_su' | 'sach' | 'anh' | 'video';
export type TrangThai = 'nhap' | 'cho_duyet' | 'da_duyet' | 'tra_lai' | 'go';
export type VaiTro = 'quan_tri_xa' | 'duyet_noi_dung' | 'can_bo_ap' | 'chu_the_ocop' | 'ky_thuat';

export interface Ap { id: number; ma: string; ten: string; thu_tu: number }
export interface Toi { id: string; ho_ten: string; vai_tro: VaiTro[]; ap_ma: string | null; ap_id: number | null }
export interface NoiDung {
  id: number; loai: LoaiNoiDung; tieu_de: string; tom_tat: string; than_bai: string;
  ap_id: number | null; ap_ma: string | null; trang_thai: TrangThai; ly_do: string | null;
  nguoi_gui: string; nguoi_gui_ten: string | null; nguoi_sua_cuoi: string | null; nguoi_duyet: string | null;
  ngay_duyet: string | null; lich_dang: string | null; lich_go: string | null;
  ngon_ngu: string; ai_ho_tro: boolean; ngay_tao: string; ngay_sua: string;
}
export interface NoiDungVao {
  loai: LoaiNoiDung; tieu_de: string; tom_tat: string; than_bai: string; ap_id: number | null;
  lich_dang: string | null; lich_go: string | null; ngon_ngu: string; ai_ho_tro: boolean;
}

export const TEN_LOAI: Record<LoaiNoiDung, string> = {
  tin: 'Tin tức', lich_su: 'Lịch sử ấp', sach: 'Sách', anh: 'Ảnh', video: 'Video',
};
export const TEN_TRANG_THAI: Record<TrangThai, string> = {
  nhap: 'Bản nháp', cho_duyet: 'Chờ duyệt', da_duyet: 'Đã đăng', tra_lai: 'Bị trả lại', go: 'Đã gỡ',
};
export const laNguoiDuyet = (t: Toi) => t.vai_tro.includes('quan_tri_xa') || t.vai_tro.includes('duyet_noi_dung');

/** Ngày dd/mm/yyyy hh:mm theo giờ Việt Nam. */
export function ngayGio(iso: string | null): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(iso));
}
