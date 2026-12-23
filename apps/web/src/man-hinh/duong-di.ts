import { api } from '../api';
import type { KetQuaChiDuong, KieuDi } from '../kieu';
import { khoangCachM, uocTinhGiay } from '../tien-ich';
import { kho } from './kho';

/** Đường đi trên màn hình tại ấp được lưu lại trong máy bao lâu (đường sá ít đổi; dữ liệu đường đi được làm mới hằng tháng). */
export const GIU_DUONG_MS = 7 * 24 * 3600 * 1000;
interface DaLuu { luc: number; kq: KetQuaChiDuong; tu: [number, number]; den: [number, number] }

/** Đường chim bay tính ngay trên máy (khi mất mạng và chưa lưu đường đi): chỉ để biết hướng, không có các bước. */
export function duongThangMay(tu: [number, number], den: { id: number; ten: string; vi_do: number; kinh_do: number }, kieu: KieuDi): KetQuaChiDuong {
  const d = khoangCachM(tu, [den.kinh_do, den.vi_do]);
  return {
    nguon: 'duong_thang', kieu, quang_duong_m: Math.round(d), thoi_gian_giay: uocTinhGiay(d, kieu), doan_cuoi_m: 0,
    toa_do: [tu, [den.kinh_do, den.vi_do]], buoc: [], tu, den,
  };
}

/**
 * Đường đi từ nhà văn hóa (tọa độ trong hồ sơ ấp) đến một điểm, cho màn hình tại ấp.
 * Thứ tự: đường đã lưu còn hạn → hỏi máy chủ (lưu lại nếu là đường thật) → đường đã lưu dù cũ → đường chim bay.
 * Đường đã lưu chỉ dùng khi vị trí nhà văn hóa và điểm đến không đổi.
 */
export async function duongTuNhaVanHoa(
  apMa: string, tu: [number, number], den: { id: number; ten: string; vi_do: number; kinh_do: number }, kieu: KieuDi = 'xe_may', bay = Date.now(),
): Promise<KetQuaChiDuong> {
  const khoa = `duong:${apMa}:${den.id}:${kieu}`;
  const dich: [number, number] = [den.kinh_do, den.vi_do];
  const cu = await kho.doc<DaLuu>(khoa).catch(() => undefined);
  const khop = cu && cu.tu.join() === tu.join() && cu.den.join() === dich.join();
  if (khop && bay - cu.luc < GIU_DUONG_MS) return cu.kq;
  try {
    const kq = await api.chiDuong({ den_diem: den.id, kieu, tu_ap: apMa });
    if (kq.nguon === 'osrm') await kho.ghi(khoa, { luc: bay, kq, tu, den: dich } satisfies DaLuu).catch(() => undefined);
    // Máy chủ chưa có bộ tìm đường mà máy còn đường thật đã lưu thì dùng đường đã lưu.
    return kq.nguon === 'duong_thang' && khop ? cu.kq : kq;
  } catch {
    return khop ? cu.kq : duongThangMay(tu, den, kieu);
  }
}
