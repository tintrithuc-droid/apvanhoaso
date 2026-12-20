import type { FastifyRequest } from 'fastify';
import { isIP } from 'node:net';
import type pg from 'pg';
import { LoiApi } from './loi.js';

export interface DonVi {
  id: number;
  ma: string;
  ten: string;
  loai: 'xa' | 'phuong' | 'dac_khu';
  tinh: string;
  co_quan_chu_quan: string;
  ten_goi_co_so: string;
  realm: string;
  ten_mien_rieng: string[];
  giao_dien: string;
  logo: string | null;
  phan_he: Record<string, boolean>;
  han_muc: Record<string, number>;
  trang_thai: 'dang_dung' | 'chay_thu' | 'chinh_thuc' | 'tam_dung';
}

export const COT_DON_VI = `id, ma, ten, loai, tinh, co_quan_chu_quan, ten_goi_co_so, realm, ten_mien_rieng, giao_dien, logo,
  phan_he, han_muc, trang_thai`;

export interface CauHinhDonVi {
  /** Tên miền gốc, ví dụ apvanhoaso.trithucsoft.vn: đơn vị ở <mã>.<gốc>, nhà sản xuất ở quantri.<gốc>. */
  tenMienGoc?: string;
  /** Mã đơn vị dùng khi tên miền không khớp (cài đặt một đơn vị, máy phát triển). */
  donViMacDinh?: string;
}

export const MA_NHA_SAN_XUAT = 'quantri';

export type KetQuaNhanDien = { cheDo: 'nsx' } | { cheDo: 'don_vi'; donVi: DonVi } | { cheDo: 'khong_ro' };

/** Nhận ra đơn vị từ tên miền đang truy cập, qua hàm nhan_dien_don_vi (bảng don_vi có RLS). */
export async function nhanDien(pool: pg.Pool, ch: CauHinhDonVi, host: string): Promise<KetQuaNhanDien> {
  const h = host.toLowerCase().replace(/\.$/, '');
  let ma: string | null = null;
  const goc = ch.tenMienGoc?.toLowerCase();
  if (goc && h.endsWith(`.${goc}`)) {
    const nhan = h.slice(0, -goc.length - 1);
    if (!nhan.includes('.')) ma = nhan;
  }
  if (ma === MA_NHA_SAN_XUAT) return { cheDo: 'nsx' };
  const r = await pool.query<DonVi>(`SELECT ${COT_DON_VI} FROM nhan_dien_don_vi($1, $2)`, [ma, ma ? null : h]);
  if (r.rows[0]) return { cheDo: 'don_vi', donVi: r.rows[0] };
  if (!ma && ch.donViMacDinh) {
    const m = await pool.query<DonVi>(`SELECT ${COT_DON_VI} FROM nhan_dien_don_vi($1, NULL)`, [ch.donViMacDinh]);
    if (m.rows[0]) return { cheDo: 'don_vi', donVi: m.rows[0] };
  }
  return { cheDo: 'khong_ro' };
}

/**
 * Bộ nhận diện có bộ nhớ đệm, dùng cho mỗi yêu cầu.
 * - Nạp sẵn danh sách mã đơn vị và tên miền riêng (làm mới sau 10 giây hoặc khi bị xóa): tên miền lạ
 *   bị từ chối ngay, không truy vấn CSDL, không chiếm chỗ trong bộ nhớ đệm.
 * - Kết quả tên miền hợp lệ giữ 10 giây; đầy thì bỏ mục cũ nhất, không xóa cả bảng.
 * - Bộ đếm thế hệ: truy vấn bắt đầu trước khi xóa sẽ không ghi kết quả cũ vào bộ nhớ đệm.
 * Bộ nhớ đệm nằm trong một tiến trình. Nếu chạy nhiều tiến trình API, trạng thái mới (ví dụ tạm dừng)
 * có hiệu lực ở tiến trình khác sau tối đa 10 giây.
 */
export function taoBoNhanDien(pool: pg.Pool, ch: CauHinhDonVi, tuyChon: { thoiGianMs?: number; toiDa?: number } = {}) {
  const thoiGian = tuyChon.thoiGianMs ?? 10_000;
  const toiDa = tuyChon.toiDa ?? 2000;
  const goc = ch.tenMienGoc?.toLowerCase();
  const boNho = new Map<string, { kq: KetQuaNhanDien; het: number }>();
  let theHe = 0;
  let ds: { ma: Set<string>; mien: Set<string>; het: number; theHe: number } | null = null;
  let dangNap: { theHe: number; p: Promise<{ ma: Set<string>; mien: Set<string> }> } | null = null;

  const napDanhSach = async () => {
    if (ds && ds.het > Date.now() && ds.theHe === theHe) return ds;
    // Lượt nạp bắt đầu trước khi xóa (thế hệ cũ) không được dùng lại: có thể thiếu đơn vị, tên miền vừa thêm.
    if (!dangNap || dangNap.theHe !== theHe) {
      const g = theHe;
      const p = pool.query<{ ma: string; ten_mien_rieng: string[] | null }>('SELECT ma, ten_mien_rieng FROM ds_ten_nhan_dien()')
        .then((r) => {
          const moi = { ma: new Set(r.rows.map((x) => x.ma)), mien: new Set(r.rows.flatMap((x) => x.ten_mien_rieng ?? []).map((x) => x.toLowerCase())) };
          if (g === theHe) ds = { ...moi, het: Date.now() + thoiGian, theHe: g };
          return moi;
        })
        .finally(() => { if (dangNap?.p === p) dangNap = null; });
      dangNap = { theHe: g, p };
    }
    return dangNap.p;
  };

  const ghi = (h: string, kq: KetQuaNhanDien, g: number) => {
    if (g !== theHe) return;
    boNho.delete(h);
    if (boNho.size >= toiDa) {
      const cuNhat = boNho.keys().next().value;
      if (cuNhat !== undefined) boNho.delete(cuNhat);
    }
    boNho.set(h, { kq, het: Date.now() + thoiGian });
  };

  return {
    async nhanDien(host: string): Promise<KetQuaNhanDien> {
      const h = host.toLowerCase().replace(/\.$/, '');
      if (goc && h === `${MA_NHA_SAN_XUAT}.${goc}`) return { cheDo: 'nsx' };
      const co = boNho.get(h);
      if (co && co.het > Date.now()) return co.kq;
      const g = theHe;
      const danhSach = await napDanhSach();
      const laDuoiGoc = !!goc && h.endsWith(`.${goc}`);
      if (laDuoiGoc) {
        const nhan = h.slice(0, -goc!.length - 1);
        if (nhan.includes('.') || !danhSach.ma.has(nhan)) return { cheDo: 'khong_ro' };
      } else if (!danhSach.mien.has(h)) {
        // Đơn vị mặc định chỉ dành cho tên miền gốc (địa chỉ cũ của cài đặt một đơn vị), localhost, địa chỉ IP;
        // khi không cấu hình tên miền gốc (máy phát triển) thì cho mọi tên miền. Tên miền lạ khác bị từ chối.
        // Tra theo MÃ mặc định, không theo tên miền: mục dùng chung không thể bị ghi thành đơn vị khác
        // kể cả khi danh sách nạp sẵn đang cũ.
        const ten = h.replace(/^\[|\]$/g, '');
        if (!ch.donViMacDinh || (goc && h !== goc && h !== 'localhost' && !isIP(ten))) return { cheDo: 'khong_ro' };
        if (!goc) {
          // Máy phát triển (không có tên miền gốc): tên miền riêng vừa thêm mà danh sách còn cũ vẫn vào đúng đơn vị.
          const rieng = await nhanDien(pool, {}, h);
          if (rieng.cheDo === 'don_vi') { ghi(h, rieng, g); return rieng; }
        }
        const khoaMd = '\u0000mac-dinh';
        const md = boNho.get(khoaMd);
        if (md && md.het > Date.now()) return md.kq;
        const r = await pool.query<DonVi>(`SELECT ${COT_DON_VI} FROM nhan_dien_don_vi($1, NULL)`, [ch.donViMacDinh]);
        const kqMd: KetQuaNhanDien = r.rows[0] ? { cheDo: 'don_vi', donVi: r.rows[0] } : { cheDo: 'khong_ro' };
        ghi(khoaMd, kqMd, g);
        return kqMd;
      }
      // Tra thuần theo mã/tên miền, KHÔNG rơi về đơn vị mặc định: tên miền vừa bị gỡ (danh sách còn cũ) phải ra khong_ro.
      const kq = await nhanDien(pool, { tenMienGoc: ch.tenMienGoc }, h);
      ghi(h, kq, g);
      return kq;
    },
    xoa() {
      theHe += 1;
      boNho.clear();
      ds = null;
      dangNap = null;
    },
  };
}

export function donViCua(req: FastifyRequest): DonVi {
  if (!req.donVi) throw new LoiApi(404, 'khong_tim_thay_don_vi', 'Không xác định được xã, phường theo địa chỉ truy cập');
  return req.donVi;
}
