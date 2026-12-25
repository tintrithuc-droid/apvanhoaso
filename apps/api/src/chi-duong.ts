/**
 * Tìm đường đi từ một vị trí đến một điểm trên bản đồ.
 *
 * Bộ tìm đường là OSRM (mã nguồn mở) đặt trên máy chủ của dự án, mỗi kiểu đi một tiến trình:
 *   - xe máy: hồ sơ "bicycle" của OSRM (đi được đường nhỏ, đường đất, bờ kênh; tránh đường cao tốc, đúng như xe máy ở Việt Nam);
 *   - đi bộ: hồ sơ "foot".
 * Thời gian tính lại theo tốc độ trung bình đường làng (xe máy 25 km/giờ, đi bộ 4,5 km/giờ) cho dễ hiểu và nhất quán.
 * Bộ tìm đường chưa cài, bị dừng hoặc không tìm được đường: trả đường thẳng (đường chim bay) kèm thời gian ước tính,
 * người dùng vẫn có khoảng cách và nút mở ứng dụng bản đồ trên điện thoại.
 */

export type KieuDi = 'xe_may' | 'di_bo';
export const KIEU_DI: readonly KieuDi[] = ['xe_may', 'di_bo'];

export type LoaiBuoc =
  | 'xuat_phat' | 'di_thang' | 're_trai' | 're_phai' | 'cheo_trai' | 'cheo_phai' | 'quay_dau' | 'vong_xuyen' | 'qua_pha' | 'den_noi';
export interface BuocDi { loai: LoaiBuoc; chi_dan: string; quang_duong_m: number }
export interface KetQuaChiDuong {
  /** osrm: đường đi thật theo bản đồ đường; duong_thang: chưa tìm được đường, chỉ có đường chim bay. */
  nguon: 'osrm' | 'duong_thang';
  kieu: KieuDi;
  quang_duong_m: number;
  thoi_gian_giay: number;
  /** Tọa độ [kinh độ, vĩ độ] theo thứ tự đi. */
  toa_do: [number, number][];
  buoc: BuocDi[];
  /** Khoảng cách từ cuối đường trên bản đồ tới đúng vị trí điểm (đường đất, lối vào chưa có trên bản đồ nền). */
  doan_cuoi_m: number;
}

export interface CauHinhChiDuong {
  /** Địa chỉ gốc của OSRM cho từng kiểu đi, ví dụ http://osrm-xe-may:5000. Thiếu thì dùng đường thẳng. */
  xe_may?: string;
  di_bo?: string;
  /** Thời gian chờ OSRM (ms). */
  thoiGianCho?: number;
}

/** km/giờ */
export const TOC_DO: Record<KieuDi, number> = { xe_may: 25, di_bo: 4.5 };
/** Đường thật thường dài hơn đường chim bay; dùng hệ số này để ước tính thời gian khi chưa có đường. */
const HE_SO_VONG = 1.3;
/** Khoảng cách tối đa giữa điểm đi và điểm đến (km): ngoài phạm vi dữ liệu đường của xã và tránh dùng làm dịch vụ tìm đường chung. */
export const XA_TOI_DA_KM = 100;

export function khoangCachM(a: [number, number], b: [number, number]): number {
  const R = 6_371_008.8;
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLon = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

const giay = (m: number, kieu: KieuDi) => Math.round((m / 1000 / TOC_DO[kieu]) * 3600);
const lamTron = (m: number) => (m < 100 ? Math.round(m / 5) * 5 : Math.round(m / 10) * 10);

export function duongThang(tu: [number, number], den: [number, number], kieu: KieuDi): KetQuaChiDuong {
  const d = khoangCachM(tu, den);
  return {
    nguon: 'duong_thang', kieu, quang_duong_m: Math.round(d), thoi_gian_giay: giay(d * HE_SO_VONG, kieu),
    toa_do: [tu, den], buoc: [], doan_cuoi_m: 0,
  };
}

// ---------------- Chỉ dẫn tiếng Việt từ các bước của OSRM ----------------
interface BuocOsrm {
  distance: number; name?: string; ref?: string; mode?: string;
  maneuver: { type: string; modifier?: string; exit?: number };
}
interface PhanHoiOsrm {
  code: string;
  routes?: { distance: number; geometry: { coordinates: [number, number][] }; legs: { steps: BuocOsrm[] }[] }[];
  waypoints?: { location: [number, number] }[];
}

const HUONG: Record<string, [LoaiBuoc, string]> = {
  uturn: ['quay_dau', 'Quay đầu'],
  'sharp right': ['re_phai', 'Rẽ gắt sang phải'],
  right: ['re_phai', 'Rẽ phải'],
  'slight right': ['cheo_phai', 'Chếch sang phải'],
  straight: ['di_thang', 'Đi thẳng'],
  'slight left': ['cheo_trai', 'Chếch sang trái'],
  left: ['re_trai', 'Rẽ trái'],
  'sharp left': ['re_trai', 'Rẽ gắt sang trái'],
};
/** Tên đã có chữ chỉ loại đường thì không thêm "đường" phía trước. */
const CO_LOAI_DUONG = /^(đường|quốc lộ|tỉnh lộ|hương lộ|huyện lộ|đường tỉnh|đường huyện|hẻm|ngõ|ngách|kiệt|cầu|phà|bến|kênh|rạch|lộ|ql|đt|dt|tl|hl)(?![\p{L}\p{N}])/iu;

function tenDuong(b: BuocOsrm): string {
  const ten = (b.name ?? '').trim();
  const so = (b.ref ?? '').split(';')[0]!.trim();
  if (ten && so && !ten.includes(so)) return `${CO_LOAI_DUONG.test(ten) ? ten : `đường ${ten}`} (${so})`;
  if (ten) return CO_LOAI_DUONG.test(ten) ? ten : `đường ${ten}`;
  if (so) return so;
  return '';
}

function vietChiDan(b: BuocOsrm, dau: boolean): { loai: LoaiBuoc; chi_dan: string } | 'noi_vao_truoc' {
  const t = b.maneuver.type;
  const ten = tenDuong(b);
  const vao = ten ? ` vào ${ten}` : '';
  const theo = ten ? ` theo ${ten}` : '';
  if (t === 'arrive') return { loai: 'den_noi', chi_dan: 'Đến nơi' };
  if (b.mode === 'ferry') return { loai: 'qua_pha', chi_dan: `Qua phà, đò${ten ? ` (${ten})` : ''}` };
  if (t === 'depart' || dau) return { loai: 'xuat_phat', chi_dan: `Bắt đầu đi${theo}` };
  // Đổi tên đường hoặc đi tiếp mà không rẽ (chỉ hơi cong) thì gộp vào bước trước; có rẽ thật thì vẫn là một bước.
  const khongRe = !b.maneuver.modifier || ['straight', 'slight left', 'slight right'].includes(b.maneuver.modifier);
  if ((t === 'new name' || t === 'continue') && khongRe) return 'noi_vao_truoc';
  if (t === 'roundabout' || t === 'rotary' || t === 'roundabout turn' || t === 'exit roundabout' || t === 'exit rotary') {
    const loi = b.maneuver.exit ? `, ra ở lối thứ ${b.maneuver.exit}` : '';
    return { loai: 'vong_xuyen', chi_dan: `Vào vòng xuyến${loi}${vao}` };
  }
  const [loai, chu] = HUONG[b.maneuver.modifier ?? 'straight'] ?? HUONG.straight!;
  if (t === 'fork') {
    const ben = loai === 're_trai' || loai === 'cheo_trai' ? 'bên trái' : loai === 're_phai' || loai === 'cheo_phai' ? 'bên phải' : 'ở giữa';
    return { loai, chi_dan: `Đi theo nhánh ${ben}${vao}` };
  }
  if (t === 'end of road') return { loai, chi_dan: `Đến cuối đường, ${chu.toLowerCase()}${vao}` };
  if (loai === 'di_thang') return { loai, chi_dan: `Đi thẳng${theo}` };
  return { loai, chi_dan: `${chu}${vao}` };
}

/** Đổi phản hồi OSRM thành kết quả chỉ đường. Trả null khi OSRM không có đường. */
export function docPhanHoiOsrm(ph: PhanHoiOsrm, tu: [number, number], den: [number, number], kieu: KieuDi): KetQuaChiDuong | null {
  const r = ph.code === 'Ok' ? ph.routes?.[0] : undefined;
  if (!r) return null;
  const toaDo = [...r.geometry.coordinates];
  // Đoạn nối từ vị trí thật tới đường gần nhất (đầu) và từ cuối đường tới đúng vị trí điểm (cuối).
  const dauDuong = toaDo[0] ?? tu;
  const cuoiDuong = toaDo[toaDo.length - 1] ?? den;
  const doanDau = khoangCachM(tu, dauDuong);
  const doanCuoi = khoangCachM(cuoiDuong, den);
  if (doanDau > 3) toaDo.unshift(tu);
  if (doanCuoi > 3) toaDo.push(den);

  const buoc: BuocDi[] = [];
  const cacBuoc = r.legs.flatMap((l) => l.steps);
  cacBuoc.forEach((b, i) => {
    const v = vietChiDan(b, i === 0);
    if (v === 'noi_vao_truoc') {
      const truoc = buoc[buoc.length - 1];
      if (truoc) { truoc.quang_duong_m += b.distance; return; }
      buoc.push({ loai: 'di_thang', chi_dan: `Đi thẳng${tenDuong(b) ? ` theo ${tenDuong(b)}` : ''}`, quang_duong_m: b.distance });
      return;
    }
    // Bước không đi được mét nào (trừ bước đến nơi) không cần nói.
    if (b.distance < 1 && v.loai !== 'den_noi' && i > 0) return;
    buoc.push({ ...v, quang_duong_m: b.distance });
  });
  // Đoạn đầu (từ vị trí thật ra tới đường) cộng vào bước xuất phát.
  if (buoc[0] && doanDau > 3) buoc[0].quang_duong_m += doanDau;
  for (const b of buoc) b.quang_duong_m = lamTron(b.quang_duong_m);

  const tong = r.distance + (doanDau > 3 ? doanDau : 0) + (doanCuoi > 3 ? doanCuoi : 0);
  return {
    nguon: 'osrm', kieu, quang_duong_m: Math.round(tong), thoi_gian_giay: giay(tong, kieu),
    toa_do: toaDo.map(([x, y]) => [Math.round(x * 1e6) / 1e6, Math.round(y * 1e6) / 1e6]),
    buoc, doan_cuoi_m: Math.round(doanCuoi),
  };
}

export interface TimDuongKetQua { ket_qua: KetQuaChiDuong; loi?: string }

/** Tìm đường; mọi lỗi của bộ tìm đường đều lùi về đường thẳng (kèm lý do để ghi nhật ký vận hành). */
export async function timDuong(ch: CauHinhChiDuong, tu: [number, number], den: [number, number], kieu: KieuDi): Promise<TimDuongKetQua> {
  const goc = ch[kieu];
  if (!goc) return { ket_qua: duongThang(tu, den, kieu), loi: 'chua_cau_hinh' };
  const url = `${goc.replace(/\/+$/, '')}/route/v1/driving/${tu[0]},${tu[1]};${den[0]},${den[1]}`
    + '?overview=full&geometries=geojson&steps=true&alternatives=false';
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(ch.thoiGianCho ?? 4000), headers: { Accept: 'application/json' } });
    // OSRM trả 400 kèm code NoRoute/NoSegment khi không có đường: vẫn đọc thân để biết lý do.
    const ph = (await r.json()) as PhanHoiOsrm;
    const kq = docPhanHoiOsrm(ph, tu, den, kieu);
    if (kq) return { ket_qua: kq };
    return { ket_qua: duongThang(tu, den, kieu), loi: `osrm_${ph.code ?? r.status}` };
  } catch (e) {
    return { ket_qua: duongThang(tu, den, kieu), loi: `osrm_khong_tra_loi: ${(e as Error).name}` };
  }
}
