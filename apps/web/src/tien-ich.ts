import type { AnhDiem, Diem, KieuDi } from './kieu';
/** Ngày giờ theo giờ Việt Nam, dù máy đặt múi giờ nào. */
const MUI_GIO = 'Asia/Ho_Chi_Minh';
export function ngayVN(iso: string | null | undefined, kieu: 'ngan' | 'dai' = 'ngan', n: 'vi' | 'en' = 'vi') {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString(n === 'en' ? 'en-GB' : 'vi-VN', kieu === 'dai'
    ? { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: MUI_GIO }
    : { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: MUI_GIO });
}
export function gioVN(d: Date) {
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: MUI_GIO });
}
/** Thứ trong tuần theo giờ Việt Nam: 1 = Thứ Hai … 7 = Chủ nhật (giống cột ngay_trong_tuan). */
export function thuVN(d: Date): number {
  const s = d.toLocaleDateString('en-US', { weekday: 'short', timeZone: MUI_GIO });
  return ({ Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 } as Record<string, number>)[s] ?? 1;
}
/** Ngày dạng YYYY-MM-DD và giờ HH:MM theo giờ Việt Nam. */
export function ngayGioVN(d: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: MUI_GIO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(d).map((x) => [x.type, x.value]));
  const gio = p.hour === '24' ? '00' : p.hour;
  return { ngay: `${p.year}-${p.month}-${p.day}`, gio: `${gio}:${p.minute}` };
}

/** Tách thân bài thành đoạn văn (mỗi dòng một đoạn). */
export const doanVan = (s: string) => s.split(/\n+/).map((x) => x.trim()).filter(Boolean);

/**
 * Mở Google Maps (ứng dụng trên điện thoại tự mở) để dẫn đường bằng giọng nói. Không gửi kèm điểm xuất phát:
 * Google Maps tự lấy vị trí hiện tại của máy. Đường dẫn của Google chỉ có kiểu lái xe/đi bộ; người dùng chọn "xe máy" trong ứng dụng.
 */
export const duongChiDuong = (vi: number, kinh: number, kieu: KieuDi = 'xe_may') =>
  `https://www.google.com/maps/dir/?api=1&destination=${vi},${kinh}&travelmode=${kieu === 'di_bo' ? 'walking' : 'driving'}`;

// ---------------- Khoảng cách, thời gian đi ----------------
/** Khoảng cách theo đường chim bay (mét) giữa hai tọa độ [kinh độ, vĩ độ]. */
export function khoangCachM(a: [number, number], b: [number, number]): number {
  const R = 6_371_008.8;
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLon = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** Tốc độ trung bình đường làng (km/giờ), giống máy chủ; đường thật dài hơn đường chim bay khoảng 1,3 lần. */
export const TOC_DO: Record<KieuDi, number> = { xe_may: 25, di_bo: 4.5 };
export const uocTinhGiay = (m: number, kieu: KieuDi, heSoVong = 1.3) => Math.round((m * heSoVong / 1000 / TOC_DO[kieu]) * 3600);

export function chuKhoangCach(m: number, n: 'vi' | 'en' = 'vi') {
  if (m < 1000) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  const km = m < 10_000 ? (Math.round(m / 100) / 10).toFixed(1) : String(Math.round(m / 1000));
  return `${n === 'vi' ? km.replace('.', ',') : km} km`;
}
/** Khoảng cách đường chim bay, ghi rõ để không lẫn với quãng đường đi thật. */
export function chuChimBay(m: number, n: 'vi' | 'en' = 'vi') {
  return `${chuKhoangCach(m, n)} ${n === 'vi' ? 'chim bay' : 'straight-line'}`;
}
export function chuThoiGian(giay: number, n: 'vi' | 'en' = 'vi') {
  const phut = Math.max(1, Math.round(giay / 60));
  if (phut < 60) return n === 'vi' ? `${phut} phút` : `${phut} min`;
  const gio = Math.floor(phut / 60); const du = phut % 60;
  if (n === 'en') return du ? `${gio} h ${du} min` : `${gio} h`;
  return du ? `${gio} giờ ${du} phút` : `${gio} giờ`;
}

/** Ảnh bìa rồi các ảnh thêm (bỏ trùng). */
export function dsAnhDiem(d: Pick<Diem, 'anh_bia' | 'ds_anh'>): AnhDiem[] {
  const ds: AnhDiem[] = d.anh_bia ? [{ anh: d.anh_bia }] : [];
  for (const a of d.ds_anh ?? []) if (!ds.some((x) => x.anh === a.anh)) ds.push(a);
  return ds;
}
/** Điểm nổi bật: mỗi dòng một ý. */
export const dongNoiBat = (s: string | undefined) => (s ?? '').split(/\n+/).map((x) => x.trim()).filter(Boolean);

// ---------------- Giờ mở cửa ----------------
export type TrangThaiMoCua =
  | { loai: 'dang_mo'; den: string | null } | { loai: 'sap_dong'; den: string }
  | { loai: 'da_dong'; mo_lai: string | null; thu: number | null } | { loai: 'theo_hen' } | { loai: 'nghi_hom_nay'; mo_lai: string | null; thu: number | null };
type KhungGio = 'nghi' | 'theo_hen' | 'ca_ngay' | [number, number][] | null;

/** Đọc chữ giờ một ngày: "07:00-11:00, 13:30-17:00", "7h - 11h30", "Nghỉ", "Theo hẹn", "Cả ngày". Không hiểu được thì trả null. */
export function docKhungGio(chu: string | undefined): KhungGio {
  if (chu === undefined) return 'nghi';
  const c = boDauThuong(chu);
  // Khung giờ đọc trước: "07:00-11:00, 13:30-17:00 (nghỉ trưa)" hay "7h-17h, liên hệ trước" vẫn là ngày có mở cửa.
  const phut = (g: string, p?: string) => Number(g) * 60 + Number(p ?? 0);
  const khung: [number, number][] = [];
  const re = /(\d{1,2})\s*(?:[:hg.]\s*(\d{2})?)?\s*(?:-|–|—|den|toi)\s*(\d{1,2})\s*(?:[:hg.]\s*(\d{2})?)?/g;
  for (const m of c.matchAll(re)) {
    const a = phut(m[1]!, m[2]); const b = phut(m[3]!, m[4]);
    if (a < 24 * 60 && b <= 24 * 60 && b > a) khung.push([a, b]);
  }
  if (khung.length) return khung.sort((x, y) => x[0] - y[0]);
  if (!c || /nghi|dong cua|khong mo/.test(c)) return 'nghi';
  if (/theo hen|hen truoc|lien he/.test(c)) return 'theo_hen';
  if (/ca ngay|24\/24|24 ?gio|24h/.test(c)) return 'ca_ngay';
  return null;
}
const boDauThuong = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
const hh = (p: number) => `${String(Math.floor(p / 60)).padStart(2, '0')}:${String(p % 60).padStart(2, '0')}`;

/** Đang mở hay đã đóng theo giờ Việt Nam. Không có giờ theo ngày, hoặc chữ giờ không đọc được: null (hiện nguyên chữ). */
export function trangThaiMoCua(gioTheoNgay: Record<string, string> | null | undefined, bay = new Date()): TrangThaiMoCua | null {
  if (!gioTheoNgay || !Object.keys(gioTheoNgay).length) return null;
  const thu = thuVN(bay);
  const { gio } = ngayGioVN(bay);
  const nay = Number(gio.slice(0, 2)) * 60 + Number(gio.slice(3));
  const homNay = docKhungGio(gioTheoNgay[String(thu)]);
  if (homNay === null) return null;
  if (homNay === 'theo_hen') return { loai: 'theo_hen' };
  if (homNay === 'ca_ngay') return { loai: 'dang_mo', den: null };
  if (Array.isArray(homNay)) {
    const dang = homNay.find(([a, b]) => nay >= a && nay < b);
    if (dang) return dang[1] - nay <= 30 ? { loai: 'sap_dong', den: hh(dang[1] % (24 * 60)) } : { loai: 'dang_mo', den: hh(dang[1] % (24 * 60)) };
    const sau = homNay.find(([a]) => a > nay);
    if (sau) return { loai: 'da_dong', mo_lai: hh(sau[0]), thu: null };
  }
  // Tìm ngày mở kế tiếp trong tuần.
  for (let k = 1; k <= 7; k++) {
    const t = ((thu - 1 + k) % 7) + 1;
    const kg = docKhungGio(gioTheoNgay[String(t)]);
    if (Array.isArray(kg) && kg.length) return { loai: homNay === 'nghi' ? 'nghi_hom_nay' : 'da_dong', mo_lai: hh(kg[0]![0]), thu: k === 1 ? 0 : t };
    if (kg === 'ca_ngay') return { loai: homNay === 'nghi' ? 'nghi_hom_nay' : 'da_dong', mo_lai: '00:00', thu: k === 1 ? 0 : t };
  }
  return { loai: homNay === 'nghi' ? 'nghi_hom_nay' : 'da_dong', mo_lai: null, thu: null };
}

const TEN_THU = { vi: ['', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'], en: ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] };
/** Chữ ngắn cho trạng thái mở cửa; mau: mo (xanh), dong (đỏ cam), trung (xám). thu = 0 nghĩa là ngày mai. */
export function chuMoCua(tt: TrangThaiMoCua, n: 'vi' | 'en' = 'vi'): { chu: string; mau: 'mo' | 'dong' | 'trung' } {
  const vi = n === 'vi';
  const khiNao = (gio: string | null, thu: number | null) => {
    if (!gio) return '';
    if (thu === null) return vi ? ` · mở lại ${gio}` : ` · reopens ${gio}`;
    if (thu === 0) return vi ? ` · mở ${gio} ngày mai` : ` · opens ${gio} tomorrow`;
    return vi ? ` · mở ${gio} ${TEN_THU.vi[thu]}` : ` · opens ${TEN_THU.en[thu]} ${gio}`;
  };
  switch (tt.loai) {
    case 'dang_mo': return { chu: vi ? `Đang mở${tt.den ? ` · đến ${tt.den}` : ' cả ngày'}` : `Open${tt.den ? ` · until ${tt.den}` : ' 24 hours'}`, mau: 'mo' };
    case 'sap_dong': return { chu: vi ? `Sắp đóng cửa · ${tt.den}` : `Closing soon · ${tt.den}`, mau: 'dong' };
    case 'theo_hen': return { chu: vi ? 'Theo hẹn, gọi trước khi đến' : 'By appointment', mau: 'trung' };
    case 'nghi_hom_nay': return { chu: (vi ? 'Hôm nay nghỉ' : 'Closed today') + khiNao(tt.mo_lai, tt.thu), mau: 'dong' };
    default: return { chu: (vi ? 'Đã đóng cửa' : 'Closed') + khiNao(tt.mo_lai, tt.thu), mau: 'dong' };
  }
}
/** Bảng giờ cả tuần để hiện (Thứ Hai trước). */
export const bangGio = (g: Record<string, string> | null | undefined, n: 'vi' | 'en' = 'vi') =>
  g && Object.keys(g).length ? [1, 2, 3, 4, 5, 6, 7].map((t) => ({ thu: t, ten: TEN_THU[n][t]!, gio: g[String(t)] ?? (n === 'vi' ? 'Nghỉ' : 'Closed') })) : [];

/** Video: chỉ nhúng tệp video trực tiếp (mp4, webm) cùng máy chủ hoặc https; trang ngoài thì mở liên kết. */
export function timVideo(thanBai: string): { tep?: string; lien?: string } {
  const url = thanBai.match(/https?:\/\/\S+|\/api\/v1\/tep\/\S+/)?.[0];
  if (!url) return {};
  if (/\.(mp4|webm)(\?|$)/i.test(url)) return { tep: url };
  return url.startsWith('https://') ? { lien: url } : {};
}

// ---------------- Đọc to bằng giọng tiếng Việt có sẵn trên máy ----------------
// Trình duyệt thường: window.speechSynthesis. Ứng dụng màn hình Android (WebView KHÔNG có speechSynthesis):
// từ bản 1.4.0 dùng cầu nối window.ApvhsAndroid.docTo/dungDoc/trangThaiDoc, đọc xong báo sự kiện apvhs:doc-xong.
type CauNoiDoc = { docTo(vanBan: string, luot: string, amLuong: number): boolean; dungDoc(): void; trangThaiDoc?(): string };
const cauNoiDoc = (): CauNoiDoc | undefined => {
  if (typeof window === 'undefined') return undefined;
  const a = (window as unknown as { ApvhsAndroid?: Partial<CauNoiDoc> }).ApvhsAndroid;
  return a?.docTo && a.dungDoc ? (a as CauNoiDoc) : undefined;
};
/** Trạng thái bộ đọc của ứng dụng Android: dang_khoi_dong | san_sang | khong_co_giong_viet | khong_co_bo_doc; trình duyệt: trinh_duyet. */
function trangThaiMay(): string {
  const a = cauNoiDoc();
  if (!a) return typeof window !== 'undefined' && 'speechSynthesis' in window ? 'trinh_duyet' : 'khong_ho_tro';
  try { return String((JSON.parse(a.trangThaiDoc?.() ?? '{}') as { trang_thai?: string }).trang_thai ?? 'khong_ro'); } catch { return 'khong_ro'; }
}
/** Giọng cài trên máy đọc được (hoặc đang khởi động, sắp đọc được). */
function giongMayDung(): boolean {
  const tt = trangThaiMay();
  if (tt === 'san_sang' || tt === 'dang_khoi_dong' || tt === 'khong_ro') return true;
  if (tt !== 'trinh_duyet') return false;
  // Trình duyệt: chưa nạp danh sách giọng thì cứ thử; đã nạp mà không có giọng Việt thì nhờ máy chủ (nếu có).
  const ds = window.speechSynthesis.getVoices();
  return ds.length === 0 || ds.some((v) => v.lang.toLowerCase().startsWith('vi')) || !docMayChu;
}

// Máy chủ đọc (Piper trên máy chủ dự án): dùng khi máy không có giọng tiếng Việt. Màn hình đã kích hoạt đăng ký hàm gọi.
type DocMayChu = (vanBan: string, tin?: AbortSignal) => Promise<Blob>;
let docMayChu: DocMayChu | null = null;
let mayChuLoiLuc = 0;
const NGHI_SAU_LOI_MS = 5 * 60_000;
const mayChuDung = () => !!docMayChu && Date.now() - mayChuLoiLuc > NGHI_SAU_LOI_MS;
export function datDocMayChu(f: DocMayChu | null) { docMayChu = f; mayChuLoiLuc = 0; }

/**
 * Trạng thái bộ đọc: dang_khoi_dong | san_sang | khong_co_giong_viet | khong_co_bo_doc (ứng dụng Android), trinh_duyet,
 * hoặc may_chu khi máy không có giọng tiếng Việt và đang nhờ máy chủ đọc.
 */
export function trangThaiGiongDoc(): string {
  const tt = trangThaiMay();
  return !giongMayDung() && mayChuDung() ? 'may_chu' : tt;
}
export function coTheDoc() { return !!cauNoiDoc() || (typeof window !== 'undefined' && 'speechSynthesis' in window) || !!docMayChu; }

/** Chia bài thành đoạn ≤ [toiDa] ký tự theo câu (máy chủ đọc từng đoạn, đoạn đầu ngắn để bắt đầu nói sớm). */
export function chiaDoan(vanBan: string, toiDa = 400): string[] {
  const cau = vanBan.match(/[^.!?\n]+[.!?]?/g)?.map((c) => c.trim()).filter(Boolean) ?? [];
  const kq: string[] = [];
  for (const c0 of cau) {
    // Câu quá dài: cắt ở dấu phẩy hoặc khoảng trắng.
    let c = c0;
    while (c.length > toiDa) {
      const cat = Math.max(c.lastIndexOf(',', toiDa), c.lastIndexOf(' ', toiDa));
      const i = cat > toiDa / 2 ? cat + 1 : toiDa;
      kq.push(c.slice(0, i).trim()); c = c.slice(i).trim();
    }
    const cuoi = kq.length ? kq[kq.length - 1]! : null;
    // Gộp câu ngắn, trừ đoạn đầu (để bắt đầu đọc nhanh).
    if (cuoi != null && kq.length > 1 && cuoi.length + 1 + c.length <= toiDa) kq[kq.length - 1] = `${cuoi} ${c}`;
    else if (c) kq.push(c);
  }
  return kq;
}

let amDangPhat: { dung(): void } | null = null;
let huyTai: AbortController | null = null;
/** Lỗi phát âm thanh gần nhất khi nhờ máy chủ đọc (gửi về quản trị để biết màn hình phát được hay không). */
let loiPhat: string | null = null;
export const loiPhatMayChu = () => loiPhat;

// Phát bằng Web Audio (giải mã WAV ngay trong trang): ổn định hơn thẻ <audio> trên WebView của các bo Rockchip,
// nơi thẻ <audio> với blob WAV chỉ ra tiếng "lụp bụp" rồi dừng. Không có Web Audio thì dùng thẻ <audio>.
type BoiCanh = AudioContext;
let boiCanh: BoiCanh | null = null;
function layBoiCanh(): BoiCanh | null {
  if (boiCanh) return boiCanh;
  const C = typeof window !== 'undefined'
    ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
  if (!C) return null;
  try { boiCanh = new C(); } catch { boiCanh = null; }
  return boiCanh;
}
/** Phát một đoạn âm thanh; trả hàm dừng. [xong](loi) chạy khi hết đoạn hoặc khi lỗi. */
async function phatDoan(blob: Blob, vol: number, xong: (loi: string | null) => void): Promise<{ dung(): void }> {
  const bc = layBoiCanh();
  if (bc) {
    try {
      if (bc.state === 'suspended') await bc.resume().catch(() => undefined);
      const buf = await bc.decodeAudioData(await blob.arrayBuffer());
      const nguon = bc.createBufferSource();
      const g = bc.createGain();
      g.gain.value = vol;
      nguon.buffer = buf;
      nguon.connect(g).connect(bc.destination);
      let daDung = false;
      nguon.onended = () => { if (!daDung) xong(bc.state === 'running' ? null : `web_audio_${bc.state}`); };
      nguon.start();
      return { dung() { daDung = true; try { nguon.stop(); } catch { /* đã dừng */ } } };
    } catch (e) {
      loiPhat = `giai_ma:${String((e as Error)?.name ?? e).slice(0, 20)}`;
      // Giải mã lỗi: thử thẻ <audio> bên dưới.
    }
  }
  const url = URL.createObjectURL(blob);
  const am = new Audio(url);
  am.volume = vol;
  let daDung = false;
  const het = (loi: string | null) => { URL.revokeObjectURL(url); if (!daDung) xong(loi); };
  am.onended = () => het(null);
  am.onerror = () => het(`audio_${am.error?.code ?? 0}`);
  am.play().catch((e) => het(`play:${String((e as Error)?.name ?? e).slice(0, 20)}`));
  return { dung() { daDung = true; am.pause(); URL.revokeObjectURL(url); } };
}

function docBangMayChu(vanBan: string, vol: number, luot: number, ket: () => void) {
  const doan = chiaDoan(vanBan);
  if (!doan.length || !docMayChu) return false;
  const f = docMayChu;
  const ac = new AbortController(); huyTai = ac;
  const tai: Promise<Blob>[] = [];
  const lay = (i: number) => (tai[i] ??= f(doan[i]!, ac.signal));
  const thoi = () => luot !== soLuot || ac.signal.aborted;
  const thoiDoc = () => { if (luot === soLuot) { xongLuot = null; datDang(null); } };
  const phat = async (i: number) => {
    if (thoi()) return;
    if (i >= doan.length) { ket(); return; }
    let blob: Blob;
    try { blob = await lay(i); } catch {
      if (thoi()) return;
      mayChuLoiLuc = Date.now();
      thoiDoc();
      return;
    }
    if (i + 1 < doan.length) lay(i + 1).catch(() => undefined);   // tải trước đoạn sau trong lúc đọc đoạn này
    if (thoi()) return;
    const bd = Date.now();
    const p = await phatDoan(blob, vol, (loi) => {
      if (amDangPhat === p) amDangPhat = null;
      if (thoi()) return;
      if (loi) { loiPhat = loi; thoiDoc(); return; }   // phát lỗi: dừng hẳn, không lướt qua các đoạn sau
      if (Date.now() - bd < 300 && blob.size > 20_000) { loiPhat = 'ket_thuc_som'; thoiDoc(); return; }
      loiPhat = null;
      void phat(i + 1);
    });
    if (thoi()) { p.dung(); return; }
    amDangPhat = p;
  };
  void phat(0);
  return true;
}

/** Đang đọc gì: khóa do nút đặt (để chỉ nút đó hiện "Dừng đọc"). Các thành phần theo dõi bằng useDangDoc. */
let dangDocKhoa: string | null = null;
let soLuot = 0;
let xongLuot: { luot: number; ket: (loi: boolean) => void } | null = null;
const nguoiNghe = new Set<() => void>();
const bao = () => nguoiNghe.forEach((f) => f());
function datDang(k: string | null) { if (dangDocKhoa !== k) { dangDocKhoa = k; bao(); } }
export const theoDoiDoc = (f: () => void) => { nguoiNghe.add(f); return () => { nguoiNghe.delete(f); }; };
export const khoaDangDoc = () => dangDocKhoa;
if (typeof window !== 'undefined') {
  window.addEventListener('apvhs:doc-xong', (e) => {
    const d = (e as CustomEvent<{ luot?: string; loi?: boolean }>).detail ?? {};
    if (xongLuot && String(xongLuot.luot) === d.luot) xongLuot.ket(!!d.loi);
  });
}

/**
 * Đọc [vanBan] (thay mọi lượt đang đọc). [xong] chạy khi đọc hết (không chạy khi bị dừng giữa chừng).
 * [khoa] cho biết nút nào đang đọc. Trả false nếu máy không đọc được (không có giọng tiếng Việt…).
 */
export function docTo(vanBan: string, amLuong = 1, xong?: () => void, khoa = 'chung') {
  dungMay(); xongLuot = null;
  const luot = ++soLuot;
  // Gọi [xong] trước: nếu nó đọc tiếp hoặc giữ khóa (đọc lần lượt) thì không tắt trạng thái "đang đọc".
  const ket = () => { if (luot !== soLuot) return; xongLuot = null; xong?.(); if (luot === soLuot) datDang(null); };
  const vol = Math.max(0, Math.min(1, amLuong));
  // Máy không có giọng tiếng Việt: nhờ máy chủ đọc rồi phát âm thanh.
  if (!giongMayDung() && mayChuDung()) {
    if (!docBangMayChu(vanBan, vol, luot, ket)) { datDang(null); return false; }
    datDang(khoa);
    return true;
  }
  const a = cauNoiDoc();
  if (a) {
    let ok = false;
    try { ok = a.docTo(vanBan, String(luot), Math.round(vol * 100)); } catch { ok = false; }
    if (!ok) { datDang(null); return false; }
    xongLuot = { luot, ket };
    datDang(khoa);
    return true;
  }
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) { datDang(null); return false; }
  const s = window.speechSynthesis;
  // Chia câu để trình đọc không bị ngắt với bài dài (một số máy Android giới hạn độ dài).
  const cau = vanBan.match(/[^.!?\n]+[.!?]?/g)?.map((c) => c.trim()).filter(Boolean) ?? [vanBan];
  if (!cau.length) { datDang(null); return false; }
  const giong = s.getVoices().find((v) => v.lang.toLowerCase().startsWith('vi'));
  cau.forEach((c, i) => {
    const u = new SpeechSynthesisUtterance(c);
    u.lang = 'vi-VN'; u.rate = 0.95; u.volume = vol;
    if (giong) u.voice = giong;
    if (i === cau.length - 1) { u.onend = ket; u.onerror = ket; }
    s.speak(u);
  });
  datDang(khoa);
  return true;
}
/** Giữ trạng thái "đang đọc" của [khoa] trong lúc nghỉ giữa hai đoạn (không phát tiếng). */
export function giuKhoaDoc(khoa: string) { soLuot++; xongLuot = null; datDang(khoa); }
export function dungDoc() { soLuot++; xongLuot = null; datDang(null); dungMay(); }
function dungMay() {
  huyTai?.abort(); huyTai = null;
  if (amDangPhat) { amDangPhat.dung(); amDangPhat = null; }
  const a = cauNoiDoc();
  if (a) { try { a.dungDoc(); } catch { /* bỏ qua */ } return; }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

// ---------------- Sự kiện: "Tuần này ở ấp" ----------------
type CoGio = { bat_dau?: string | null; ket_thuc?: string | null };
/** Sự kiện chưa kết thúc (không ghi giờ kết thúc thì tính 3 giờ sau khi bắt đầu), giống máy chủ. */
export function suKienCon(n: CoGio, bay = new Date()) {
  if (!n.bat_dau) return false;
  const het = n.ket_thuc ? new Date(n.ket_thuc) : new Date(new Date(n.bat_dau).getTime() + 3 * 3600_000);
  return het >= bay;
}
/** Sự kiện sắp tới hoặc đang diễn ra trong [soNgay] ngày, gần nhất trước. */
export function dsSuKienSapToi<T extends CoGio & { loai: string }>(ds: T[], bay = new Date(), soNgay = 7): T[] {
  const den = bay.getTime() + soNgay * 86_400_000;
  return ds.filter((n) => n.loai === 'su_kien' && suKienCon(n, bay) && new Date(n.bat_dau!).getTime() <= den)
    .sort((a, b) => a.bat_dau!.localeCompare(b.bat_dau!));
}

/** "Hôm nay", "Ngày mai" hoặc "Thứ Bảy 03/01" theo giờ Việt Nam. */
export function chuNgaySuKien(iso: string, bay = new Date()) {
  const d = new Date(iso);
  const n = ngayGioVN(d).ngay;
  if (n === ngayGioVN(bay).ngay) return 'Hôm nay';
  if (n === ngayGioVN(new Date(bay.getTime() + 86_400_000)).ngay) return 'Ngày mai';
  return `${TEN_THU.vi[thuVN(d)]} ${n.slice(8, 10)}/${n.slice(5, 7)}`;
}
/** Giờ diễn ra: "19:00" hoặc "19:00–21:00"; sự kiện nhiều ngày ghi thêm ngày kết thúc. */
export function chuGioSuKien(n: CoGio) {
  if (!n.bat_dau) return '';
  const a = new Date(n.bat_dau);
  if (!n.ket_thuc) return gioVN(a);
  const b = new Date(n.ket_thuc);
  const cungNgay = ngayGioVN(a).ngay === ngayGioVN(b).ngay;
  return `${gioVN(a)}–${gioVN(b)}${cungNgay ? '' : ` ${ngayVN(n.ket_thuc).slice(0, 5)}`}`;
}
/** Đang diễn ra lúc này. */
export const suKienDangDien = (n: CoGio, bay = new Date()) => !!n.bat_dau && new Date(n.bat_dau) <= bay && suKienCon(n, bay);
