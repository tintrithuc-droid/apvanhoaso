import type { Ap, CauHinh, Diem, HoSoAp, KetQuaChiDuong, KieuDi, LoaiDiem, LoaiNoiDung, NoiDung, SanPham, TrangSach, TuSach, Tuyen } from './kieu';

export class LoiTai extends Error {
  constructor(public status: number, thongBao: string, public ma?: string) { super(thongBao); }
}

const GOC = '/api/v1';
export const KHONG_KET_NOI = 'Không kết nối được máy chủ. Anh/chị kiểm tra mạng rồi bấm Thử lại.';
/** Bộ nhớ ngắn hạn trong phiên: quay lại trang trước không phải tải lại. */
const nho = new Map<string, { luc: number; du: Promise<unknown> }>();
const GIU_MS = 60_000;

async function lay<T>(duong: string): Promise<T> {
  const c = nho.get(duong);
  if (c && Date.now() - c.luc < GIU_MS) return c.du as Promise<T>;
  const du = (async () => {
    let r: Response;
    try {
      r = await fetch(GOC + duong, { headers: { Accept: 'application/json' } });
    } catch {
      // Mất mạng / không tới được máy chủ: trình duyệt chỉ báo "Failed to fetch", thay bằng lời dễ hiểu.
      throw new LoiTai(0, KHONG_KET_NOI);
    }
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      throw new LoiTai(r.status, j.thong_bao ?? (r.status === 404 ? 'Không tìm thấy' : 'Không tải được dữ liệu'));
    }
    return r.json() as Promise<T>;
  })();
  nho.set(duong, { luc: Date.now(), du });
  du.catch(() => nho.delete(duong));
  return du;
}
export const xoaBoNho = () => nho.clear();

const qs = (o: Record<string, string | number | boolean | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

interface GeoJsonDiem { features: { properties: Omit<Diem, 'vi_do' | 'kinh_do'>; geometry: { coordinates: [number, number] } }[] }

export const api = {
  cauHinh: () => lay<CauHinh>('/cau-hinh'),
  dsAp: () => lay<Ap[]>('/ap'),
  ap: (ma: string) => lay<HoSoAp>(`/ap/${encodeURIComponent(ma)}`),
  noiDung: (l: { ap?: string; loai?: LoaiNoiDung; trang?: number; so_luong?: number } = {}) => lay<NoiDung[]>(`/noi-dung${qs(l)}`),
  motNoiDung: (id: number) => lay<NoiDung>(`/noi-dung/${id}`),
  trangSach: (id: number) => lay<TrangSach[]>(`/noi-dung/${id}/trang`),
  /** Tủ sách: các kệ và mọi sách đã duyệt (không kèm trang). */
  tuSach: (ap?: string) => lay<TuSach>(`/ke-sach${qs({ ap })}`),
  diem: async (l: { ap?: string; loai?: LoaiDiem } = {}) => {
    const g = await lay<GeoJsonDiem>(`/diem${qs(l)}`);
    return g.features.map((f) => ({ ...f.properties, kinh_do: f.geometry.coordinates[0], vi_do: f.geometry.coordinates[1] }) as Diem);
  },
  motDiem: (id: number) => lay<Diem>(`/diem/${id}`),
  sanPham: (l: { ap?: string; ocop?: boolean } = {}) => lay<SanPham[]>(`/san-pham${qs(l)}`),
  motSanPham: (id: number) => lay<SanPham>(`/san-pham/${id}`),
  tuyen: () => lay<Tuyen[]>('/tuyen'),
  motTuyen: (id: number) => lay<Tuyen>(`/tuyen/${id}`),
  /** Không giữ trong bộ nhớ: vị trí người dùng thay đổi, và không lưu lại vị trí. */
  chiDuong: async (than: { den_diem: number; kieu: KieuDi; tu?: { vi_do: number; kinh_do: number }; tu_ap?: string }) => {
    let r: Response;
    try {
      r = await fetch(`${GOC}/chi-duong`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(than) });
    } catch {
      throw new LoiTai(0, KHONG_KET_NOI);
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new LoiTai(r.status, j.thong_bao ?? 'Không tìm được đường đi', j.loi);
    return j as KetQuaChiDuong;
  },
};

export type LoaiSuKien = 'mo_trang' | 'xem_noi_dung' | 'xem_diem' | 'xem_san_pham' | 'nghe_doc';

/**
 * Đếm lượt xem từ điện thoại: chỉ gửi loại sự kiện, mã đối tượng và ấp; không gửi định danh người dùng.
 * Mỗi đối tượng chỉ đếm một lần trong một phiên mở trang. Lỗi mạng bỏ qua, không làm phiền người dân.
 */
const daDem = new Set<string>();
export function ghiSuKien(loai: LoaiSuKien, doiTuongId?: number, ap?: string) {
  const khoa = `${loai}:${doiTuongId ?? ''}:${ap ?? ''}`;
  if (daDem.has(khoa)) return;
  daDem.add(khoa);
  const than = JSON.stringify({ loai, ...(doiTuongId ? { doi_tuong_id: doiTuongId } : {}), ...(ap ? { ap } : {}) });
  try {
    const b = new Blob([than], { type: 'application/json' });
    if (navigator.sendBeacon?.(`${GOC}/thong-ke/su-kien`, b)) return;
  } catch { /* trình duyệt cũ: dùng fetch */ }
  fetch(`${GOC}/thong-ke/su-kien`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: than, keepalive: true }).catch(() => undefined);
}
