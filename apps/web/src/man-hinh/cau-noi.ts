/**
 * Cầu nối với ứng dụng Android chạy màn hình tại ấp (xem apps/kiosk-android).
 * Ứng dụng gắn đối tượng window.ApvhsAndroid (JavascriptInterface) và báo sự kiện cảm biến bằng
 * window.dispatchEvent(new CustomEvent('apvhs:cam-bien', { detail: { co_nguoi, khoang_cach_m } })).
 * Mở trên trình duyệt thường (không có ứng dụng) thì mọi hàm có phương án thay thế: chỉ nhận biết bằng chạm.
 */
export interface CauNoiAndroid {
  thongTinMay(): string;                 // JSON {model, android, phien_ban_ung_dung, ma_may}
  datManHinh(bat: boolean): void;        // tắt/bật đèn nền màn hình
  khoiDongLai(): void;                   // khởi động lại ứng dụng
  capNhatUngDung(): string;              // tải và cài bản mới (Device Owner); trả "dang_cap_nhat" | "khong_co_ban_moi" | lỗi
  datCamBien(cauHinhJson: string): void; // nguồn, khoảng cách, độ nhạy, thời gian giữ
  trangThaiCamBien(): string;            // JSON {nguon, ket_noi, loi, mo_ta}
  dungLuongTrongMb(): number;
  datAmLuong(phanTram: number): void;
  luuKhoa(khoa: string): void;           // lưu khóa thiết bị vào kho mã hóa của Android
  docKhoa(): string;
}

declare global {
  interface Window { ApvhsAndroid?: Partial<CauNoiAndroid> }
}

const an = () => (typeof window !== 'undefined' ? window.ApvhsAndroid : undefined);
const thu = <T>(f: () => T, macDinh: T): T => { try { return f(); } catch { return macDinh; } };

export const cauNoi = {
  coUngDung: () => !!an(),
  thongTinMay(): Record<string, string> {
    const s = thu(() => an()?.thongTinMay?.(), undefined);
    if (s) return thu(() => JSON.parse(s) as Record<string, string>, {});
    return { model: navigator.userAgent.slice(0, 100), phien_ban_ung_dung: 'trinh-duyet' };
  },
  datManHinh: (bat: boolean) => thu(() => an()?.datManHinh?.(bat), undefined),
  khoiDongLai: () => (an()?.khoiDongLai ? thu(() => an()!.khoiDongLai!(), undefined) : window.location.reload()),
  capNhatUngDung: () => thu(() => an()?.capNhatUngDung?.() ?? 'khong_ho_tro', 'loi'),
  datCamBien: (ch: unknown) => thu(() => an()?.datCamBien?.(JSON.stringify(ch)), undefined),
  trangThaiCamBien(): { nguon?: string; ket_noi?: boolean; loi?: string; mo_ta?: string } | undefined {
    const s = thu(() => an()?.trangThaiCamBien?.(), undefined);
    return s ? thu(() => JSON.parse(s), undefined) : undefined;
  },
  dungLuongTrongMb: () => thu(() => an()?.dungLuongTrongMb?.(), undefined),
  datAmLuong: (p: number) => thu(() => an()?.datAmLuong?.(p), undefined),
  luuKhoa: (k: string) => thu(() => an()?.luuKhoa?.(k), undefined),
  docKhoa: () => thu(() => an()?.docKhoa?.() || undefined, undefined),
};

/** Lắng nghe cảm biến (radar). Trả hàm hủy. */
export function ngheCamBien(f: (coNguoi: boolean) => void) {
  const h = (e: Event) => f(!!(e as CustomEvent<{ co_nguoi?: boolean }>).detail?.co_nguoi);
  window.addEventListener('apvhs:cam-bien', h);
  return () => window.removeEventListener('apvhs:cam-bien', h);
}
