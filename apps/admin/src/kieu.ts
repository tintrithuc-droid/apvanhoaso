export type LoaiNoiDung = 'tin' | 'lich_su' | 'sach' | 'anh' | 'video' | 'su_kien';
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
  bat_dau?: string | null; ket_thuc?: string | null; dia_diem?: string;
  /** Sách: kệ trong tủ sách, tác giả, kiểu (soạn từng trang hoặc ảnh trang từ PDF). */
  ke_id?: number | null; tac_gia?: string; kieu_sach?: 'soan' | 'anh';
}
export interface KeSach { id: number; ten: string; thu_tu: number; so_sach: number }
export interface NoiDungVao {
  loai: LoaiNoiDung; tieu_de: string; tom_tat: string; than_bai: string; ap_id: number | null;
  lich_dang: string | null; lich_go: string | null; ngon_ngu: string; ai_ho_tro: boolean; anh_bia: string | null; nguon: string;
  bat_dau: string | null; ket_thuc: string | null; dia_diem: string;
  ke_id?: number | null; tac_gia?: string;
}
export type LoiXeLan = 'co' | 'mot_phan' | 'khong' | 'chua_ro';
export interface AnhDiem { anh: string; chu_thich?: string; tac_gia?: string }
export interface Diem extends QuyTrinh {
  loai: LoaiDiem; ten: string; mo_ta: string; dia_chi: string; vi_do: number; kinh_do: number;
  gio_mo_cua: string; lien_he: string; cong_khai_lien_he: boolean;
  chu_so_huu?: string | null; chu_so_huu_ten?: string | null;
  /** Giới thiệu thêm (từ bản 1.3). Dữ liệu cũ có thể chưa có. */
  ds_anh?: AnhDiem[]; noi_bat?: string; phi_tham_quan?: string; gui_xe?: string; loi_xe_lan?: LoiXeLan;
  gio_theo_ngay?: Record<string, string> | null; duong_vao?: string;
}
export type DiemVao = Pick<Diem, 'loai' | 'ten' | 'mo_ta' | 'ap_id' | 'dia_chi' | 'vi_do' | 'kinh_do' | 'gio_mo_cua' | 'lien_he' | 'cong_khai_lien_he' | 'anh_bia' | 'nguon'>
  & { ds_anh: AnhDiem[]; noi_bat: string; phi_tham_quan: string; gui_xe: string; loi_xe_lan: LoiXeLan; gio_theo_ngay: Record<string, string> | null; duong_vao: string };
export interface KetQuaThuDuong {
  nguon: 'osrm' | 'duong_thang'; kieu: 'xe_may' | 'di_bo'; quang_duong_m: number; thoi_gian_giay: number;
  buoc: { loai: string; chi_dan: string; quang_duong_m: number }[];
}
export interface SanPham extends QuyTrinh {
  ten: string; chu_the: string; diem_id: number | null; diem_ten: string | null; hang_sao: number | null; nam_cong_nhan: number | null;
  mua_vu: string; mo_ta: string; gia_tham_khao: string; lien_he: string; cong_khai_lien_he: boolean;
  chu_so_huu?: string | null; chu_so_huu_ten?: string | null;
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
  tin: 'Tin tức', lich_su: 'Lịch sử, truyền thống', sach: 'Sách điện tử', anh: 'Album ảnh', video: 'Video', su_kien: 'Sự kiện, lịch sinh hoạt',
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

// ---- Vận hành ----
export type LenhManHinh = 'tat_man_hinh' | 'bat_man_hinh' | 'khoi_dong_lai' | 'dong_bo_ngay' | 'cap_nhat_ung_dung' | 'tai_lai_giao_dien';
export const TEN_LENH: Record<LenhManHinh, string> = {
  tat_man_hinh: 'Tắt màn hình', bat_man_hinh: 'Bật màn hình', khoi_dong_lai: 'Khởi động lại', dong_bo_ngay: 'Đồng bộ ngay',
  cap_nhat_ung_dung: 'Cập nhật ứng dụng', tai_lai_giao_dien: 'Tải lại giao diện',
};
export interface CauHinhManHinh {
  nhan_biet: {
    nguon: 'radar' | 'camera' | 'tat'; khoang_cach_m: number; giu_giay: number; do_nhay: number;
    cong?: string; baud?: number; giao_thuc?: 'tu_dong' | 'ld2410' | 'dong_chu' | 'mau_hex'; lenh_hoi_hex?: string; chu_ky_hoi_ms?: number;
    mau_co_hex?: string; mau_khong_hex?: string;
  };
  cho_sau_giay: number; gio_bat: string; gio_tat: string; am_luong: number; doc_tu_dong: boolean; giao_dien: string | null;
  tuong_tac?: CauHinhTuongTac;
}
/** Thang tương tác 5 tầng (Nghỉ, Thu hút, Mời, Đang dùng, Tạm biệt) và chế độ đông người. */
export interface CauHinhTuongTac {
  bat: boolean; vung_xa_m: number; vung_gan_m: number; o_yen_giay: number; giu_sau_roi_giay: number; tam_biet_giay: number;
  hien_tam_biet_giay: number; nghi_sau_giay: number; giam_sang: boolean; chao_cach_phut: number; dong_nguoi_phut: number;
  het_dong_nguoi_phut: number; nhat_ky_thu: boolean; luan_phien_cho: boolean;
}
export const TUONG_TAC_MAC_DINH: CauHinhTuongTac = {
  bat: true, vung_xa_m: 4, vung_gan_m: 1.2, o_yen_giay: 2, giu_sau_roi_giay: 10, tam_biet_giay: 30, hien_tam_biet_giay: 5,
  nghi_sau_giay: 30, giam_sang: true, chao_cach_phut: 3, dong_nguoi_phut: 5, het_dong_nguoi_phut: 10, nhat_ky_thu: false, luan_phien_cho: false,
};
export interface DongCamBien { id: number; luc: string; su_kien: string; tang: number | null; khoang_cach_m: number | null }
export interface ManHinh {
  id: number; ten: string; ap_id: number | null; ap_ten: string | null; trang_thai: 'cho_kich_hoat' | 'hoat_dong' | 'vo_hieu';
  ket_noi: 'truc_tuyen' | 'mat_ket_noi' | 'cho_kich_hoat' | 'vo_hieu'; cau_hinh: CauHinhManHinh;
  thiet_bi: { model?: string; android?: string; phien_ban_ung_dung?: string };
  tinh_trang: { phien_ban_ung_dung?: string; webview?: string; giong_doc?: string; loi_chinh_sach?: string; dung_luong_trong_mb?: number; man_hinh_bat?: boolean; cam_bien?: { nguon?: string; ket_noi?: boolean; loi?: string; mo_ta?: string } };
  lan_bao_cuoi: string | null; lan_dong_bo_cuoi: string | null; han_kich_hoat: string | null;
}
export interface DongLenh { id: number; lenh: LenhManHinh; trang_thai: string; ghi_chu: string | null; ngay_tao: string; ngay_xong: string | null; nguoi_tao_ten: string | null }
export interface LichPhatVao {
  ten: string; ap_id: number | null; tu_ngay: string | null; den_ngay: string | null; gio_bat_dau: string; gio_ket_thuc: string;
  ngay_trong_tuan: number[]; noi_dung_ids: number[]; che_do: 'xen_ke' | 'chi_phat'; uu_tien: number; bat: boolean;
  /** Khung giờ họp: màn hình tự chuyển chế độ đông người (không chào, không âm thanh, không mã QR nhỏ). */
  khung_hop?: boolean;
}
export interface LichPhat extends LichPhatVao { id: number; ap_ten: string | null; noi_dung: { id: number; tieu_de: string; da_dang: boolean }[] }
export interface ThongKe {
  tu: string; den: string; ap_id: number | null;
  tong: { loai: string; nguon: string; so: number }[];
  theo_ngay: { ngay: string; loai: string; so: number }[];
  theo_ap: { ap_id: number; ap_ten: string | null; loai: string; so: number }[];
  xem_nhieu: { loai: string; id: number; so: number; ten: string | null }[];
}
export const TEN_LOAI_THONG_KE: Record<string, string> = {
  co_nguoi_den: 'Lượt có người đến', luot_cham: 'Lượt chạm màn hình', xem_noi_dung: 'Lượt xem bài, sách', xem_diem: 'Lượt xem điểm',
  xem_san_pham: 'Lượt xem sản phẩm', quet_qr: 'Lượt quét QR', mo_trang: 'Lượt mở trang trên điện thoại', nghe_doc: 'Lượt nghe đọc',
  dung_lai: 'Lượt dừng lại xem (đứng gần)', luu_mang_ve: 'Lượt lưu mang về điện thoại', lat_trang: 'Lượt lật trang sách',
};
export interface TuyenVao { ten: string; mo_ta: string; ap_id: number | null; ds_diem: number[]; thoi_luong: string; cong_khai: boolean; thu_tu: number }
export interface Tuyen extends TuyenVao { id: number; ap_ten: string | null; diem: { id: number; ten: string; da_dang: boolean }[] }
export interface MucCuaToi {
  id: number; ten: string; trang_thai: TrangThai; mo_ta: string; lien_he: string; cong_khai_lien_he: boolean; anh_bia: string | null;
  dia_chi?: string; gio_mo_cua?: string; noi_bat?: string; phi_tham_quan?: string; gui_xe?: string; duong_vao?: string; mua_vu?: string; gia_tham_khao?: string; hang_sao?: number | null; loai?: string;
  de_nghi_cuoi: { id: number; trang_thai: string; ngay_tao: string; ly_do: string | null } | null;
}
export interface DeNghi {
  id: number; doi_tuong: 'diem' | 'san_pham'; doi_tuong_id: number; ten: string; du_lieu_moi: Record<string, unknown>; ghi_chu: string;
  trang_thai: 'cho_duyet' | 'da_ap_dung' | 'tu_choi' | 'huy'; ly_do: string | null; ngay_tao: string; ngay_xu_ly: string | null;
  nguoi_gui_ten: string | null; nguoi_xu_ly_ten: string | null; hien_tai: Record<string, unknown>;
}
export const TEN_TRUONG: Record<string, string> = {
  mo_ta: 'Mô tả', dia_chi: 'Địa chỉ', gio_mo_cua: 'Giờ mở cửa', lien_he: 'Liên hệ', cong_khai_lien_he: 'Công khai liên hệ',
  anh_bia: 'Ảnh bìa', mua_vu: 'Mùa vụ', gia_tham_khao: 'Giá tham khảo',
  noi_bat: 'Điểm nổi bật', phi_tham_quan: 'Phí tham quan', gui_xe: 'Gửi xe', duong_vao: 'Đường vào',
};
