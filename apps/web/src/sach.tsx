import type { GiongDoc } from '@apvhs/sach';
import { coTheDoc, docTo, dungDoc, giuKhoaDoc } from './tien-ich';

/**
 * Giọng đọc cho sách lật trang: dùng chung bộ đọc với "Đọc tin thành tiếng" (giọng Android ở màn hình tại ấp, giọng trình
 * duyệt ở điện thoại). Giữ khóa đọc giữa hai trang để màn hình tại ấp hiểu bà con vẫn đang nghe, không kết thúc lượt.
 */
export function giongSach(amLuong: () => number, khoa = 'sach'): GiongDoc {
  return {
    coThe: coTheDoc,
    doc: (vanBan, xong) => docTo(vanBan, amLuong(), () => { giuKhoaDoc(khoa); xong(); }, khoa),
    dung: dungDoc,
  };
}

/** Vị trí bìa vừa chạm trên kệ: trang đọc sách dùng để bìa bay ra (chỉ dùng một lần, trong vài giây). */
let bia: { id: number; r: DOMRect; luc: number } | null = null;
export function ghiBiaVuaChon(id: number, r: DOMRect | null) { bia = r ? { id, r, luc: Date.now() } : null; }
export function layBiaVuaChon(id: number): DOMRect | null {
  const b = bia;
  bia = null;
  return b && b.id === id && Date.now() - b.luc < 3000 ? b.r : null;
}
