import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cauNoi } from './cau-noi';
import { kho } from './kho';
import {
  CAU_HINH_MAC_DINH, LoiMay, demThem, hopNhat, taoMayTram, tuongTacCua, type CauHinhMay, type DuLieuMay, type LoaiDem, type MucDem,
} from './may-tram';
import type { SuKienNhatKy } from './tuong-tac';
import { datDocMayChu, loiPhatMayChu, trangThaiGiongDoc } from '../tien-ich';

/**
 * Cấu hình cảm biến chuyển cho ứng dụng Android. Ứng dụng báo được khoảng cách liên tục (1.3.0) và bật thang 5 tầng:
 * bộ lọc trên máy dùng bán kính vùng xa và thời gian giữ sau khi rời; màn hình tự phân vùng gần, vùng xa.
 */
export function cauHinhCamBien(ch: CauHinhMay, coLuong: boolean) {
  const tt = tuongTacCua(ch);
  if (!coLuong || !tt.bat) return ch.nhan_biet;
  return { ...ch.nhan_biet, khoang_cach_m: tt.vung_xa_m, giu_giay: Math.max(5, tt.giu_sau_roi_giay), luong: true };
}

export const PHIEN_BAN_WEB = '1.0.0';
const DONG_BO_MS = 5 * 60_000;
const BAO_MS = 60_000;
const GUI_DEM_MS = 5 * 60_000;

/** Tải trước ảnh để xem được khi mất mạng (trình phục vụ ngoại tuyến giữ lại). */
async function taiTruocAnh(du: DuLieuMay) {
  const ds = new Set<string>();
  for (const x of [...du.noi_dung, ...du.diem, ...du.san_pham, ...du.ap]) if (x.anh_bia) ds.add(x.anh_bia);
  for (const t of du.trang_sach) if (t.anh) ds.add(t.anh);
  for (const u of ds) {
    try { await fetch(u, { cache: 'force-cache' }); } catch { /* lần sau thử lại */ }
  }
}

export interface TrangThaiVanHanh {
  du: DuLieuMay | undefined;
  cauHinh: CauHinhMay;
  dangDongBo: boolean;
  lanDongBo: string | null;
  loiKetNoi: string | null;
  buocTat: boolean;           // lệnh tắt màn hình từ xa đang có hiệu lực
  dem: (loai: LoaiDem, doiTuongId?: number) => void;
  dongBoNgay: () => void;
  /** Gửi nhật ký cảm biến của chế độ thử nghiệm (màn hình giả lập: báo ra trang thử). */
  guiNhatKy: (ds: SuKienNhatKy[]) => void;
}

/**
 * Vòng vận hành của màn hình: đồng bộ nội dung, báo tình trạng mỗi phút, nhận lệnh từ xa, gửi số lượt.
 * Khi máy chủ báo khóa không hợp lệ (màn hình bị vô hiệu hoặc cấp lại mã) thì gọi onMatKhoa.
 */
export function useVanHanh(khoa: string, onMatKhoa: () => void): TrangThaiVanHanh {
  const may = useRef(taoMayTram(khoa));
  // Máy không có giọng tiếng Việt thì nhờ máy chủ đọc (máy chủ chưa bật máy đọc thì nghỉ 5 phút rồi thử lại).
  useEffect(() => { datDocMayChu((t, tin) => may.current.giongDoc(t, tin)); return () => datDocMayChu(null); }, []);
  const [du, setDu] = useState<DuLieuMay>();
  const [dangDongBo, setDangDongBo] = useState(false);
  const [lanDongBo, setLanDongBo] = useState<string | null>(null);
  const [loiKetNoi, setLoiKetNoi] = useState<string | null>(null);
  const [buocTat, setBuocTat] = useState(false);
  const duRef = useRef<DuLieuMay | undefined>(undefined);
  duRef.current = du;
  const demRef = useRef<Record<string, MucDem>>({});
  const matKhoa = useRef(onMatKhoa);
  matKhoa.current = onMatKhoa;

  const xuLyLoi = useCallback((e: unknown) => {
    if (e instanceof LoiMay && e.status === 401) { matKhoa.current(); return; }
    setLoiKetNoi(navigator.onLine ? (e as Error).message : 'Mất kết nối mạng');
  }, []);

  const dongBo = useCallback(async () => {
    setDangDongBo(true);
    try {
      const goi = await may.current.dongBo(duRef.current?.moc);
      const moi = hopNhat(duRef.current, goi);
      await kho.ghi('du_lieu', moi);
      setDu(moi);
      const luc = new Date().toISOString();
      setLanDongBo(luc); await kho.ghi('lan_dong_bo', luc);
      setLoiKetNoi(null);
      void taiTruocAnh(moi);
    } catch (e) { xuLyLoi(e); } finally { setDangDongBo(false); }
  }, [xuLyLoi]);

  const guiDem = useCallback(async () => {
    const muc = Object.values(demRef.current);
    if (!muc.length) return;
    try {
      for (let i = 0; i < muc.length; i += 500) await may.current.guiThongKe(muc.slice(i, i + 500));
      demRef.current = {};
      await kho.ghi('dem', {});
    } catch (e) { xuLyLoi(e); }
  }, [xuLyLoi]);

  const thucHienLenh = useCallback(async (l: { id: number; lenh: string }) => {
    let ok = true; let ghiChu: string | undefined;
    switch (l.lenh) {
      case 'tat_man_hinh': setBuocTat(true); await kho.ghi('buoc_tat', true); cauNoi.datManHinh(false); break;
      case 'bat_man_hinh': setBuocTat(false); await kho.ghi('buoc_tat', false); cauNoi.datManHinh(true); break;
      case 'dong_bo_ngay': await dongBo(); break;
      case 'cap_nhat_ung_dung': ghiChu = cauNoi.capNhatUngDung(); ok = !/^loi|khong_ho_tro/.test(ghiChu ?? ''); break;
      case 'khoi_dong_lai': case 'tai_lai_giao_dien':
        await may.current.ketQuaLenh(l.id, true).catch(() => undefined);
        if (l.lenh === 'khoi_dong_lai') cauNoi.khoiDongLai(); else window.location.reload();
        return;
      default: ok = false; ghiChu = 'Lệnh không hỗ trợ';
    }
    await may.current.ketQuaLenh(l.id, ok, ghiChu).catch(() => undefined);
  }, [dongBo]);

  const baoTinhTrang = useCallback(async () => {
    try {
      const camBien = cauNoi.trangThaiCamBien();
      const r = await may.current.baoTinhTrang({
        phien_ban_ung_dung: (cauNoi.thongTinMay().phien_ban_ung_dung ?? `web-${PHIEN_BAN_WEB}`).slice(0, 30),
        ...(cauNoi.dungLuongTrongMb() !== undefined ? { dung_luong_trong_mb: Math.max(0, Math.floor(cauNoi.dungLuongTrongMb()!)) } : {}),
        man_hinh_bat: !document.hidden,
        ...(camBien ? { cam_bien: { nguon: camBien.nguon, ket_noi: camBien.ket_noi, ...(camBien.loi ? { loi: camBien.loi.slice(0, 200) } : {}), ...(camBien.mo_ta ? { mo_ta: camBien.mo_ta.slice(0, 120) } : {}) } } : {}),
        ...(duRef.current ? { lan_dong_bo: duRef.current.moc.slice(0, 40) } : {}),
        so_muc_ngoai_tuyen: Object.keys(demRef.current).length,
        ...(cauNoi.thongTinMay().webview ? { webview: String(cauNoi.thongTinMay().webview).slice(0, 100) } : {}),
        loi_chinh_sach: String(cauNoi.thongTinMay().loi_chinh_sach ?? '').slice(0, 300),
        ...(cauNoi.coUngDung() ? { giong_doc: (trangThaiGiongDoc() === 'may_chu' && loiPhatMayChu() ? `may_chu_loi:${loiPhatMayChu()}` : trangThaiGiongDoc()).slice(0, 40) } : {}),
      });
      setLoiKetNoi(null);
      if (duRef.current && JSON.stringify(duRef.current.cau_hinh) !== JSON.stringify(r.cau_hinh)) {
        const moi = { ...duRef.current, cau_hinh: r.cau_hinh };
        setDu(moi); await kho.ghi('du_lieu', moi);
      }
      for (const l of r.lenh) await thucHienLenh(l);
    } catch (e) { xuLyLoi(e); }
  }, [thucHienLenh, xuLyLoi]);

  // Khởi động: đọc kho trước (hiện ngay khi mất mạng), rồi đồng bộ.
  useEffect(() => {
    let huy = false;
    (async () => {
      const [cu, dem, tat, lan] = await Promise.all([kho.doc<DuLieuMay>('du_lieu'), kho.doc<Record<string, MucDem>>('dem'), kho.doc<boolean>('buoc_tat'), kho.doc<string>('lan_dong_bo')]);
      if (huy) return;
      if (cu) setDu(cu);
      demRef.current = dem ?? {};
      setBuocTat(!!tat);
      setLanDongBo(lan ?? null);
      await dongBo();
      await baoTinhTrang();
    })();
    const t1 = setInterval(() => void dongBo(), DONG_BO_MS);
    const t2 = setInterval(() => void baoTinhTrang(), BAO_MS);
    const t3 = setInterval(() => void guiDem(), GUI_DEM_MS);
    const len = () => { void dongBo(); void guiDem(); };
    window.addEventListener('online', len);
    return () => { huy = true; clearInterval(t1); clearInterval(t2); clearInterval(t3); window.removeEventListener('online', len); };
  }, [dongBo, baoTinhTrang, guiDem]);

  // Áp cấu hình cảm biến, âm lượng cho ứng dụng Android khi đổi.
  const cauHinh = du?.cau_hinh ?? CAU_HINH_MAC_DINH;
  const chCamBien = JSON.stringify(cauHinhCamBien(cauHinh, cauNoi.coLuongKhoangCach()));
  useEffect(() => { cauNoi.datCamBien(JSON.parse(chCamBien)); }, [chCamBien]);
  useEffect(() => { cauNoi.datAmLuong(cauHinh.am_luong); }, [cauHinh.am_luong]);

  const dem = useCallback((loai: LoaiDem, doiTuongId?: number) => {
    demThem(demRef.current, loai, doiTuongId);
    void kho.ghi('dem', demRef.current);
  }, []);
  // Nhật ký thử nghiệm không lưu khi mất mạng (chỉ để chỉnh độ nhạy trực tiếp), gửi theo lô.
  const guiNhatKy = useCallback((ds: SuKienNhatKy[]) => {
    for (let i = 0; i < ds.length; i += 300) void may.current.guiNhatKy(ds.slice(i, i + 300)).catch(() => undefined);
  }, []);

  return { du, cauHinh, dangDongBo, lanDongBo, loiKetNoi, buocTat, dem, dongBoNgay: () => void dongBo(), guiNhatKy };
}

// ======================= Màn hình giả lập (môi trường thử radar) =======================
/** Sự kiện màn hình giả lập báo ra trang thử (cửa sổ cha đọc qua contentWindow cùng nguồn). */
export const SU_KIEN_GIA_LAP = 'apvhs:gia-lap';
/** Trang thử gửi cấu hình ghi đè (khoảng cách, giữ, chờ, giờ bật tắt…) vào màn hình giả lập. */
export const SU_KIEN_CAU_HINH_GIA_LAP = 'apvhs:gia-lap-cau-hinh';
export type BaoGiaLap = { loai: 'dem'; dem: LoaiDem } | { loai: 'trang_thai'; che: 'cho' | 'dung' | 'tat'; chao: boolean; man: string; tang?: string; dong_nguoi?: boolean }
  | { loai: 'san_sang'; cau_hinh: CauHinhMay } | { loai: 'nhat_ky'; ds: SuKienNhatKy[] };
export const baoGiaLap = (b: BaoGiaLap) => window.dispatchEvent(new CustomEvent<BaoGiaLap>(SU_KIEN_GIA_LAP, { detail: b }));

/**
 * Vận hành của màn hình giả lập: lấy nội dung công khai của ấp một lần, không lưu gì vào máy, không gửi thống kê
 * hay tình trạng lên máy chủ (lượt đếm chỉ báo ra trang thử).
 */
export function useVanHanhGiaLap(apId: number | null): TrangThaiVanHanh {
  const [goc, setGoc] = useState<DuLieuMay>();
  const [ghiDe, setGhiDe] = useState<Partial<CauHinhMay>>({});
  const [loi, setLoi] = useState<string | null>(null);
  const tai = useCallback(async () => {
    try {
      const r = await fetch(`/api/v1/may-tram/gia-lap${apId ? `?ap_id=${apId}` : ''}`, { cache: 'no-store' });
      const j = await r.json();
      if (!r.ok) throw new Error(j.thong_bao ?? 'Không tải được nội dung');
      setGoc(hopNhat(undefined, j)); setLoi(null);
    } catch (e) { setLoi((e as Error).message); }
  }, [apId]);
  useEffect(() => { void tai(); }, [tai]);
  useEffect(() => {
    const h = (e: Event) => setGhiDe((e as CustomEvent<Partial<CauHinhMay>>).detail ?? {});
    window.addEventListener(SU_KIEN_CAU_HINH_GIA_LAP, h);
    return () => window.removeEventListener(SU_KIEN_CAU_HINH_GIA_LAP, h);
  }, []);
  const cauHinh = useMemo<CauHinhMay>(() => {
    const ch = goc?.cau_hinh ?? CAU_HINH_MAC_DINH;
    return { ...ch, ...ghiDe, nhan_biet: { ...ch.nhan_biet, ...(ghiDe.nhan_biet ?? {}) }, tuong_tac: { ...(ch.tuong_tac ?? {}), ...(ghiDe.tuong_tac ?? {}) } };
  }, [goc, ghiDe]);
  const du = useMemo(() => (goc ? { ...goc, cau_hinh: cauHinh } : undefined), [goc, cauHinh]);
  useEffect(() => { if (goc) baoGiaLap({ loai: 'san_sang', cau_hinh: goc.cau_hinh }); }, [goc]);
  useEffect(() => { cauNoi.datCamBien(cauHinhCamBien(cauHinh, cauNoi.coLuongKhoangCach())); cauNoi.datAmLuong(cauHinh.am_luong); }, [cauHinh]);
  const dem = useCallback((loai: LoaiDem) => baoGiaLap({ loai: 'dem', dem: loai }), []);
  const guiNhatKy = useCallback((ds: SuKienNhatKy[]) => baoGiaLap({ loai: 'nhat_ky', ds }), []);
  return { du, cauHinh, dangDongBo: false, lanDongBo: null, loiKetNoi: loi, buocTat: false, dem, dongBoNgay: () => void tai(), guiNhatKy };
}

