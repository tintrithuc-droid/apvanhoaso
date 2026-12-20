import type { DonViCauHinh } from './dang-nhap';

/** Tên gọi theo đơn vị: "xã"/"phường", "ấp"/"khu vực"/"khóm"… để giao diện không viết cứng. */
export interface TenGoi { donVi: string; capTren: string; CapTren: string; coSo: string; CoSo: string }

const hoa = (s: string) => s.charAt(0).toLocaleUpperCase('vi') + s.slice(1);
export function tenGoiCua(dv?: Pick<DonViCauHinh, 'ten' | 'loai' | 'ten_goi_co_so'>): TenGoi {
  const capTren = dv?.loai === 'phuong' ? 'phường' : dv?.loai === 'dac_khu' ? 'đặc khu' : 'xã';
  const coSo = dv?.ten_goi_co_so ?? 'ấp';
  return { donVi: dv?.ten ?? '', capTren, CapTren: hoa(capTren), coSo, CoSo: hoa(coSo) };
}

/**
 * Tên gọi của đơn vị đang mở. Cấu hình đọc một lần khi tải trang và không đổi trong phiên,
 * nên dùng một đối tượng chung thay vì truyền qua từng thành phần.
 */
export const TG: TenGoi = tenGoiCua();
export function datTenGoi(dv: Pick<DonViCauHinh, 'ten' | 'loai' | 'ten_goi_co_so'>) { Object.assign(TG, tenGoiCua(dv)); }
