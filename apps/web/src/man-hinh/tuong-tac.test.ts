import { describe, expect, it } from 'vitest';
import { BoTuongTac, kieuChoTheoNgay, TUONG_TAC_MAC_DINH, type ViecTuongTac } from './tuong-tac';

/** Chạy bộ máy theo dòng thời gian giả: mỗi bước 500 ms, radar báo khoảng cách [kc] (null = không có ai). */
function chay(bo: BoTuongTac, tu: number, den: number, kc: number | null, viec: ViecTuongTac[] = []) {
  for (let t = tu; t < den; t += 500) viec.push(...bo.nhan({ coNguoi: kc !== null, khoangCachM: kc }, t, true));
  return viec;
}
const chao = (v: ViecTuongTac[]) => v.filter((x) => x.loai === 'chao').length;
const dem = (v: ViecTuongTac[], d: string) => v.filter((x) => x.loai === 'dem' && x.dem === d).length;

describe('Thang tương tác 5 tầng', () => {
  it('người đi ngang ở 2–3 m: chỉ thu hút, không chào, đếm 1 người đi qua (tình huống 1)', () => {
    const bo = new BoTuongTac();
    const v = chay(bo, 0, 6000, 2.5);
    expect(bo.tang).toBe('thu_hut');
    expect(chao(v)).toBe(0);
    expect(dem(v, 'co_nguoi_den')).toBe(1);
    expect(dem(v, 'dung_lai')).toBe(0);
  });

  it('đi ngang sát màn hình dưới 2 giây: không chào (tình huống 2)', () => {
    const bo = new BoTuongTac();
    const v = chay(bo, 0, 1500, 0.8);
    chay(bo, 1500, 4000, null, v);
    expect(chao(v)).toBe(0);
    expect(dem(v, 'dung_lai')).toBe(0);
  });

  it('dừng lại xem 1 m: sau 2 giây thì mời và chào đúng một lần (tình huống 3)', () => {
    const bo = new BoTuongTac();
    const v = chay(bo, 0, 1500, 1);
    expect(bo.tang).toBe('thu_hut');
    chay(bo, 1500, 10_000, 1, v);
    expect(bo.tang).toBe('moi');
    expect(chao(v)).toBe(1);
    expect(dem(v, 'dung_lai')).toBe(1);
  });

  it('chạm, xem xong bỏ đi: tạm biệt rồi về thu hút hoặc nghỉ (tình huống 4, 5)', () => {
    const bo = new BoTuongTac();
    chay(bo, 0, 3000, 1);
    bo.cham(3000);
    expect(bo.tang).toBe('dung');
    chay(bo, 3000, 20_000, 1);
    expect(bo.tang).toBe('dung');
    chay(bo, 20_000, 35_000, null);
    // Không chạm 30 giây (tính từ 3 giây) và vùng gần vắng 10 giây → tạm biệt lúc khoảng 33 giây, hiện 5 giây.
    expect(bo.tang).toBe('tam_biet');
    chay(bo, 35_000, 40_000, null);
    expect(bo.tang).toBe('nghi');
  });

  it('nhóm người đổi chỗ: không chào lặp trong 3 phút (tình huống 7)', () => {
    const bo = new BoTuongTac();
    const v = chay(bo, 0, 5000, 1);
    for (let k = 0; k < 6; k++) { chay(bo, 5000 + k * 25_000, 17_000 + k * 25_000, 2.5, v); chay(bo, 17_000 + k * 25_000, 30_000 + k * 25_000, 1, v); }
    expect(chao(v)).toBe(1);
  });

  it('có người liên tục quá 5 phút: chế độ đông người, không chào (tình huống 9)', () => {
    const bo = new BoTuongTac();
    const v = chay(bo, 0, 5 * 60_000 + 1000, 3);
    expect(bo.dongNguoi).toBe(true);
    expect(v.some((x) => x.loai === 'dong_nguoi' && x.bat)).toBe(true);
    const sau = chay(bo, 5 * 60_000 + 1000, 5 * 60_000 + 20_000, 1);
    expect(bo.tang).toBe('moi');
    expect(chao(sau)).toBe(0);
    // Phòng vắng 10 phút thì hết chế độ đông người.
    chay(bo, 5 * 60_000 + 20_000, 16 * 60_000, null);
    expect(bo.dongNguoi).toBe(false);
  });

  it('cán bộ bật, tắt chế độ đông người bằng tay; khung giờ họp', () => {
    const bo = new BoTuongTac();
    bo.datDongNguoiTay(true, 0);
    expect(bo.dongNguoi).toBe(true);
    bo.datDongNguoiTay(false, 1000);
    expect(bo.dongNguoi).toBe(false);
    bo.datLichHop(true); bo.nhip(2000);
    expect(bo.dongNguoi).toBe(true);
    bo.datLichHop(false); bo.nhip(3000);
    expect(bo.dongNguoi).toBe(false);
  });

  it('ứng dụng cũ chưa báo khoảng cách liên tục: có người là đứng gần (như bản trước)', () => {
    const bo = new BoTuongTac();
    const v: ViecTuongTac[] = [];
    for (let t = 0; t < 4000; t += 500) v.push(...bo.nhan({ coNguoi: true, khoangCachM: 3 }, t));
    expect(bo.tang).toBe('moi');
    expect(chao(v)).toBe(1);
  });

  it('không có radar: chạm thì dùng, không chạm đủ lâu thì tạm biệt', () => {
    const bo = new BoTuongTac({ ...TUONG_TAC_MAC_DINH, tam_biet_giay: 90 });
    bo.cham(0);
    for (let t = 0; t < 89_000; t += 1000) bo.nhip(t);
    expect(bo.tang).toBe('dung');
    for (let t = 89_000; t < 92_000; t += 1000) bo.nhip(t);
    expect(bo.tang).toBe('tam_biet');
  });
});

describe('Luân phiên kiểu nội dung chờ', () => {
  it('ba ngày liên tiếp là ba kiểu khác nhau, lặp lại sau 3 ngày', () => {
    const k = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'].map(kieuChoTheoNgay);
    expect(new Set(k.slice(0, 3)).size).toBe(3);
    expect(k[3]).toBe(k[0]);
  });
});
