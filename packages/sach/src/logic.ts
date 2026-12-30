/** Tủ sách: tìm không dấu, chia kệ, nhãn số trang. Không phụ thuộc giao diện để dùng chung điện thoại, màn hình tại ấp, quản trị. */

export interface KeSach { id: number; ten: string; thu_tu: number }
export interface SachTrenKe {
  id: number; tieu_de: string; tac_gia?: string; ke_id?: number | null; anh_bia: string | null;
  ngay_duyet: string | null; so_trang?: number; kieu_sach?: 'soan' | 'anh'; tom_tat?: string;
}
export interface NhomKe { ma: string; ten: string; phu?: string; sach: SachTrenKe[] }

/** Bỏ dấu tiếng Việt, chữ thường. Giữ nguyên số ký tự so với chuỗi đã chuẩn hóa NFC (để tô đậm đúng chỗ khớp). */
export function boDau(s: string): string {
  let kq = '';
  for (const c of s.normalize('NFC')) {
    const b = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    kq += (b === 'đ' || b === 'Đ' ? 'd' : b.length === 1 ? b : c).toLowerCase();
  }
  return kq;
}

/** Từ khóa tìm: bỏ dấu, gộp khoảng trắng, tách từ. */
export function tachTu(tu: string): string[] {
  return boDau(tu).split(/\s+/).map((x) => x.trim()).filter(Boolean);
}

/** Vị trí các chỗ `t` đứng ở đầu một từ trong `bd` (chuỗi đã bỏ dấu). Gõ "an" không khớp chữ "năng". */
function dauTu(bd: string, t: string): number[] {
  const kq: number[] = [];
  let k = bd.indexOf(t);
  while (k >= 0) {
    if (k === 0 || !/[\p{L}\p{N}]/u.test(bd[k - 1]!)) kq.push(k);
    k = bd.indexOf(t, k + 1);
  }
  return kq;
}
const coTu = (bd: string, t: string) => dauTu(bd, t).length > 0;

/** Sách khớp khi mọi từ gõ vào đều là đầu một từ trong tựa, tác giả, tên kệ hoặc tóm tắt (không phân biệt dấu, thứ tự). Tựa khớp xếp trước. */
export function timSach<T extends SachTrenKe>(ds: T[], tu: string, ke: KeSach[] = []): T[] {
  const cacTu = tachTu(tu);
  if (!cacTu.length) return ds;
  const tenKe = new Map(ke.map((k) => [k.id, k.ten]));
  const diem = (s: T) => {
    const tua = boDau(s.tieu_de);
    const khac = boDau(`${s.tac_gia ?? ''} ${s.ke_id ? tenKe.get(s.ke_id) ?? '' : ''} ${s.tom_tat ?? ''}`);
    if (!cacTu.every((t) => coTu(tua, t) || coTu(khac, t))) return -1;
    return cacTu.filter((t) => coTu(tua, t)).length * 10 + (tua.startsWith(cacTu[0]!) ? 5 : 0);
  };
  return ds.map((s) => ({ s, d: diem(s) })).filter((x) => x.d >= 0)
    .sort((a, b) => b.d - a.d || a.s.tieu_de.localeCompare(b.s.tieu_de, 'vi')).map((x) => x.s);
}

/** Cắt chuỗi thành đoạn thường / đoạn khớp để tô đậm (khớp không dấu). */
export function toDam(chu: string, tu: string): { chu: string; khop: boolean }[] {
  const goc = chu.normalize('NFC');
  const cacTu = tachTu(tu);
  if (!cacTu.length) return [{ chu: goc, khop: false }];
  const bd = boDau(goc);
  const khop = new Array<boolean>(goc.length).fill(false);
  for (const t of cacTu) {
    for (const k of dauTu(bd, t)) for (let i = k; i < k + t.length; i++) khop[i] = true;
  }
  const kq: { chu: string; khop: boolean }[] = [];
  for (let i = 0; i < goc.length; i++) {
    const cuoi = kq[kq.length - 1];
    if (cuoi && cuoi.khop === khop[i]) cuoi.chu += goc[i]; else kq.push({ chu: goc[i]!, khop: khop[i]! });
  }
  return kq;
}

export const NGAY_SACH_MOI = 30;
export const SO_SACH_MOI = 10;

/** Sách mới: duyệt trong 30 ngày gần nhất, tối đa 10 cuốn mới nhất. */
export function laSachMoi(s: Pick<SachTrenKe, 'ngay_duyet'>, bay = new Date()) {
  return !!s.ngay_duyet && bay.getTime() - new Date(s.ngay_duyet).getTime() < NGAY_SACH_MOI * 86_400_000;
}

/**
 * Chia sách theo kệ: "Sách mới" (tự động) đứng đầu, rồi các kệ theo thứ tự xã đặt, cuối cùng "Sách khác" (chưa xếp kệ
 * hoặc kệ đã xóa). Kệ không có sách thì không hiện. Trong mỗi kệ: mới duyệt trước.
 */
export function nhomTheoKe(ke: KeSach[], ds: SachTrenKe[], bay = new Date()): NhomKe[] {
  const moiTruoc = (a: SachTrenKe, b: SachTrenKe) => (b.ngay_duyet ?? '').localeCompare(a.ngay_duyet ?? '') || b.id - a.id;
  const sx = [...ds].sort(moiTruoc);
  const kq: NhomKe[] = [];
  const moi = sx.filter((s) => laSachMoi(s, bay)).slice(0, SO_SACH_MOI);
  if (moi.length) kq.push({ ma: 'moi', ten: 'Sách mới', phu: 'Vừa được xã duyệt', sach: moi });
  const coKe = new Set(ke.map((k) => k.id));
  for (const k of [...ke].sort((a, b) => a.thu_tu - b.thu_tu || a.id - b.id)) {
    const s = sx.filter((x) => x.ke_id === k.id);
    if (s.length) kq.push({ ma: `k${k.id}`, ten: k.ten, sach: s });
  }
  const khac = sx.filter((x) => !x.ke_id || !coKe.has(x.ke_id));
  if (khac.length) kq.push({ ma: 'khac', ten: ke.length ? 'Sách khác' : 'Tất cả sách', sach: khac });
  return kq;
}

/** Màu bìa cho sách chưa có ảnh bìa: cố định theo mã sách để mỗi lần mở đều cùng màu. */
const MAU_BIA = ['#0B7480', '#C93A68', '#2266C4', '#1A7F55', '#B5651D', '#6A4C93', '#0F5B45', '#A23B2A'];
export const mauBia = (id: number) => MAU_BIA[Math.abs(id) % MAU_BIA.length]!;

/** Thông tin một mặt giấy sau khi dàn trang: thuộc trang nào của sách (số trang người soạn đặt) và chữ để đọc to. */
export interface MatGiay { loai: 'bia' | 'noi' | 'trong' | 'bia_sau'; trang: number; vanBan: string }

/**
 * Nhãn vị trí đang đọc. i là chỉ số mặt giấy đang mở (như StPageFlip: chế độ 2 trang là mặt bên trái).
 * Hiện theo số trang người soạn đặt, không theo mặt giấy (một trang dài có thể dàn thành nhiều mặt).
 */
export function nhanViTri(mat: MatGiay[], i: number, haiTrang: boolean, tong: number): string {
  const m = mat[i];
  if (!m || m.loai === 'bia') return 'Bìa sách';
  if (m.loai === 'bia_sau') return 'Bìa sau';
  const ds = [m, ...(haiTrang ? [mat[i + 1]].filter((x): x is MatGiay => !!x) : [])].filter((x) => x.loai === 'noi');
  if (!ds.length) return 'Hết sách';
  const dau = ds[0]!.trang;
  const cuoi = ds[ds.length - 1]!.trang;
  return dau === cuoi ? `Trang ${dau} / ${tong}` : `Trang ${dau}–${cuoi} / ${tong}`;
}

/** Mặt giấy đầu tiên của trang n (mở từ mã QR "đọc tiếp"); không có thì về bìa. */
export function matCuaTrang(mat: MatGiay[], n: number): number {
  const i = mat.findIndex((m) => m.loai === 'noi' && m.trang >= n);
  return i < 0 ? 0 : i;
}

/** Trang (số người soạn) đang mở ở mặt i; bìa trước là 1, bìa sau là trang cuối. */
export function trangCuaMat(mat: MatGiay[], i: number): number {
  for (let k = i; k < mat.length; k++) if (mat[k]!.loai === 'noi') return mat[k]!.trang;
  for (let k = i; k >= 0; k--) if (mat[k]!.loai === 'noi') return mat[k]!.trang;
  return 1;
}

/** Cắt một đoạn văn tại ranh giới từ, phần đầu dài nhất mà vừa(phanDau) còn trả về true (tìm nhị phân). */
export function catVua(doan: string, vua: (phanDau: string) => boolean): [string, string] {
  const tu = doan.split(/(\s+)/);
  let lo = 0;
  let hi = tu.length;
  while (lo < hi) {
    const giua = Math.ceil((lo + hi) / 2);
    if (vua(tu.slice(0, giua).join('').trimEnd())) lo = giua; else hi = giua - 1;
  }
  return [tu.slice(0, lo).join('').trimEnd(), tu.slice(lo).join('').trimStart()];
}
