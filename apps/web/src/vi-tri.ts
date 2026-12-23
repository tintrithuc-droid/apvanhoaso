import { useSyncExternalStore } from 'react';

/**
 * Vị trí của người dùng trên điện thoại. Chỉ hỏi quyền khi người dùng bấm "Vị trí của tôi" hoặc "Chỉ đường";
 * vị trí chỉ giữ trong bộ nhớ của trang đang mở (không lưu vào máy, không gửi kèm thống kê).
 */
export type ViTri =
  | { loai: 'chua' } | { loai: 'dang' } | { loai: 'khong_ho_tro' } | { loai: 'tu_choi' } | { loai: 'loi' }
  | { loai: 'co'; toa_do: [number, number]; do_chinh_xac: number; luc: number };

let hien: ViTri = { loai: 'chua' };
const nghe = new Set<() => void>();
function dat(v: ViTri) { hien = v; nghe.forEach((f) => f()); }

const coHoTro = () => typeof navigator !== 'undefined' && 'geolocation' in navigator;
const tuViTri = (p: GeolocationPosition): ViTri => ({
  loai: 'co', toa_do: [p.coords.longitude, p.coords.latitude], do_chinh_xac: Math.round(p.coords.accuracy), luc: Date.now(),
});

/** Lấy vị trí một lần (hỏi quyền nếu chưa có). */
export function layViTri(): Promise<ViTri> {
  if (!coHoTro()) { dat({ loai: 'khong_ho_tro' }); return Promise.resolve(hien); }
  if (hien.loai !== 'co') dat({ loai: 'dang' });
  return new Promise((ok) => {
    navigator.geolocation.getCurrentPosition(
      (p) => { dat(tuViTri(p)); ok(hien); },
      (e) => { dat(e.code === e.PERMISSION_DENIED ? { loai: 'tu_choi' } : hien.loai === 'co' ? hien : { loai: 'loi' }); ok(hien); },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  });
}

/** Theo dõi vị trí khi đang xem đường đi (chấm xanh đi theo người dùng). Trả hàm dừng. */
export function theoDoiViTri(): () => void {
  if (!coHoTro()) return () => undefined;
  const id = navigator.geolocation.watchPosition((p) => dat(tuViTri(p)), () => undefined, { enableHighAccuracy: true, maximumAge: 10_000 });
  return () => navigator.geolocation.clearWatch(id);
}

/** Người dùng đã cho phép vị trí từ trước thì lấy luôn, không hiện hộp hỏi quyền. */
export async function layNeuDaChoPhep() {
  if (hien.loai === 'co' || !coHoTro()) return;
  try {
    const q = await navigator.permissions?.query({ name: 'geolocation' as PermissionName });
    if (q?.state === 'granted') await layViTri();
  } catch { /* trình duyệt không hỗ trợ hỏi trạng thái quyền */ }
}

export function useViTri(): ViTri {
  return useSyncExternalStore((f) => { nghe.add(f); return () => nghe.delete(f); }, () => hien, () => hien);
}
/** Chỉ dùng trong kiểm thử. */
export function datLaiViTri() { dat({ loai: 'chua' }); }
