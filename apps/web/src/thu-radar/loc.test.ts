import { describe, expect, it } from 'vitest';
import { BoLocCoNguoi, KICH_BAN, viTriTheoKichBan } from './loc';

describe('bộ lọc có người (khớp BoLocCoNguoi của ứng dụng màn hình)', () => {
  it('cần đủ số lần đọc liên tiếp theo độ nhạy, chỉ trong khoảng cách kích hoạt', () => {
    const bao: boolean[] = [];
    const l = new BoLocCoNguoi(1.5, 45, 5, (c) => bao.push(c));
    for (let i = 0; i < 10; i++) l.nhan({ coNguoi: true, khoangCachM: 3 }, i * 100);
    expect(bao).toEqual([]);
    for (let i = 0; i < 4; i++) l.nhan({ coNguoi: true, khoangCachM: 1 }, 1000 + i * 100);
    expect(bao).toEqual([]);
    l.nhan({ coNguoi: true, khoangCachM: 1 }, 1400);
    expect(bao).toEqual([true]);
  });
  it('lướt qua bị đếm lại từ đầu; độ nhạy 9 báo ngay', () => {
    const l = new BoLocCoNguoi(1.5, 45, 5);
    for (let i = 0; i < 4; i++) l.nhan({ coNguoi: true, khoangCachM: 0.8 }, i * 100);
    l.nhan({ coNguoi: false }, 500);
    expect(l.demCo).toBe(0);
    expect(l.coNguoi).toBe(false);
    const n = new BoLocCoNguoi(1.5, 45, 9);
    n.nhan({ coNguoi: true, khoangCachM: 0.8 }, 0);
    expect(n.coNguoi).toBe(true);
  });
  it('vắng đủ thời gian giữ mới báo người đã đi', () => {
    const bao: boolean[] = [];
    const l = new BoLocCoNguoi(1.5, 10, 9, (c) => bao.push(c));
    l.nhan({ coNguoi: true, khoangCachM: 1 }, 0);
    l.nhan({ coNguoi: false }, 9_000);
    expect(l.conLaiGiay(9_000)).toBeCloseTo(1);
    l.kiemHet(9_999);
    expect(bao).toEqual([true]);
    l.kiemHet(10_000);
    expect(bao).toEqual([true, false]);
  });
});

describe('kịch bản giả lập', () => {
  it('tính vị trí theo thời gian và báo hết kịch bản', () => {
    const kb = KICH_BAN.find((k) => k.ma === 'den-xem')!;
    expect(viTriTheoKichBan(kb, 1)).toBeNull();
    expect(viTriTheoKichBan(kb, 4)).toBe(2.5);
    expect(viTriTheoKichBan(kb, 10)).toBe(1);
    expect(viTriTheoKichBan(kb, 40)).toBeUndefined();
  });
});
