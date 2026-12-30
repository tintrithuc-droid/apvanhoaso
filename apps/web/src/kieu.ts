export type LoaiNoiDung = 'tin' | 'lich_su' | 'sach' | 'anh' | 'video' | 'su_kien';
export type LoaiDiem = 'di_tich' | 'diem_van_hoa' | 'nha_van_hoa' | 'du_lich' | 'co_so_ocop' | 'cho_dich_vu' | 'co_quan';
export type MaGiaoDien = 'O' | 'A' | 'B' | 'C';

export interface DonVi {
  ma: string; ten: string; loai: 'xa' | 'phuong' | 'dac_khu'; tinh?: string; ten_goi_co_so: string;
  giao_dien: MaGiaoDien | null; logo: string | null; phan_he?: Record<string, boolean>;
}
export interface CauHinh { che_do: 'don_vi' | 'nsx'; don_vi: DonVi }

export interface Ap { id: number; ma: string; ten: string; thu_tu: number }
export interface HoSoAp extends Ap {
  gioi_thieu: string; so_ho: number | null; so_dan: number | null; dia_chi_nvh: string;
  vi_do: number | null; kinh_do: number | null; anh_bia: string | null; giao_dien?: MaGiaoDien | null;
}
export interface NoiDung {
  id: number; loai: LoaiNoiDung; tieu_de: string; tom_tat: string; /** Chỉ có ở trang chi tiết (danh sách không trả). */ than_bai: string; ap_ma?: string | null; ap_id?: number | null;
  ngay_duyet: string | null; anh_bia: string | null; so_trang?: number; lich_dang?: string | null; lich_go?: string | null;
  /** Sự kiện (lịch họp, tiêm chủng, chi trả…): thời gian diễn ra, địa điểm. Dữ liệu cũ có thể chưa có. */
  bat_dau?: string | null; ket_thuc?: string | null; dia_diem?: string;
  /** Sách: kệ, tác giả, kiểu (soạn từng trang hoặc ảnh trang từ PDF). Dữ liệu cũ trên màn hình tại ấp có thể chưa có. */
  ke_id?: number | null; tac_gia?: string; kieu_sach?: 'soan' | 'anh';
}
export interface KeSach { id: number; ten: string; thu_tu: number }
export interface TuSach { ke: KeSach[]; sach: NoiDung[] }
export interface TrangSach { so_trang: number; tieu_de: string; noi_dung: string; anh: string | null; chu_thich: string }
export type LoiXeLan = 'co' | 'mot_phan' | 'khong' | 'chua_ro';
export interface AnhDiem { anh: string; chu_thich?: string; tac_gia?: string }
export interface Diem {
  id: number; loai: LoaiDiem; ten: string; mo_ta: string; ap_id: number | null; ap_ma?: string | null; ap_ten?: string | null;
  dia_chi: string; vi_do: number; kinh_do: number; gio_mo_cua: string; anh_bia: string | null; lien_he: string | null;
  /** Các trường giới thiệu thêm (từ bản 1.3): dữ liệu cũ trên màn hình tại ấp có thể chưa có. */
  ds_anh?: AnhDiem[]; noi_bat?: string; phi_tham_quan?: string; gui_xe?: string; loi_xe_lan?: LoiXeLan;
  /** Giờ mở cửa từng ngày, khóa "1" (Thứ Hai) … "7" (Chủ nhật). */
  gio_theo_ngay?: Record<string, string> | null; duong_vao?: string; ngay_cap_nhat?: string | null; nguon?: string;
}

export type KieuDi = 'xe_may' | 'di_bo';
export type LoaiBuoc = 'xuat_phat' | 'di_thang' | 're_trai' | 're_phai' | 'cheo_trai' | 'cheo_phai' | 'quay_dau' | 'vong_xuyen' | 'qua_pha' | 'den_noi';
export interface KetQuaChiDuong {
  nguon: 'osrm' | 'duong_thang'; kieu: KieuDi; quang_duong_m: number; thoi_gian_giay: number; doan_cuoi_m: number;
  toa_do: [number, number][]; buoc: { loai: LoaiBuoc; chi_dan: string; quang_duong_m: number }[];
  tu: [number, number]; den: { id: number; ten: string; vi_do: number; kinh_do: number };
}
export interface SanPham {
  id: number; ten: string; chu_the: string; ap_id: number | null; ap_ma?: string | null; ap_ten?: string | null;
  diem_id: number | null; diem_ten?: string | null; hang_sao: number | null; nam_cong_nhan: number | null;
  mua_vu: string; mo_ta: string; gia_tham_khao: string; anh_bia: string | null; lien_he: string | null;
}
export interface DiemTuyen { id: number; ten: string; loai: LoaiDiem; vi_do: number; kinh_do: number; anh_bia: string | null }
export interface Tuyen { id: number; ten: string; mo_ta: string; ap_id: number | null; ap_ma?: string | null; thoi_luong: string | null; diem: DiemTuyen[] }

export const TEN_LOAI_DIEM: Record<LoaiDiem, { vi: string; en: string; mau: string }> = {
  di_tich: { vi: 'Di tích', en: 'Heritage', mau: '#C93A68' },
  diem_van_hoa: { vi: 'Điểm văn hóa', en: 'Culture', mau: '#2266C4' },
  nha_van_hoa: { vi: 'Nhà văn hóa', en: 'Community house', mau: '#0B7480' },
  du_lich: { vi: 'Du lịch', en: 'Tourism', mau: '#1A7F55' },
  co_so_ocop: { vi: 'Cơ sở OCOP', en: 'OCOP producer', mau: '#B85C00' },
  cho_dich_vu: { vi: 'Chợ, dịch vụ', en: 'Market, services', mau: '#6B4FBB' },
  co_quan: { vi: 'Cơ quan', en: 'Public office', mau: '#3D6870' },
};
