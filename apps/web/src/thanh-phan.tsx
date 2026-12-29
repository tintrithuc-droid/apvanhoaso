import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { LoaiBuoc } from './kieu';
import { useNgonNgu } from './ngon-ngu';
import { khoaDangDoc, theoDoiDoc } from './tien-ich';

/** Khóa của lượt đang đọc thành tiếng (null nếu không đọc). */
export const useDangDoc = () => useSyncExternalStore(theoDoiDoc, khoaDangDoc, () => null);

/** Biểu tượng nét (theo bản mẫu giao diện). Luôn đi kèm chữ, nên ẩn với trình đọc màn hình. */
const DUONG: Record<string, string> = {
  tin: 'M4 5h16v14H4zM8 9h8M8 13h8M8 17h5',
  lichSu: 'M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6',
  sach: 'M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2zM4 21V5',
  video: 'M3 6h18v12H3zM10 9l5 3-5 3z',
  banDo: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
  sao: 'M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z',
  nha: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  tim: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5',
  trai: 'M15 5l-7 7 7 7',
  phai: 'M9 5l7 7-7 7',
  chiaSe: 'M4 12v7h16v-7M12 3v12M7 8l5-5 5 5',
  loa: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  dung: 'M6 6h12v12H6z',
  dinhVi: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  dongHo: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  dienThoai: 'M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z',
  danhSach: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  la: 'M5 21c0-9 5-15 15-16-1 10-7 15-16 15M5 21l7-7',
  dong: 'M6 6l12 12M18 6 6 18',
  anh: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 8.5a1.5 1.5 0 1 0 0 .01',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z',
  nguoi: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  viTri: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z',
  dieuHuong: 'M3 11 21 3l-8 18-2-8z',
  xeMay: 'M5 18a3 3 0 1 0 0-.01M19 18a3 3 0 1 0 0-.01M5 18l4-7h5l3 7M9 11 8 7H5M14 11l2-4h3',
  diBo: 'M13 4a1.5 1.5 0 1 0 0 .01M10 21l2-6 3 3v3M8 12l2-4 4 1 2 3M12 15l-1-5',
  reTrai: 'M9 14 4 9l5-5M4 9h9a5 5 0 0 1 5 5v6',
  rePhai: 'M15 14l5-5-5-5M20 9h-9a5 5 0 0 0-5 5v6',
  diThang: 'M12 20V4M6 10l6-6 6 6',
  quayDau: 'M8 20V9a4 4 0 0 1 8 0v4M12 9l4 4 4-4',
  vongXuyen: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 2v5M12 17v5',
  co: 'M5 21V4M5 4h11l-2 4 2 4H5',
  xeLan: 'M10 4a1.5 1.5 0 1 0 0 .01M10 8v6h6l2 5M14 11h-4M8 11a6 6 0 1 0 7 7',
  tien: 'M12 3v18M16 7H10a3 3 0 0 0 0 6h4a3 3 0 0 1 0 6H7',
  xe: 'M3 13l2-6h14l2 6v5H3zM3 13h18M7 18v2M17 18v2M7 15.5h.01M17 15.5h.01',
  hoiDap: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
  lich: 'M4 6h16v15H4zM4 10h16M8 3v5M16 3v5M8 14h2M14 14h2M8 17h2',
  luu: 'M6 3h12v18l-6-4-6 4z',
  daLuu: 'M6 3h12v18l-6-4-6 4zM9 9l2 2 4-4',
  micro: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3M8 21h8',
  chuTo: 'M3 19 8 5l5 14M4.8 14h6.4M14 19l3.5-9 3.5 9M15 16h5',
};
export type TenBieuTuong = keyof typeof DUONG;
/** Biểu tượng cho từng loại bước đi (chỉ đường). */
export const BT_BUOC: Record<LoaiBuoc, TenBieuTuong> = {
  xuat_phat: 'dinhVi', di_thang: 'diThang', re_trai: 'reTrai', re_phai: 'rePhai', cheo_trai: 'reTrai', cheo_phai: 'rePhai',
  quay_dau: 'quayDau', vong_xuyen: 'vongXuyen', qua_pha: 'la', den_noi: 'co',
};
export function BieuTuong({ ten, co = 24, mau = 'currentColor', net = 2 }: { ten: TenBieuTuong; co?: number; mau?: string; net?: number }) {
  return (
    <svg width={co} height={co} viewBox="0 0 24 24" fill="none" stroke={mau} strokeWidth={net} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={DUONG[ten]} />
    </svg>
  );
}

/** Ảnh có nền chờ; ảnh lỗi thì hiện ô màu, không vỡ bố cục. */
export function Anh({ src, alt, className, nenChu, thay }: { src: string | null | undefined; alt: string; className?: string; nenChu?: string; thay?: TenBieuTuong }) {
  const [loi, setLoi] = useState(false);
  if (!src || loi) return (
    <div className={`anh-trong ${className ?? ''}`} role={alt ? 'img' : undefined} aria-label={alt || undefined}>
      {thay ? <BieuTuong ten={thay} co={48} net={1.6} /> : nenChu}
    </div>
  );
  return <img src={src} alt={alt} className={className} loading="lazy" decoding="async" onError={() => setLoi(true)} />;
}

export function NhanSao({ n }: { n: number | null }) {
  const { t } = useNgonNgu();
  if (!n) return <span className="nhan nhan-dac-trung">{t('sanPhamDacTrung')}</span>;
  return <span className="nhan nhan-sao"><span aria-hidden="true">{'★'.repeat(n)} </span>OCOP {n} {t('sao')}</span>;
}

/** Tải dữ liệu bất đồng bộ với trạng thái đang tải / lỗi / thử lại. */
export function useTai<T>(ham: () => Promise<T>, phuThuoc: unknown[]) {
  const [kq, setKq] = useState<{ du?: T; loi?: Error; dang: boolean }>({ dang: true });
  const [lan, setLan] = useState(0);
  useEffect(() => {
    let huy = false;
    setKq((c) => ({ ...c, dang: true, loi: undefined }));
    ham().then((du) => { if (!huy) setKq({ du, dang: false }); }, (loi: Error) => { if (!huy) setKq({ loi, dang: false }); });
    return () => { huy = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...phuThuoc, lan]);
  const thuLai = useCallback(() => setLan((x) => x + 1), []);
  return { ...kq, thuLai };
}

/** giuCho: chiều cao (px) giữ sẵn khi đang tải, bằng chiều cao nội dung thường gặp, để trang không dịch bố cục khi dữ liệu về. */
export function KhungTai<T>({ tai, children, giuCho }: { tai: { du?: T; loi?: Error; dang: boolean; thuLai: () => void }; children: (du: T) => ReactNode; giuCho?: number }) {
  const { t } = useNgonNgu();
  if (tai.loi) {
    return (
      <div className="khung-loi" role="alert">
        <p>{tai.loi.message || t('loiTai')}</p>
        <button type="button" className="nut nut-phu" onClick={tai.thuLai}>{t('thuLai')}</button>
      </div>
    );
  }
  if (tai.du === undefined) return <div className="dang-tai" role="status" aria-live="polite" style={giuCho ? { minHeight: giuCho } : undefined}><span className="vong" aria-hidden="true" />{t('dangTai')}</div>;
  return <>{children(tai.du)}</>;
}
