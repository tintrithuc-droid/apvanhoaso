import { DocSach } from '@apvhs/sach';
import type { NoiDung, TrangSach } from './kieu';

/** Xem thử sách đúng như bà con thấy: lật trang thật, mở đôi trên màn hình rộng, tự chia trang dài. */
export function XemSach({ sach, trang, onDong, nhanDong = 'Về soạn trang' }: { sach: NoiDung; trang: TrangSach[]; onDong: () => void; nhanDong?: string }) {
  const rong = typeof window !== 'undefined' && window.innerWidth >= 900;
  return (
    <div className="xem-sach">
      <DocSach sach={{ ...sach, trang: trang.map((t, i) => ({ ...t, so_trang: i + 1 })) }} haiTrang={rong} choDoiKieu
        nhanDong={nhanDong} onDong={onDong} escDong={false} chanBiaSau="Tủ sách số · Ấp văn hóa số" />
    </div>
  );
}
