import type { FastifyRequest } from 'fastify';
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

/** Nhận ra đơn vị từ tên miền đang truy cập. Đọc thẳng bảng don_vi (không có RLS). */
export async function nhanDien(pool: pg.Pool, ch: CauHinhDonVi, host: string): Promise<KetQuaNhanDien> {
  const h = host.toLowerCase().replace(/\.$/, '');
  let ma: string | null = null;
  const goc = ch.tenMienGoc?.toLowerCase();
  if (goc && h.endsWith(`.${goc}`)) {
    const nhan = h.slice(0, -goc.length - 1);
    if (!nhan.includes('.')) ma = nhan;
  }
  if (ma === MA_NHA_SAN_XUAT) return { cheDo: 'nsx' };
  const r = ma
    ? await pool.query<DonVi>(`SELECT ${COT_DON_VI} FROM don_vi WHERE ma = $1`, [ma])
    : await pool.query<DonVi>(`SELECT ${COT_DON_VI} FROM don_vi WHERE $1 = ANY (ten_mien_rieng)`, [h]);
  if (r.rows[0]) return { cheDo: 'don_vi', donVi: r.rows[0] };
  if (!ma && ch.donViMacDinh) {
    const m = await pool.query<DonVi>(`SELECT ${COT_DON_VI} FROM don_vi WHERE ma = $1`, [ch.donViMacDinh]);
    if (m.rows[0]) return { cheDo: 'don_vi', donVi: m.rows[0] };
  }
  return { cheDo: 'khong_ro' };
}

export function donViCua(req: FastifyRequest): DonVi {
  if (!req.donVi) throw new LoiApi(404, 'khong_tim_thay_don_vi', 'Không xác định được xã, phường theo địa chỉ truy cập');
  return req.donVi;
}
