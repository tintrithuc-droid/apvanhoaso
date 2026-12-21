import { useCallback, useEffect, useRef, useState } from 'react';
import { cauNoi } from './cau-noi';
import { kho } from './kho';
import {
  CAU_HINH_MAC_DINH, LoiMay, demThem, hopNhat, taoMayTram, type CauHinhMay, type DuLieuMay, type LoaiDem, type MucDem,
} from './may-tram';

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
}

/**
 * Vòng vận hành của màn hình: đồng bộ nội dung, báo tình trạng mỗi phút, nhận lệnh từ xa, gửi số lượt.
 * Khi máy chủ báo khóa không hợp lệ (màn hình bị vô hiệu hoặc cấp lại mã) thì gọi onMatKhoa.
 */
export function useVanHanh(khoa: string, onMatKhoa: () => void): TrangThaiVanHanh {
  const may = useRef(taoMayTram(khoa));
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
  useEffect(() => { cauNoi.datCamBien(cauHinh.nhan_biet); cauNoi.datAmLuong(cauHinh.am_luong); }, [cauHinh.nhan_biet, cauHinh.am_luong]);

  const dem = useCallback((loai: LoaiDem, doiTuongId?: number) => {
    demThem(demRef.current, loai, doiTuongId);
    void kho.ghi('dem', demRef.current);
  }, []);

  return { du, cauHinh, dangDongBo, lanDongBo, loiKetNoi, buocTat, dem, dongBoNgay: () => void dongBo() };
}
