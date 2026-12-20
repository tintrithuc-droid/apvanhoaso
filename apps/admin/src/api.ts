import type { Ap, NoiDung, NoiDungVao, Toi, TrangThai } from './kieu';

export class LoiGoiApi extends Error {
  constructor(public status: number, public ma: string, thongBao: string) { super(thongBao); }
}

export type LayToken = () => Promise<string | null>;

export function taoApi(layToken: LayToken, goc = '/api/v1') {
  async function goi<T>(method: string, duong: string, body?: unknown): Promise<T> {
    const token = await layToken();
    const r = await fetch(goc + duong, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (r.status === 204) return undefined as T;
    const du = await r.json().catch(() => ({}));
    if (!r.ok) throw new LoiGoiApi(r.status, du.loi ?? 'loi', du.thong_bao ?? 'Có lỗi khi kết nối máy chủ');
    return du as T;
  }
  return {
    toi: () => goi<Toi>('GET', '/quan-tri/toi'),
    dsAp: () => goi<Ap[]>('GET', '/ap'),
    dsNoiDung: (loc: { trang_thai?: TrangThai; q?: string; trang?: number } = {}) => {
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries(loc)) if (v !== undefined && v !== '') p.set(k, String(v));
      return goi<{ tong: number; muc: NoiDung[] }>('GET', `/quan-tri/noi-dung?${p}`);
    },
    hangCho: () => goi<NoiDung[]>('GET', '/quan-tri/hang-cho'),
    tao: (b: NoiDungVao) => goi<NoiDung>('POST', '/quan-tri/noi-dung', b),
    sua: (id: number, b: NoiDungVao) => goi<NoiDung>('PUT', `/quan-tri/noi-dung/${id}`, b),
    xoa: (id: number) => goi<void>('DELETE', `/quan-tri/noi-dung/${id}`),
    guiDuyet: (id: number) => goi<NoiDung>('POST', `/quan-tri/noi-dung/${id}/gui-duyet`),
    duyet: (id: number) => goi<NoiDung>('POST', `/quan-tri/noi-dung/${id}/duyet`),
    traLai: (id: number, ly_do: string) => goi<NoiDung>('POST', `/quan-tri/noi-dung/${id}/tra-lai`, { ly_do }),
    go: (id: number, ly_do: string) => goi<NoiDung>('POST', `/quan-tri/noi-dung/${id}/go`, { ly_do }),
  };
}
export type Api = ReturnType<typeof taoApi>;
