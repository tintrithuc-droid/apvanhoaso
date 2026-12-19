/**
 * Design tokens dùng chung cho trang quản trị, trang di động và ứng dụng màn hình tại ấp.
 * Một nguồn duy nhất: đổi giao diện chỉ cần đổi bộ token, không sửa từng màn hình.
 * Mọi cặp chữ/nền trong bộ token phải đạt tương phản WCAG 2.2 AA (kiểm tra trong index.test.ts).
 */
export type MaGiaoDien = 'O' | 'A' | 'B' | 'C';

export interface BoToken {
  ma: MaGiaoDien;
  ten: string;
  moTa: string;
  nen: string;        // nền trang
  beMat: string;      // thẻ, ô
  chu: string;        // chữ chính
  chuPhu: string;     // chữ phụ
  nhan: string;       // màu nhấn (nút chính, liên kết)
  chuTrenNhan: string;
  oMau: Array<{ nen: string; chu: string }>; // 6 ô chức năng trên màn hình tại ấp
}

export const GIAO_DIEN: Record<MaGiaoDien, BoToken> = {
  O: { ma: 'O', ten: 'Trang nhã', moTa: 'Xanh lúa, nền kem',
    nen: '#F6F5F0', beMat: '#FFFFFF', chu: '#15201B', chuPhu: '#5A645F', nhan: '#0F5B45', chuTrenNhan: '#FFFFFF',
    oMau: Array.from({ length: 6 }, () => ({ nen: '#FFFFFF', chu: '#15201B' })) },
  A: { ma: 'A', ten: 'Sông nước', moTa: 'Xanh ngọc, cam san hô (mặc định)',
    nen: '#EAF7F7', beMat: '#FFFFFF', chu: '#0B3F48', chuPhu: '#3D6870', nhan: '#0B6E79', chuTrenNhan: '#FFFFFF',
    oMau: [
      { nen: '#0B7480', chu: '#FFFFFF' }, { nen: '#FF8A5B', chu: '#3B1405' }, { nen: '#2266C4', chu: '#FFFFFF' },
      { nen: '#FFC145', chu: '#3A2600' }, { nen: '#1A7F55', chu: '#FFFFFF' }, { nen: '#C93A68', chu: '#FFFFFF' },
    ] },
  B: { ma: 'B', ten: 'Vườn trái', moTa: 'Xanh lá, vàng nắng',
    nen: '#F3FAEF', beMat: '#FFFFFF', chu: '#183A1D', chuPhu: '#45704A', nhan: '#186A32', chuTrenNhan: '#FFFFFF',
    oMau: [
      { nen: '#FFE066', chu: '#3A2E00' }, { nen: '#FFFFFF', chu: '#183A1D' }, { nen: '#C8411B', chu: '#FFFFFF' },
      { nen: '#1F68B0', chu: '#FFFFFF' }, { nen: '#FFFFFF', chu: '#183A1D' }, { nen: '#FFFFFF', chu: '#183A1D' },
    ] },
  C: { ma: 'C', ten: 'Đêm hội', moTa: 'Nền xanh đêm, ô màu rực',
    nen: '#0F1E33', beMat: '#18304F', chu: '#FFFFFF', chuPhu: '#B9C7DB', nhan: '#22C1A4', chuTrenNhan: '#062B24',
    oMau: [
      { nen: '#22C1A4', chu: '#0F1E33' }, { nen: '#FFB547', chu: '#0F1E33' }, { nen: '#7FA5FF', chu: '#0F1E33' },
      { nen: '#FF8DA6', chu: '#0F1E33' }, { nen: '#B9A3FF', chu: '#0F1E33' }, { nen: '#45D07A', chu: '#0F1E33' },
    ] },
};

export const GIAO_DIEN_MAC_DINH: MaGiaoDien = 'A';

/** Độ tương phản theo WCAG 2.x. */
export function doTuongPhan(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = hex.replace('#', '');
    const ch = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** Xuất biến CSS cho một giao diện, gắn vào [data-giao-dien="X"]. */
export function cssBien(t: BoToken): string {
  const dong = [
    `--nen:${t.nen}`, `--be-mat:${t.beMat}`, `--chu:${t.chu}`, `--chu-phu:${t.chuPhu}`,
    `--nhan:${t.nhan}`, `--chu-tren-nhan:${t.chuTrenNhan}`,
    ...t.oMau.flatMap((o, i) => [`--o${i + 1}-nen:${o.nen}`, `--o${i + 1}-chu:${o.chu}`]),
  ];
  return `[data-giao-dien="${t.ma}"]{${dong.join(';')}}`;
}
