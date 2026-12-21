import type { DonVi } from './kieu';

const hoa = (s: string) => s.charAt(0).toLocaleUpperCase('vi') + s.slice(1);

/** Tên gọi theo đơn vị đang mở (ấp/khu vực/khóm; xã/phường). Đọc một lần khi tải trang. */
export const TG = { donVi: '', capTren: 'xã', CapTren: 'Xã', coSo: 'ấp', CoSo: 'Ấp', ma: '' };
export function datTenGoi(dv: Pick<DonVi, 'ten' | 'loai' | 'ten_goi_co_so' | 'ma'>) {
  const capTren = dv.loai === 'phuong' ? 'phường' : dv.loai === 'dac_khu' ? 'đặc khu' : 'xã';
  const coSo = dv.ten_goi_co_so || 'ấp';
  Object.assign(TG, { donVi: dv.ten, capTren, CapTren: hoa(capTren), coSo, CoSo: hoa(coSo), ma: dv.ma });
}
