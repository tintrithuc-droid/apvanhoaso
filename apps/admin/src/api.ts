import type {
  CauHinhManHinh, DeNghi, DongCamBien, DongLenh, LenhManHinh, LichPhat, LichPhatVao, ManHinh, MucCuaToi, ThongKe, Tuyen, TuyenVao,
  Ap, Diem, DiemVao, DongNhatKy, HoSoAp, KeSach, KetQuaThuDuong, MucCho, NoiDung, NoiDungVao, SanPham, SanPhamVao, Toi, TongQuan, TrangSach, TrangThai,
} from './kieu';

export class LoiGoiApi extends Error {
  constructor(public status: number, public ma: string, thongBao: string) { super(thongBao); }
}
export const KHONG_KET_NOI = 'Không kết nối được máy chủ. Anh/chị kiểm tra mạng rồi bấm Thử lại.';
/** fetch báo "Failed to fetch" khi mất mạng: đổi thành lỗi tiếng Việt dễ hiểu. */
export async function layMang(dau: string, tc?: RequestInit): Promise<Response> {
  try {
    return await fetch(dau, tc);
  } catch {
    throw new LoiGoiApi(0, 'mat_mang', KHONG_KET_NOI);
  }
}
export type LayToken = () => Promise<string | null>;
type Loc = Record<string, string | number | boolean | undefined>;

export function taoApi(layToken: LayToken, goc = '/api/v1') {
  async function goi<T>(method: string, duong: string, body?: unknown): Promise<T> {
    const token = await layToken();
    const r = await layMang(goc + duong, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (r.status === 204) return undefined as T;
    const du = await r.json().catch(() => ({}));
    if (!r.ok) throw new LoiGoiApi(r.status, du.loi ?? 'loi', du.thong_bao ?? 'Có lỗi khi kết nối máy chủ');
    return du as T;
  }
  const qs = (loc: Loc) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(loc)) if (v !== undefined && v !== '') p.set(k, String(v));
    const s = p.toString();
    return s ? `?${s}` : '';
  };
  /** Bộ thao tác dùng chung cho dữ liệu đi qua quy trình duyệt. */
  function quyTrinh<T, V>(duong: string) {
    return {
      ds: (loc: Loc = {}) => goi<{ tong: number; muc: T[] }>('GET', `/quan-tri/${duong}${qs(loc)}`),
      mot: (id: number) => goi<T>('GET', `/quan-tri/${duong}/${id}`),
      tao: (b: V) => goi<T>('POST', `/quan-tri/${duong}`, b),
      sua: (id: number, b: V) => goi<T>('PUT', `/quan-tri/${duong}/${id}`, b),
      xoa: (id: number) => goi<void>('DELETE', `/quan-tri/${duong}/${id}`),
      guiDuyet: (id: number) => goi<T>('POST', `/quan-tri/${duong}/${id}/gui-duyet`),
      duyet: (id: number) => goi<T>('POST', `/quan-tri/${duong}/${id}/duyet`),
      traLai: (id: number, ly_do: string) => goi<T>('POST', `/quan-tri/${duong}/${id}/tra-lai`, { ly_do }),
      go: (id: number, ly_do: string) => goi<T>('POST', `/quan-tri/${duong}/${id}/go`, { ly_do }),
    };
  }
  return {
    toi: () => goi<Toi>('GET', '/quan-tri/toi'),
    dsAp: () => goi<Ap[]>('GET', '/ap'),
    hoSoAp: (id: number) => goi<HoSoAp>('GET', `/quan-tri/ap/${id}`),
    suaHoSoAp: (id: number, b: Omit<HoSoAp, 'id' | 'ma' | 'du_lieu_mau'>) => goi<HoSoAp>('PUT', `/quan-tri/ap/${id}`, b),
    tongQuan: () => goi<TongQuan>('GET', '/quan-tri/tong-quan'),
    hangCho: () => goi<MucCho[]>('GET', '/quan-tri/hang-cho'),
    nhatKy: (doi_tuong?: string) => goi<DongNhatKy[]>('GET', `/quan-tri/nhat-ky${qs({ doi_tuong, so_luong: 100 })}`),
    noiDung: quyTrinh<NoiDung, NoiDungVao>('noi-dung'),
    diem: quyTrinh<Diem, DiemVao>('diem'),
    sanPham: quyTrinh<SanPham, SanPhamVao>('san-pham'),
    /** Thử đường đi từ nhà văn hóa ấp đến tọa độ đang nhập (chưa cần lưu điểm). */
    thuChiDuong: (b: { ap_id: number; vi_do: number; kinh_do: number; kieu: 'xe_may' | 'di_bo' }) => goi<KetQuaThuDuong>('POST', '/quan-tri/thu-chi-duong', b),
    trangSach: (id: number) => goi<TrangSach[]>('GET', `/quan-tri/noi-dung/${id}/trang`),
    // ---- Vận hành ----
    manHinh: () => goi<ManHinh[]>('GET', '/quan-tri/man-hinh'),
    themManHinh: (b: { ten: string; ap_id: number | null }) => goi<ManHinh & { ma_kich_hoat: string }>('POST', '/quan-tri/man-hinh', b),
    suaManHinh: (id: number, b: { ten?: string; ap_id?: number | null; cau_hinh?: Partial<CauHinhManHinh> }) => goi<ManHinh>('PUT', `/quan-tri/man-hinh/${id}`, b),
    capLaiMa: (id: number) => goi<{ ma_kich_hoat: string; han_kich_hoat: string }>('POST', `/quan-tri/man-hinh/${id}/ma-kich-hoat`),
    voHieuManHinh: (id: number) => goi<{ ok: true }>('POST', `/quan-tri/man-hinh/${id}/vo-hieu`),
    guiLenh: (id: number, lenh: LenhManHinh) => goi<unknown>('POST', `/quan-tri/man-hinh/${id}/lenh`, { lenh }),
    dsLenh: (id: number) => goi<DongLenh[]>('GET', `/quan-tri/man-hinh/${id}/lenh`),
    nhatKyCamBien: (id: number, sau = 0, phut = 10) => goi<{ bat: boolean; su_kien: DongCamBien[] }>('GET', `/quan-tri/man-hinh/${id}/nhat-ky-cam-bien${qs({ sau, phut })}`),
    giaoDien: () => goi<{ xa: string; ap: { id: number; ma: string; ten: string; giao_dien: string | null }[] }>('GET', '/quan-tri/giao-dien'),
    luuGiaoDien: (b: { xa?: string; ap?: { id: number; giao_dien: string | null }[] }) => goi<{ ok: true }>('PUT', '/quan-tri/giao-dien', b),
    lichPhat: () => goi<LichPhat[]>('GET', '/quan-tri/lich-phat'),
    themLichPhat: (b: LichPhatVao) => goi<LichPhat>('POST', '/quan-tri/lich-phat', b),
    suaLichPhat: (id: number, b: Partial<LichPhatVao>) => goi<LichPhat>('PUT', `/quan-tri/lich-phat/${id}`, b),
    xoaLichPhat: (id: number) => goi<void>('DELETE', `/quan-tri/lich-phat/${id}`),
    thongKe: (loc: { tu?: string; den?: string; ap_id?: number }) => goi<ThongKe>('GET', `/quan-tri/thong-ke${qs(loc)}`),
    tuyen: () => goi<Tuyen[]>('GET', '/quan-tri/tuyen'),
    themTuyen: (b: TuyenVao) => goi<Tuyen>('POST', '/quan-tri/tuyen', b),
    suaTuyen: (id: number, b: Partial<TuyenVao>) => goi<Tuyen>('PUT', `/quan-tri/tuyen/${id}`, b),
    xoaTuyen: (id: number) => goi<void>('DELETE', `/quan-tri/tuyen/${id}`),
    nguoiDung: (vai_tro?: string) => goi<{ id: string; ho_ten: string; vai_tro: string[]; ap_ten: string | null }[]>('GET', `/quan-tri/nguoi-dung${qs({ vai_tro })}`),
    ganChuThe: (kieu: 'diem' | 'san-pham', id: number, chu_so_huu: string | null) => goi<unknown>('PUT', `/quan-tri/${kieu}/${id}/chu-so-huu`, { chu_so_huu }),
    cuaToi: () => goi<{ diem: MucCuaToi[]; san_pham: MucCuaToi[] }>('GET', '/quan-tri/cua-toi'),
    guiDeNghi: (b: { doi_tuong: 'diem' | 'san_pham'; id: number; du_lieu_moi: Record<string, unknown>; ghi_chu?: string }) => goi<unknown>('POST', '/quan-tri/de-nghi', b),
    deNghi: (trang_thai?: string) => goi<DeNghi[]>('GET', `/quan-tri/de-nghi${qs({ trang_thai })}`),
    xuLyDeNghi: (id: number, dong_y: boolean, ly_do?: string) => goi<unknown>('POST', `/quan-tri/de-nghi/${id}/xu-ly`, { dong_y, ...(ly_do ? { ly_do } : {}) }),
    /** Tải tệp có đăng nhập (QR, xuất dữ liệu): trả Blob để lưu hoặc hiển thị. */
    taiTep: async (duong: string) => {
      const token = await layToken();
      const r = await layMang(goc + duong, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!r.ok) { const du = await r.json().catch(() => ({})); throw new LoiGoiApi(r.status, du.loi ?? 'loi', du.thong_bao ?? 'Không tải được tệp'); }
      return { blob: await r.blob(), duongDan: r.headers.get('X-Duong-Dan') };
    },
    /** Tải ảnh (đã thu nhỏ ở trình duyệt) lên máy chủ, trả đường dẫn dùng cho anh_bia hoặc ảnh trang sách. */
    taiAnh: async (anh: Blob) => {
      const token = await layToken();
      const r = await layMang(`${goc}/quan-tri/tep`, {
        method: 'POST', body: anh,
        headers: { 'Content-Type': anh.type, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      const du = await r.json().catch(() => ({}));
      if (!r.ok) throw new LoiGoiApi(r.status, du.loi ?? 'loi', du.thong_bao ?? (r.status === 413 ? 'Ảnh quá lớn (tối đa 5 MB)' : 'Không tải được ảnh'));
      return du as { duong_dan: string; kieu: string; kich_thuoc: number };
    },
    /** Lưu toàn bộ trang; kieu "anh": sách ảnh trang (từ PDF), trang nào cũng phải có ảnh. */
    luuTrangSach: (id: number, ds: TrangSach[], kieu?: 'soan' | 'anh') => goi<{ so_trang: number }>('PUT', `/quan-tri/noi-dung/${id}/trang${qs({ kieu_sach: kieu })}`,
      ds.map(({ tieu_de, noi_dung, anh, chu_thich }) => ({ tieu_de, noi_dung, anh, chu_thich }))),
    // ---- Kệ sách (tủ sách): mọi vai trò soạn xem để chọn kệ; quản trị xã thêm, sửa, xóa ----
    keSach: () => goi<KeSach[]>('GET', '/quan-tri/ke-sach'),
    themKeSach: (b: { ten: string; thu_tu: number }) => goi<KeSach>('POST', '/quan-tri/ke-sach', b),
    suaKeSach: (id: number, b: { ten: string; thu_tu: number }) => goi<KeSach>('PUT', `/quan-tri/ke-sach/${id}`, b),
    xoaKeSach: (id: number) => goi<void>('DELETE', `/quan-tri/ke-sach/${id}`),
  };
}
export type Api = ReturnType<typeof taoApi>;
export type { TrangThai };
