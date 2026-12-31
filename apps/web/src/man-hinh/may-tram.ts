import type { Ap, Diem, DonVi, HoSoAp, KeSach, MaGiaoDien, NoiDung, SanPham, TrangSach } from '../kieu';
import { dsSuKienSapToi, ngayGioVN, suKienCon, thuVN } from '../tien-ich';
import { TUONG_TAC_MAC_DINH, type CauHinhTuongTac } from './tuong-tac';

// ======================= Kiểu dữ liệu đồng bộ =======================
export interface CauHinhMay {
  nhan_biet: {
    nguon: 'radar' | 'camera' | 'tat'; khoang_cach_m: number; giu_giay: number; do_nhay: number;
    // Kết nối radar, chuyển nguyên cho ứng dụng Android (rỗng/0 = tự dò).
    cong?: string; baud?: number; giao_thuc?: string; lenh_hoi_hex?: string; chu_ky_hoi_ms?: number; mau_co_hex?: string; mau_khong_hex?: string;
  };
  cho_sau_giay: number; gio_bat: string; gio_tat: string; am_luong: number; doc_tu_dong: boolean; giao_dien: MaGiaoDien | null;
  /** Thang tương tác 5 tầng (máy chủ cũ chưa gửi thì dùng mặc định). */
  tuong_tac?: Partial<CauHinhTuongTac>;
}
export const CAU_HINH_MAC_DINH: CauHinhMay = {
  nhan_biet: { nguon: 'radar', khoang_cach_m: 1.5, giu_giay: 45, do_nhay: 5 },
  cho_sau_giay: 90, gio_bat: '06:00', gio_tat: '21:30', am_luong: 60, doc_tu_dong: false, giao_dien: null, tuong_tac: TUONG_TAC_MAC_DINH,
};
/** Cấu hình tương tác dùng thật: tắt thang 5 tầng thì quay về cách cũ (có người là chào, về chờ sau thời gian chờ). */
export function tuongTacCua(ch: CauHinhMay): CauHinhTuongTac {
  const t = { ...TUONG_TAC_MAC_DINH, ...(ch.tuong_tac ?? {}) };
  if (t.bat) return t;
  return { ...t, o_yen_giay: 0, giu_sau_roi_giay: Math.min(120, ch.nhan_biet.giu_giay), tam_biet_giay: ch.cho_sau_giay, hien_tam_biet_giay: 0,
    nghi_sau_giay: ch.cho_sau_giay, giam_sang: false, chao_cach_phut: 0, dong_nguoi_phut: 0 };
}
export interface LichPhat {
  id: number; ten: string; tu_ngay: string | null; den_ngay: string | null; gio_bat_dau: string; gio_ket_thuc: string;
  ngay_trong_tuan: number[]; noi_dung_ids: number[]; che_do: 'xen_ke' | 'chi_phat'; uu_tien: number;
  /** Khung giờ họp: màn hình chuyển chế độ đông người. */
  khung_hop?: boolean;
}
export interface TuyenMay { id: number; ten: string; mo_ta: string; ap_id: number | null; ds_diem: number[]; thoi_luong: string | null; thu_tu: number }
export interface TrangSachMay extends TrangSach { noi_dung_id: number }
type CoNgaySua = { ngay_sua?: string };

export interface DuLieuMay {
  moc: string;
  don_vi: Pick<DonVi, 'ma' | 'ten' | 'loai' | 'ten_goi_co_so' | 'logo'>;
  man_hinh: { id: number; ten: string; ap_id: number | null };
  cau_hinh: CauHinhMay;
  giao_dien: MaGiaoDien | null;
  ap: (HoSoAp & { giao_dien: MaGiaoDien | null })[];
  noi_dung: (NoiDung & CoNgaySua)[];
  trang_sach: TrangSachMay[];
  /** Kệ sách của xã (máy chủ cũ chưa có thì rỗng: mọi sách vào một kệ). */
  ke_sach?: KeSach[];
  diem: (Diem & CoNgaySua)[];
  san_pham: (SanPham & CoNgaySua)[];
  tuyen: (TuyenMay & CoNgaySua)[];
  lich_phat: LichPhat[];
}
export interface GoiDongBo extends DuLieuMay {
  con_lai: { noi_dung: number[]; diem: number[]; san_pham: number[]; tuyen: number[] };
}

/** Gộp gói đồng bộ (chỉ phần thay đổi từ mốc trước) vào dữ liệu đã lưu. */
export function hopNhat(cu: DuLieuMay | undefined, moi: GoiDongBo): DuLieuMay {
  const gop = <T extends { id: number }>(a: T[] = [], b: T[], conLai: number[]) => {
    const theoId = new Map(a.map((x) => [x.id, x]));
    for (const x of b) theoId.set(x.id, x);
    const giu = new Set(conLai);
    return [...theoId.values()].filter((x) => giu.has(x.id));
  };
  const noiDung = gop(cu?.noi_dung, moi.noi_dung, moi.con_lai.noi_dung);
  // Trang sách: sách nào có trong gói mới thì thay toàn bộ trang; bỏ trang của sách đã gỡ.
  const sachMoi = new Set(moi.noi_dung.filter((n) => n.loai === 'sach').map((n) => n.id));
  const sachCon = new Set(noiDung.filter((n) => n.loai === 'sach').map((n) => n.id));
  const trangSach = [...(cu?.trang_sach ?? []).filter((t) => !sachMoi.has(t.noi_dung_id) && sachCon.has(t.noi_dung_id)), ...moi.trang_sach];
  return {
    moc: moi.moc, don_vi: moi.don_vi, man_hinh: moi.man_hinh, cau_hinh: moi.cau_hinh, giao_dien: moi.giao_dien,
    ap: moi.ap, lich_phat: moi.lich_phat,
    noi_dung: noiDung, trang_sach: trangSach, ke_sach: moi.ke_sach ?? cu?.ke_sach ?? [],
    diem: gop(cu?.diem, moi.diem, moi.con_lai.diem),
    san_pham: gop(cu?.san_pham, moi.san_pham, moi.con_lai.san_pham),
    tuyen: gop(cu?.tuyen, moi.tuyen, moi.con_lai.tuyen),
  };
}

/** Nội dung đang trong thời gian đăng (lịch đăng, lịch gỡ do cán bộ đặt). */
export function dangHien(n: Pick<NoiDung, 'lich_dang' | 'lich_go'>, bay = new Date()) {
  return (!n.lich_dang || new Date(n.lich_dang) <= bay) && (!n.lich_go || new Date(n.lich_go) > bay);
}

/** Lịch phát đang hiệu lực lúc này (ưu tiên cao nhất); null nếu không có lịch nào. */
export function lichDangPhat(ds: LichPhat[], bay = new Date()): LichPhat | null {
  const hop = lichHieuLuc(ds, bay);
  hop.sort((a, b) => b.uu_tien - a.uu_tien || a.id - b.id);
  return hop[0] ?? null;
}

function lichHieuLuc(ds: LichPhat[], bay: Date) {
  const { ngay, gio } = ngayGioVN(bay);
  const thu = thuVN(bay);
  return ds.filter((l) => (!l.tu_ngay || l.tu_ngay <= ngay) && (!l.den_ngay || l.den_ngay >= ngay)
    && l.ngay_trong_tuan.includes(thu) && l.gio_bat_dau <= gio && gio < l.gio_ket_thuc);
}
/** Đang trong một khung giờ họp đã đặt ở lịch phát. */
export const dangKhungHop = (ds: LichPhat[], bay = new Date()) => lichHieuLuc(ds, bay).some((l) => l.khung_hop);

/** Màn hình có trong giờ hoạt động không (giờ bật, giờ tắt theo cấu hình; hỗ trợ khung qua nửa đêm). */
export function trongGioBat(ch: Pick<CauHinhMay, 'gio_bat' | 'gio_tat'>, bay = new Date()) {
  const { gio } = ngayGioVN(bay);
  if (ch.gio_bat === ch.gio_tat) return true;
  return ch.gio_bat < ch.gio_tat ? gio >= ch.gio_bat && gio < ch.gio_tat : gio >= ch.gio_bat || gio < ch.gio_tat;
}

/** Danh sách nội dung phát ở chế độ chờ. Có lịch thì theo lịch (chỉ phát hoặc xen kẽ), không thì tin mới có ảnh. */
export function dsPhatCho(du: DuLieuMay, bay = new Date()): NoiDung[] {
  // Sự kiện đã qua không chiếu nữa; sự kiện trong 7 ngày tới chiếu trước (tối đa 3) để bà con biết "tuần này ở ấp".
  const hien = du.noi_dung.filter((n) => dangHien(n, bay) && (n.loai !== 'su_kien' || suKienCon(n, bay)));
  const sapToi = dsSuKienSapToi(hien, bay).slice(0, 3);
  const moiNhat = [...sapToi, ...[...hien].sort((a, b) => (b.ngay_duyet ?? '').localeCompare(a.ngay_duyet ?? ''))
    .filter((n) => n.loai !== 'sach' && !sapToi.includes(n))].slice(0, 8);
  const lich = lichDangPhat(du.lich_phat, bay);
  if (!lich) return moiNhat;
  const theoLich = lich.noi_dung_ids.map((id) => hien.find((n) => n.id === id)).filter((n): n is NoiDung => !!n);
  if (lich.che_do === 'chi_phat' || theoLich.length === 0) return theoLich.length ? theoLich : moiNhat;
  const kq: NoiDung[] = [];
  const them = moiNhat.filter((n) => !theoLich.some((x) => x.id === n.id));
  for (let i = 0; i < Math.max(theoLich.length, them.length); i++) {
    if (theoLich[i]) kq.push(theoLich[i]!);
    if (them[i]) kq.push(them[i]!);
  }
  return kq;
}

// ======================= Gọi máy chủ bằng khóa thiết bị =======================
export class LoiMay extends Error { constructor(public status: number, m: string) { super(m); } }
const GOC = '/api/v1/may-tram';

export async function kichHoat(ma: string, thietBi: Record<string, string>) {
  const r = await fetch(`${GOC}/kich-hoat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ma_kich_hoat: ma, thiet_bi: thietBi }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new LoiMay(r.status, j.thong_bao ?? 'Không kích hoạt được');
  return j as { khoa: string; man_hinh: { id: number; ten: string; ap_id: number | null }; don_vi: { ma: string; ten: string }; cau_hinh: CauHinhMay };
}

export function taoMayTram(khoa: string) {
  async function goi<T>(method: string, duong: string, body?: unknown): Promise<T> {
    const r = await fetch(GOC + duong, {
      method, cache: 'no-store',
      headers: { Authorization: `May-Tram ${khoa}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new LoiMay(r.status, j.thong_bao ?? 'Lỗi kết nối máy chủ');
    return j as T;
  }
  return {
    dongBo: (tu?: string) => goi<GoiDongBo>('GET', `/dong-bo${tu ? `?tu=${encodeURIComponent(tu)}` : ''}`),
    baoTinhTrang: (b: Record<string, unknown>) => goi<{ lenh: { id: number; lenh: string; tham_so: unknown }[]; cau_hinh: CauHinhMay }>('POST', '/bao-tinh-trang', b),
    ketQuaLenh: (id: number, thanhCong: boolean, ghiChu?: string) => goi('POST', `/lenh/${id}/ket-qua`, { thanh_cong: thanhCong, ...(ghiChu ? { ghi_chu: ghiChu } : {}) }),
    guiThongKe: (muc: MucDem[]) => goi<{ ok: boolean }>('POST', '/thong-ke', { muc }),
    /** Máy chủ đọc một đoạn chữ thành tiếng (WAV), cho màn hình không có giọng tiếng Việt. */
    giongDoc: async (vanBan: string, tin?: AbortSignal) => {
      const r = await fetch(`${GOC}/giong-doc`, {
        method: 'POST', signal: tin,
        headers: { Authorization: `May-Tram ${khoa}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ van_ban: vanBan.slice(0, 1500) }),
      });
      if (!r.ok) throw new LoiMay(r.status, 'Máy chủ chưa đọc được');
      return r.blob();
    },
    guiNhatKy: (suKien: { luc: string; su_kien: string; tang: number; khoang_cach_m: number | null }[]) => goi<{ ok: boolean }>('POST', '/nhat-ky-cam-bien', { su_kien: suKien }),
  };
}
export type MayTram = ReturnType<typeof taoMayTram>;

// ======================= Đếm lượt trên máy, gửi theo lô =======================
export type LoaiDem = 'co_nguoi_den' | 'dung_lai' | 'luot_cham' | 'xem_noi_dung' | 'xem_diem' | 'xem_san_pham' | 'nghe_doc' | 'luu_mang_ve' | 'lat_trang';
export interface MucDem { ngay: string; loai: LoaiDem; doi_tuong_id?: number; so_luong: number }
/** Cộng một lượt vào bảng đếm theo ngày (khóa: ngày + loại + đối tượng). */
export function demThem(bang: Record<string, MucDem>, loai: LoaiDem, doiTuongId = 0, bay = new Date()) {
  const ngay = ngayGioVN(bay).ngay;
  const k = `${ngay}|${loai}|${doiTuongId}`;
  const m = bang[k] ?? { ngay, loai, ...(doiTuongId ? { doi_tuong_id: doiTuongId } : {}), so_luong: 0 };
  m.so_luong += 1;
  bang[k] = m;
  return bang;
}

export type { Ap };
