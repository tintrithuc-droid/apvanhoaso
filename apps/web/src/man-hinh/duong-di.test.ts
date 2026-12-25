import { beforeEach, describe, expect, it, vi } from 'vitest';
import { duongThangMay, duongTuNhaVanHoa, GIU_DUONG_MS } from './duong-di';
import { kho } from './kho';

const NVH: [number, number] = [105.85, 9.92];
const DEN = { id: 5, ten: 'Vườn trái cây', vi_do: 9.93, kinh_do: 105.86 };
const thatOsrm = (n = 1) => ({
  nguon: 'osrm', kieu: 'xe_may', quang_duong_m: 2300 * n, thoi_gian_giay: 360, doan_cuoi_m: 0, toa_do: [NVH, [105.86, 9.93]], buoc: [], tu: NVH, den: DEN,
});
let traLoi: () => Response;
const goi = vi.fn();

beforeEach(async () => {
  await kho.xoaHet();
  goi.mockReset();
  traLoi = () => new Response(JSON.stringify(thatOsrm()), { status: 200 });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => { goi(url, JSON.parse(String(init?.body))); return traLoi(); }));
});

describe('đường đi trên màn hình tại ấp', () => {
  it('hỏi máy chủ từ nhà văn hóa (không gửi tọa độ) rồi lưu lại, lần sau không hỏi lại', async () => {
    const a = await duongTuNhaVanHoa('nga-sau', NVH, DEN, 'xe_may', 1000);
    expect(a.nguon).toBe('osrm');
    expect(goi).toHaveBeenCalledWith('/api/v1/chi-duong', { den_diem: 5, kieu: 'xe_may', tu_ap: 'nga-sau' });
    const b = await duongTuNhaVanHoa('nga-sau', NVH, DEN, 'xe_may', 1000 + 3600_000);
    expect(b).toEqual(a);
    expect(goi).toHaveBeenCalledTimes(1);
  });
  it('quá hạn thì hỏi lại; mất mạng thì dùng đường đã lưu', async () => {
    await duongTuNhaVanHoa('nga-sau', NVH, DEN, 'xe_may', 1000);
    traLoi = () => { throw new TypeError('mất mạng'); };
    const c = await duongTuNhaVanHoa('nga-sau', NVH, DEN, 'xe_may', 1000 + GIU_DUONG_MS + 1);
    expect(goi).toHaveBeenCalledTimes(2);
    expect(c.nguon).toBe('osrm');
  });
  it('mất mạng và chưa lưu: đường chim bay tính trên máy', async () => {
    traLoi = () => { throw new TypeError('mất mạng'); };
    const c = await duongTuNhaVanHoa('nga-sau', NVH, DEN);
    expect(c).toEqual(duongThangMay(NVH, DEN, 'xe_may'));
    expect(c.toa_do).toEqual([NVH, [105.86, 9.93]]);
    expect(c.quang_duong_m).toBeGreaterThan(1500);
  });
  it('đổi tọa độ nhà văn hóa thì không dùng đường cũ', async () => {
    await duongTuNhaVanHoa('nga-sau', NVH, DEN, 'xe_may', 1000);
    traLoi = () => { throw new TypeError('mất mạng'); };
    const c = await duongTuNhaVanHoa('nga-sau', [105.851, 9.921], DEN, 'xe_may', 2000);
    expect(c.nguon).toBe('duong_thang');
  });
  it('máy chủ chưa có bộ tìm đường: không ghi đè đường thật đã lưu', async () => {
    await duongTuNhaVanHoa('nga-sau', NVH, DEN, 'xe_may', 1000);
    traLoi = () => new Response(JSON.stringify({ ...thatOsrm(), nguon: 'duong_thang' }), { status: 200 });
    const c = await duongTuNhaVanHoa('nga-sau', NVH, DEN, 'xe_may', 1000 + GIU_DUONG_MS + 1);
    expect(c.nguon).toBe('osrm');
  });
  it('đi bộ hỏi riêng và lưu riêng, không lẫn với đường xe máy', async () => {
    await duongTuNhaVanHoa('nga-sau', NVH, DEN, 'xe_may', 1000);
    traLoi = () => new Response(JSON.stringify({ ...thatOsrm(), kieu: 'di_bo', quang_duong_m: 1900 }), { status: 200 });
    const b = await duongTuNhaVanHoa('nga-sau', NVH, DEN, 'di_bo', 1000);
    expect(goi).toHaveBeenLastCalledWith('/api/v1/chi-duong', { den_diem: 5, kieu: 'di_bo', tu_ap: 'nga-sau' });
    expect(b.quang_duong_m).toBe(1900);
    const a = await duongTuNhaVanHoa('nga-sau', NVH, DEN, 'xe_may', 2000);
    expect(a.quang_duong_m).toBe(2300);
    expect(goi).toHaveBeenCalledTimes(2);
  });
});
