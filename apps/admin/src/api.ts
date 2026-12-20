import type {
  Ap, Diem, DiemVao, DongNhatKy, HoSoAp, MucCho, NoiDung, NoiDungVao, SanPham, SanPhamVao, Toi, TongQuan, TrangSach, TrangThai,
} from './kieu';

export class LoiGoiApi extends Error {
  constructor(public status: number, public ma: string, thongBao: string) { super(thongBao); }
}
export type LayToken = () => Promise<string | null>;
type Loc = Record<string, string | number | boolean | undefined>;

export function taoApi(layToken: LayToken, goc = '/api/v1') {
  async function goi<T>(method: string, duong: string, body?: unknown): Promise<T> {
    const token = await layToken();
    const r = await fetch(goc + duong, {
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
    trangSach: (id: number) => goi<TrangSach[]>('GET', `/quan-tri/noi-dung/${id}/trang`),
    luuTrangSach: (id: number, ds: TrangSach[]) => goi<{ so_trang: number }>('PUT', `/quan-tri/noi-dung/${id}/trang`,
      ds.map(({ tieu_de, noi_dung, anh, chu_thich }) => ({ tieu_de, noi_dung, anh, chu_thich }))),
  };
}
export type Api = ReturnType<typeof taoApi>;
export type { TrangThai };
