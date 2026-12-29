import type { Ap, Diem, HoSoAp, NoiDung, SanPham } from '../kieu';
import { chuGioSuKien, chuMoCua, chuNgaySuKien, dsSuKienSapToi, trangThaiMoCua } from '../tien-ich';

/**
 * Hỏi đáp bằng lời: hiểu câu hỏi tiếng Việt ngắn của bà con rồi tìm câu trả lời trong nội dung đã duyệt của xã.
 * Chạy hoàn toàn trên máy (không gửi câu hỏi đi đâu), không dùng mô hình ngôn ngữ: chỉ trả lời bằng dữ liệu có thật,
 * không bịa. Không tìm thấy thì nói rõ là chưa có và gợi ý cách hỏi khác.
 */

export interface DuLieuHoi {
  noiDung: NoiDung[]; diem: Diem[]; sanPham: SanPham[]; ap: (Ap & Partial<HoSoAp>)[];
  /** Ấp người dùng đã chọn ở trang chủ: ưu tiên khi câu hỏi chung chung ("nhà văn hóa mở cửa mấy giờ"). */
  apChon?: string | null;
}
export type Y = 'gio' | 'vi_tri' | 'gia' | 'lien_he' | 'lich' | 'ocop' | 'chao' | 'chung';
export interface KetQua {
  kieu: 'diem' | 'san_pham' | 'noi_dung' | 'ap'; id: number | string; tieuDe: string; phu: string; href: string;
  /** Nút thêm (Chỉ đường…). */
  them?: { chu: string; href: string };
}
export interface TraLoi {
  /** Câu trả lời hiện trên màn hình. */ chu: string;
  /** Câu đọc lên (giờ, dấu chấm giữa đã đổi sang lời nói). */ doc: string;
  y: Y; ketQua: KetQua[]; timThay: boolean;
}

// ---------------- Chuẩn hóa chữ ----------------
export const boDau = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const coDau = (s: string) => boDau(s) !== s.toLowerCase();
/** Tách tiếng (âm tiết) thường, giữ dấu; bỏ dấu câu. */
export const tachTieng = (s: string) => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);

/** Tiếng chỉ để hỏi, xưng hô, đệm: không dùng để tìm tên. "chợ", "giá" có dấu nên không lẫn với "cho", "gia". */
const DUNG = new Set([
  'ở', 'đâu', 'mấy', 'giờ', 'là', 'gì', 'có', 'không', 'ko', 'hông', 'hổng', 'của', 'cho', 'em', 'anh', 'chị', 'tôi', 'tui', 'mình', 'bà', 'con', 'cô', 'chú', 'bác',
  'ơi', 'hỏi', 'muốn', 'biết', 'nào', 'thế', 'vậy', 'vầy', 'ạ', 'nhé', 'nha', 'thì', 'và', 'với', 'đi', 'đến', 'tới', 'về', 'cái', 'những', 'các', 'mấy', 'được',
  'xin', 'cho', 'hãy', 'giúp', 'coi', 'xem', 'nói', 'kể', 'nghe', 'đường', 'chỉ', 'mở', 'cửa', 'đóng', 'bao', 'nhiêu', 'tiền', 'giá', 'mua', 'bán', 'ai', 'khi',
  'lúc', 'hôm', 'nay', 'mai', 'tuần', 'này', 'sắp', 'tới', 'ngày', 'nằm', 'chỗ', 'hướng', 'dẫn', 'số', 'điện', 'thoại', 'liên', 'hệ', 'gọi', 'thông', 'tin',
  'ra', 'sao', 'như', 'thông', 'tin', 'gì', 'đó', 'kia', 'ấy', 'hả', 'hen', 'nghen', 'dạ', 'vâng', 'à', 'ừ', 'làm', 'việc', 'còn', 'nữa', 'thêm', 'trên', 'trong', 'tại',
]);
const DUNG_KHONG_DAU = new Set([...DUNG].map(boDau).filter((x) => !['cho', 'gia', 'chi', 'ba'].includes(x)));
const laDung = (t: string) => (coDau(t) ? DUNG.has(t) : DUNG_KHONG_DAU.has(t));

/** Hai tiếng bằng nhau; người gõ không dấu thì so không dấu. */
const bang = (q: string, w: string) => q === w || (!coDau(q) && boDau(w) === q);

// ---------------- Ý của câu hỏi ----------------
const Y_MAU: [Y, RegExp][] = [
  ['chao', /^ (xin chao|chao|alo|a lo|hello) |giup (gi|duoc gi)|hoi (gi|duoc gi)|lam (duoc )?gi duoc/],
  ['gio', /may gio|gio (nao|mo|lam viec|giac)|mo cua|dong cua|con mo|mo (khong|ko|chua|hong)|lam viec (luc|tu|den)|ngay nao (mo|nghi)|nghi (ngay|thu)/],
  ['lien_he', /so dien thoai|dien thoai|lien he|lien lac|goi (cho|ai|so)|\bsdt\b|zalo/],
  ['gia', /\bgia\b|bao nhieu tien|may tien|bao nhieu (mot|1) ?(ky|kg|kilo|trai|hop|goi)|ban (sao|bao nhieu)/],
  ['vi_tri', /o dau|cho nao|duong (di|den|toi|ve|nao)|chi duong|di (den|toi|ve|sao|the nao|duong nao)|dia chi|nam o|toa lac|huong dan duong|mua o dau|ban o dau|o cho nao/],
  ['lich', /\blich\b(?! su)|khi nao|bao gio|ngay nao|tuan nay|hom nay|ngay mai|sap toi|sap dien ra|co gi moi|co su kien|su kien|\bhop\b|tiem|chi tra|sinh hoat/],
  ['ocop', /ocop|o cop|dac san|san pham|trai cay|dac trung|qua (tang|mang ve)/],
];
export function hieuY(cau: string): Y {
  const c = ` ${boDau(cau).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()} `;
  const thuong = cau.normalize('NFC').toLowerCase();
  for (const [y, re] of Y_MAU) {
    if (!re.test(c)) continue;
    // Có dấu thì phân biệt "giá" với "gia đình".
    if (y === 'gia' && coDau(thuong) && !/giá|tiền/.test(thuong)) continue;
    return y;
  }
  return 'chung';
}

// ---------------- Chấm điểm khớp tên ----------------
function diemKhop(qTieng: string[], ten: string, phu: string[]): number {
  const t = tachTieng(ten);
  const p = phu.flatMap(tachTieng);
  let d = 0;
  const qLoc = qTieng.filter((x) => !laDung(x));
  for (const q of qLoc) {
    if (t.some((w) => bang(q, w))) d += 2;
    else if (p.some((w) => bang(q, w))) d += 0.4;
  }
  // Cặp tiếng liền nhau trùng với tên ("ngã sáu", "năm roi") được cộng thêm: tên riêng thường là hai tiếng.
  for (let i = 0; i + 1 < qTieng.length; i++) {
    for (let j = 0; j + 1 < t.length; j++) if (bang(qTieng[i]!, t[j]!) && bang(qTieng[i + 1]!, t[j + 1]!)) { d += 3; break; }
  }
  return d;
}

/** Từ chỉ loại chỗ, viết có dấu để "chợ" không lẫn với "cho"; người gõ không dấu thì so không dấu. */
const LOAI_TU: [RegExp, Diem['loai'][]][] = [
  [/chợ|mua sắm/, ['cho_dich_vu']],
  [/nhà văn hóa|nhà văn hoá|nvh|thư viện|đọc sách/, ['nha_van_hoa']],
  [/hành chính|ủy ban|uỷ ban|ubnd|làm giấy|giấy tờ|công chứng|chứng thực|hồ sơ|căn cước/, ['co_quan']],
  [/vườn|du lịch|tham quan|đi chơi/, ['du_lich', 'co_so_ocop']],
  [/di tích|đình làng|chùa|miếu|đền thờ/, ['di_tich']],
];
const LOAI_TU_KHONG_DAU: [RegExp, Diem['loai'][]][] = LOAI_TU.map(([re, l]) => [new RegExp(`\\b(${boDau(re.source)})\\b`), l]);

interface UngVien { kieu: KetQua['kieu']; diem: number; ref: Diem | SanPham | NoiDung | DuLieuHoi['ap'][number] }

function timUngVien(cau: string, du: DuLieuHoi): UngVien[] {
  const q = tachTieng(cau);
  const thuong = cau.normalize('NFC').toLowerCase();
  const ds: UngVien[] = [];
  // Ấp được nhắc tên trong câu ("ấp Tân Hưng"): ưu tiên nơi thuộc ấp ấy.
  const apNhac = du.ap.find((a) => diemKhop(q, a.ten.replace(/^ấp\s+/i, ''), []) >= 5)?.ma ?? null;
  const apUuTien = apNhac ?? du.apChon ?? null;
  const loaiNhac = (coDau(thuong) ? LOAI_TU.filter(([re]) => re.test(thuong)) : LOAI_TU_KHONG_DAU.filter(([re]) => re.test(boDau(thuong)))).flatMap(([, l]) => l);

  for (const d of du.diem) {
    let s = diemKhop(q, d.ten, [d.mo_ta, d.dia_chi, d.noi_bat ?? '']);
    if (loaiNhac.includes(d.loai)) s += 2.5;
    if (s > 0 && apUuTien && d.ap_ma === apUuTien) s += 1.5;
    if (s > 0) ds.push({ kieu: 'diem', diem: s, ref: d });
  }
  for (const p of du.sanPham) {
    const s = diemKhop(q, p.ten, [p.mo_ta, p.chu_the, p.mua_vu]) + (apUuTien && p.ap_ma === apUuTien ? 0.5 : 0);
    if (s > 0.5) ds.push({ kieu: 'san_pham', diem: s + 0.3, ref: p });
  }
  for (const n of du.noiDung) {
    const s = diemKhop(q, n.tieu_de, [n.tom_tat, n.dia_diem ?? '']) * 0.8;
    if (s > 0.5) ds.push({ kieu: 'noi_dung', diem: s, ref: n });
  }
  for (const a of du.ap) {
    const s = diemKhop(q, a.ten, []);
    // Chỉ chọn trang ấp khi câu chỉ nói về ấp ("ấp Tân Hưng có gì"), không khi ấp chỉ là nơi chốn của điểm khác.
    if (s >= 5) ds.push({ kieu: 'ap', diem: s + (loaiNhac.length ? -1 : 3), ref: a });
  }
  // Bằng điểm thì theo thứ tự ấp của xã (ấp 1 trước), để câu trả lời ổn định.
  const thuTu = (u: UngVien) => {
    const ma = (u.ref as { ap_ma?: string | null }).ap_ma;
    return du.ap.find((a) => a.ma === ma)?.thu_tu ?? 99;
  };
  return ds.sort((a, b) => b.diem - a.diem || thuTu(a) - thuTu(b));
}

// ---------------- Lời nói ----------------
/** Đổi chữ trên màn hình thành lời đọc tự nhiên: 07:00-11:00 → "7 giờ đến 11 giờ"; "·" → ngắt câu. */
export function thanhLoiDoc(s: string): string {
  return s
    .replace(/(\d{1,2})[:h](\d{2})\s*[-–—]\s*(\d{1,2})[:h](\d{2})/g, (_, a, b, c, d) => `${gioDoc(a, b)} đến ${gioDoc(c, d)}`)
    .replace(/(\d{1,2}):(\d{2})/g, (_, a, b) => gioDoc(a, b))
    .replace(/\s*·\s*/g, ', ')
    .replace(/\bOCOP\b/g, 'Ô cốp')
    .replace(/(\d)\s*km\b/g, '$1 ki lô mét')
    .replace(/\bHTX\b/g, 'hợp tác xã')
    .replace(/\bUBND\b/g, 'Ủy ban nhân dân')
    .replace(/\s+/g, ' ').trim();
}
const gioDoc = (h: string, m: string) => `${Number(h)} giờ${m === '00' ? '' : ` ${Number(m)}`}`;

const cauDau = (s: string, toiDa = 220) => {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= toiDa) return t;
  const cat = t.slice(0, toiDa);
  const dau = Math.max(cat.lastIndexOf('. '), cat.lastIndexOf('; '));
  return dau > 60 ? cat.slice(0, dau + 1) : `${cat.slice(0, cat.lastIndexOf(' '))}…`;
};
const thuongDau = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** Ô còn để chữ mẫu ("[Giá tham khảo]", "……") coi như chưa có. */
const coThat = (s: string | null | undefined) => !!s && !/^\s*(\[.*\]|…+|\.{3,}|-+)\s*$/.test(s);
const ket = (...s: (string | false | null | undefined)[]) => s.filter(Boolean).map((x) => String(x).trim().replace(/[.。]$/, '')).filter(Boolean).join('. ') + '.';

function theDiem(d: Diem): KetQua {
  return { kieu: 'diem', id: d.id, tieuDe: d.ten, phu: d.dia_chi || d.ap_ten || '', href: `/diem/${d.id}`, them: { chu: 'Chỉ đường', href: `/chi-duong/${d.id}` } };
}
function theSp(p: SanPham): KetQua {
  return { kieu: 'san_pham', id: p.id, tieuDe: p.ten, phu: [p.hang_sao ? `OCOP ${p.hang_sao} sao` : 'Sản phẩm đặc trưng', p.ap_ten].filter(Boolean).join(' · '), href: `/san-pham/${p.id}` };
}
function theNd(n: NoiDung, bay: Date): KetQua {
  const phu = n.loai === 'su_kien' && n.bat_dau ? `${chuNgaySuKien(n.bat_dau, bay)} · ${chuGioSuKien(n)}${n.dia_diem ? ` · ${n.dia_diem}` : ''}` : n.tom_tat;
  return { kieu: 'noi_dung', id: n.id, tieuDe: n.tieu_de, phu, href: `/noi-dung/${n.id}` };
}
function theAp(a: DuLieuHoi['ap'][number]): KetQua {
  return { kieu: 'ap', id: a.ma, tieuDe: a.ten, phu: 'Trang của ấp', href: `/ap/${a.ma}` };
}

function loiGio(d: Diem, bay: Date): string {
  const tt = trangThaiMoCua(d.gio_theo_ngay, bay);
  const bayGio = tt ? chuMoCua(tt).chu : '';
  if (!bayGio && !d.gio_mo_cua) return ket(`${d.ten} chưa ghi giờ mở cửa`, d.lien_he && `Anh chị gọi ${d.lien_he} để hỏi trước`);
  return ket(bayGio ? `${d.ten}: ${bayGio}` : `${d.ten} mở cửa: ${thuongDau(d.gio_mo_cua)}`, bayGio && d.gio_mo_cua && `Giờ mở cửa: ${d.gio_mo_cua}`);
}
function loiViTri(d: Diem): string {
  return ket(`${d.ten} ở ${d.dia_chi || d.ap_ten || 'trong xã'}`, d.duong_vao, 'Bấm Chỉ đường bên dưới để xem đường đi');
}
function loiLienHe(ten: string, lh: string | null | undefined): string {
  return lh ? ket(`Số liên hệ của ${ten}: ${lh}`) : ket(`${ten} chưa có số liên hệ trên hệ thống`);
}
function loiSp(p: SanPham): string {
  const hang = p.hang_sao ? `sản phẩm OCOP ${p.hang_sao} sao` : 'sản phẩm đặc trưng';
  return ket(`${p.ten} là ${hang}${p.chu_the ? ` của ${p.chu_the}` : ''}${p.ap_ten ? `, ${p.ap_ten}` : ''}`, p.mo_ta && cauDau(p.mo_ta, 160), p.mua_vu && `Mùa vụ: ${p.mua_vu}`);
}
function loiSuKien(n: NoiDung, bay: Date): string {
  if (!n.bat_dau) return ket(n.tieu_de, n.tom_tat && cauDau(n.tom_tat, 160));
  return ket(`${n.tieu_de}: ${chuNgaySuKien(n.bat_dau, bay).toLowerCase()}, lúc ${chuGioSuKien(n)}${n.dia_diem ? `, tại ${n.dia_diem}` : ''}`);
}

export const GOI_Y = [
  'Nhà văn hóa ấp mở cửa mấy giờ?',
  'Tuần này ở ấp có lịch gì?',
  'Xã mình có sản phẩm OCOP nào?',
  'Chợ Ngã Sáu ở đâu?',
  'Làm giấy tờ ở đâu?',
];
const LOI_CHAO = 'Anh chị chạm nút micro rồi hỏi ngắn gọn, ví dụ: Nhà văn hóa mở cửa mấy giờ, tuần này ở ấp có lịch gì, chợ Ngã Sáu ở đâu, hay xã mình có sản phẩm OCOP nào.';

function traVe(chu: string, y: Y, ketQua: KetQua[], timThay = true): TraLoi {
  return { chu, doc: thanhLoiDoc(chu), y, ketQua: ketQua.slice(0, 4), timThay };
}

/** Trả lời một câu hỏi. Nhiều cách nhận giọng cho nhiều bản nghe khác nhau: chọn bản khớp dữ liệu nhất bằng chonBanNghe. */
export function traLoi(cau: string, du: DuLieuHoi, bay = new Date()): TraLoi {
  const y = hieuY(cau);
  if (!cau.trim()) return traVe(LOI_CHAO, 'chao', [], false);
  if (y === 'chao') return traVe(LOI_CHAO, 'chao', []);
  const uv = timUngVien(cau, du);
  const dau = uv[0];
  const ganBang = dau ? uv.filter((u) => u.kieu === dau.kieu && u.diem >= dau.diem - 0.01) : [];

  // Hỏi lịch, sự kiện chung ("tuần này có gì", "sắp tới có họp không").
  if (y === 'lich' && (!dau || dau.kieu !== 'noi_dung' || dau.diem < 4)) {
    const apUu = du.apChon;
    const tatCa = dsSuKienSapToi(du.noiDung, bay, 7);
    const sk = apUu ? [...tatCa.filter((n) => n.ap_ma === apUu || !n.ap_ma), ...tatCa.filter((n) => n.ap_ma && n.ap_ma !== apUu)] : tatCa;
    const lienQuan = uv.filter((u) => u.kieu === 'noi_dung').map((u) => u.ref as NoiDung);
    if (sk.length) {
      const dauTien = sk.slice(0, 3).map((n) => loiSuKien(n, bay).replace(/\.$/, '')).join('. ');
      return traVe(ket(`Trong 7 ngày tới có ${sk.length} lịch`, dauTien), y, sk.map((n) => theNd(n, bay)));
    }
    if (lienQuan.length) return traVe(ket('Trong 7 ngày tới chưa có lịch nào được đăng', `Có bài liên quan: ${lienQuan[0]!.tieu_de}`), y, lienQuan.map((n) => theNd(n, bay)));
    return traVe(ket('Trong 7 ngày tới chưa có lịch nào được đăng', 'Anh chị xem mục Tin tức hoặc hỏi cán bộ ấp'), y, [], false);
  }

  // Hỏi sản phẩm chung ("xã có sản phẩm OCOP nào").
  if (y === 'ocop' && (!dau || dau.kieu !== 'san_pham' || dau.diem < 2)) {
    const sp = [...du.sanPham].sort((a, b) => (b.hang_sao ?? 0) - (a.hang_sao ?? 0));
    if (!sp.length) return traVe('Hiện chưa có sản phẩm nào được đăng.', y, [], false);
    const ten = sp.slice(0, 5).map((p) => p.hang_sao ? `${p.ten} (OCOP ${p.hang_sao} sao)` : p.ten).join(', ');
    return traVe(ket(`Xã có ${sp.length} sản phẩm OCOP và đặc trưng: ${ten}`), y, sp.map(theSp));
  }

  if (!dau || dau.diem < 1.5) {
    return traVe(ket('Dạ, chưa tìm thấy thông tin này trong nội dung của xã', 'Anh chị thử hỏi tên chỗ hoặc tên sản phẩm, ví dụ: chợ Ngã Sáu ở đâu'), y, [], false);
  }

  const r = dau.ref;
  const khac = ganBang.length > 1 ? ` Còn ${ganBang.length - 1} nơi khác cũng khớp, anh chị xem bên dưới.` : '';
  // Câu hỏi đã rõ một nơi thì chỉ hiện nơi ấy; nơi gần khớp (kém dưới 2 điểm) mới hiện thêm.
  const dsThe = ganBang.length > 1 ? ganBang : uv.filter((u) => u.kieu === dau.kieu && u.diem >= dau.diem - 2).slice(0, 3);
  if (dau.kieu === 'diem') {
    const d = r as Diem;
    const the = dsThe.map((u) => theDiem(u.ref as Diem));
    if (y === 'gio') return traVe(loiGio(d, bay) + khac, y, the);
    if (y === 'lien_he') return traVe(loiLienHe(d.ten, d.lien_he) + khac, y, the);
    if (y === 'vi_tri') return traVe(loiViTri(d) + khac, y, the);
    return traVe(ket(d.mo_ta ? `${d.ten}: ${cauDau(d.mo_ta, 180)}` : d.ten, !d.mo_ta && d.dia_chi && `Địa chỉ: ${d.dia_chi}`, d.gio_mo_cua && `Giờ mở cửa: ${d.gio_mo_cua}`) + khac, y, the);
  }
  if (dau.kieu === 'san_pham') {
    const p = r as SanPham;
    const the = dsThe.map((u) => theSp(u.ref as SanPham));
    const noiBan = p.diem_id ? du.diem.find((d) => d.id === p.diem_id) : undefined;
    if (noiBan) the.push(theDiem(noiBan));
    if (y === 'gia') return traVe(coThat(p.gia_tham_khao) ? ket(`Giá tham khảo ${p.ten}: ${p.gia_tham_khao}`) : ket(`${p.ten} chưa có giá trên hệ thống`, p.lien_he ? `Anh chị gọi ${p.lien_he} để hỏi giá` : noiBan && `Anh chị hỏi tại ${noiBan.ten}`), y, the);
    if (y === 'lien_he') return traVe(loiLienHe(p.chu_the || p.ten, p.lien_he), y, the);
    if (y === 'vi_tri') return traVe(noiBan ? ket(`${p.ten} mua tại ${noiBan.ten}`, noiBan.dia_chi && `Địa chỉ: ${noiBan.dia_chi}`) : ket(`${p.ten} của ${p.chu_the || 'cơ sở sản xuất'}`, p.lien_he ? `Liên hệ ${p.lien_he}` : 'Hệ thống chưa ghi nơi bán, anh chị bấm vào sản phẩm để xem thêm'), y, the);
    return traVe(loiSp(p), y, the);
  }
  if (dau.kieu === 'ap') {
    const a = r as DuLieuHoi['ap'][number];
    const gt = a.gioi_thieu ? cauDau(a.gioi_thieu.split(/\n+/)[0]!, 240) : '';
    const nvh = du.diem.find((d) => d.loai === 'nha_van_hoa' && d.ap_ma === a.ma);
    return traVe(ket(gt || `Mời anh chị xem trang ${a.ten}`), y, [theAp(a), ...(nvh ? [theDiem(nvh)] : [])]);
  }
  const n = r as NoiDung;
  const the = dsThe.map((u) => theNd(u.ref as NoiDung, bay));
  if (n.loai === 'su_kien') return traVe(loiSuKien(n, bay), y, the);
  return traVe(ket(n.tieu_de, n.tom_tat && cauDau(n.tom_tat, 200), 'Bấm vào bài bên dưới để đọc hoặc nghe đọc cả bài'), y, the);
}

/** Nhận giọng có thể đưa vài bản nghe ("chợ ngã sáu", "chờ ngã sáu"): chọn bản tìm thấy nhiều nhất trong dữ liệu. */
export function chonBanNghe(ban: string[], du: DuLieuHoi): string {
  if (ban.length <= 1) return ban[0] ?? '';
  let tot = ban[0]!; let diemTot = -1;
  ban.forEach((b, i) => {
    const uv = timUngVien(b, du);
    const d = (uv[0]?.diem ?? 0) + (hieuY(b) !== 'chung' ? 1 : 0) - i * 0.3;
    if (d > diemTot) { diemTot = d; tot = b; }
  });
  return tot;
}
