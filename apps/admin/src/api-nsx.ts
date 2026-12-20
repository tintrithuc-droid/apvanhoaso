import { LoiGoiApi, type LayToken } from './api';

export type TrangThaiDonVi = 'dang_dung' | 'chay_thu' | 'chinh_thuc' | 'tam_dung';
export const TEN_TRANG_THAI_DV: Record<TrangThaiDonVi, string> = {
  dang_dung: 'Đang dựng', chay_thu: 'Chạy thử', chinh_thuc: 'Chính thức', tam_dung: 'Tạm dừng',
};
export const PHAN_HE: { ma: string; ten: string; moTa: string }[] = [
  { ma: 'van_hoa_so', ten: 'Văn hóa số', moTa: 'Tin bài, lịch sử, sách điện tử, ảnh, video' },
  { ma: 'ban_do_ocop', ten: 'Bản đồ số và OCOP', moTa: 'Điểm trên bản đồ, sản phẩm OCOP, đặc trưng' },
  { ma: 'nhan_biet_nguoi_den', ten: 'Nhận biết người đến', moTa: 'Radar hoặc camera bật nội dung theo ngữ cảnh' },
  { ma: 'ai_ho_tro', ten: 'AI hỗ trợ biên tập', moTa: 'Gợi ý tóm tắt, chính tả; gắn nhãn nội dung có AI' },
];
export const GIAO_DIEN: Record<string, string> = { A: 'A – Sông nước (mặc định)', B: 'B – Vườn trái', C: 'C – Đêm hội', O: 'Trang nhã' };
export const LOAI_DV: Record<string, string> = { xa: 'Xã', phuong: 'Phường', dac_khu: 'Đặc khu' };

export interface CauHinhDonVi {
  ten: string; loai: string; tinh: string; co_quan_chu_quan: string; ten_goi_co_so: string; giao_dien: string;
  phan_he: Record<string, boolean>; han_muc: { dung_luong_gb: number; so_man_hinh: number; ai_luot_thang: number };
  ten_mien_rieng: string[]; ngay_het_bao_hanh: string | null; ghi_chu: string;
}
export interface DonVi extends CauHinhDonVi {
  id: number; ma: string; realm: string; logo: string | null; trang_thai: TrangThaiDonVi; ngay_tao: string; ngay_sua: string;
  so_ap: number; so_tai_khoan: number; hoat_dong_cuoi: string | null; noi_dung_da_dang: number; diem_da_dang: number;
  san_pham_da_dang: number; cho_duyet: number;
}
export interface ChiTietDonVi extends DonVi { ap: { ma: string; ten: string; thu_tu: number }[]; nguon: string[] }
export interface ToiNsx { id: string; ho_ten: string; vai_tro: ('quan_ly_cao_nhat' | 'ky_thuat_nsx')[]; ten_mien_goc: string }
export interface DongNhatKyNsx {
  id: number; thoi_diem: string; nguoi_ten: string; hanh_dong: string; don_vi_ma: string | null; don_vi_ten: string | null;
  truoc: Record<string, unknown> | null; sau: Record<string, unknown> | null;
}
export type KieuMuc = 'noi_dung' | 'diem' | 'san_pham';
export interface MucNoiDungNsx {
  kieu: KieuMuc; id: number; loai: string; tieu_de: string; tom_tat: string; trang_thai: string; ngay_sua: string;
  ngay_duyet: string | null; du_lieu_mau: boolean; anh_bia: string | null; don_vi_ma: string; don_vi_ten: string; ap_ten: string | null;
}
export type ChiTietMucNsx = Record<string, unknown> & {
  kieu: KieuMuc; id: number; tieu_de: string; don_vi_ma: string; don_vi_ten: string; trang_thai: string;
  trang?: { so_trang: number; tieu_de: string; noi_dung: string; chu_thich: string }[];
};
export interface LocNoiDungNsx { don_vi: string[]; kieu: string; trang_thai: string; q: string; trang: number }

export type TaoDonVi = Partial<CauHinhDonVi> & {
  ma: string; ten: string; ds_ap: { ma: string; ten: string }[]; quan_tri: { email: string; ho_ten: string };
};

export function taoApiNsx(layToken: LayToken, goc = '/api/v1/nsx') {
  async function goi<T>(method: string, duong: string, body?: unknown): Promise<T> {
    const token = await layToken();
    const r = await fetch(goc + duong, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const du = await r.json().catch(() => ({}));
    if (!r.ok) throw new LoiGoiApi(r.status, du.loi ?? 'loi', du.thong_bao ?? 'Có lỗi khi kết nối máy chủ');
    return du as T;
  }
  return {
    toi: () => goi<ToiNsx>('GET', '/toi'),
    dsDonVi: () => goi<DonVi[]>('GET', '/don-vi'),
    donVi: (ma: string) => goi<ChiTietDonVi>('GET', `/don-vi/${ma}`),
    tao: (b: TaoDonVi) => goi<DonVi & { da_gui_thu_moi: boolean }>('POST', '/don-vi', b),
    sua: (ma: string, b: Partial<CauHinhDonVi>) => goi<DonVi>('PUT', `/don-vi/${ma}`, b),
    doiTrangThai: (ma: string, trang_thai: TrangThaiDonVi, ly_do: string) => goi<DonVi>('POST', `/don-vi/${ma}/trang-thai`, { trang_thai, ly_do }),
    noiDung: (l: LocNoiDungNsx) => {
      const p = new URLSearchParams();
      for (const d of l.don_vi) p.append('don_vi', d);
      if (l.kieu) p.set('kieu', l.kieu);
      if (l.trang_thai) p.set('trang_thai', l.trang_thai);
      if (l.q.trim()) p.set('q', l.q.trim());
      p.set('trang', String(l.trang));
      p.set('so_luong', '30');
      return goi<{ tong: number; muc: MucNoiDungNsx[] }>('GET', `/noi-dung?${p}`);
    },
    chiTietMuc: (ma: string, kieu: KieuMuc, id: number) => goi<ChiTietMucNsx>('GET', `/don-vi/${ma}/${kieu}/${id}`),
    nhatKy: (don_vi?: string) => goi<{ tong: number; muc: DongNhatKyNsx[] }>('GET', `/nhat-ky?so_luong=100${don_vi ? `&don_vi=${don_vi}` : ''}`),
  };
}
export type ApiNsx = ReturnType<typeof taoApiNsx>;

/** Mã không dấu từ tên: "Xã Châu Thành" → "chau-thanh" (bỏ chữ xã/phường/ấp… ở đầu). */
export function maTuTen(ten: string, boDau: string[] = ['xã', 'phường', 'đặc khu', 'ấp', 'khu vực', 'khóm', 'thôn', 'tổ dân phố']): string {
  let s = ten.trim().toLocaleLowerCase('vi');
  for (const t of boDau) if (s.startsWith(`${t} `)) { s = s.slice(t.length + 1); break; }
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
}

/** Danh sách ấp nhập mỗi dòng một tên → [{ma, ten}], bỏ dòng trống và tên trùng. */
export function tachDsAp(van: string): { ma: string; ten: string }[] {
  const ds: { ma: string; ten: string }[] = [];
  for (const dong of van.split('\n')) {
    const ten = dong.trim().replace(/\s+/g, ' ');
    if (!ten) continue;
    const ma = maTuTen(ten);
    if (ma && !ds.some((a) => a.ma === ma)) ds.push({ ma, ten });
  }
  return ds;
}
