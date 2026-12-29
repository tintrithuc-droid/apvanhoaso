import { describe, expect, it } from 'vitest';
import { khop } from './dinh-tuyen';
import { boDau } from './dien-thoai/CacTrang';
import { chuGioSuKien, chuNgaySuKien, dsSuKienSapToi, ngayGioVN, suKienDangDien, thuVN, timVideo } from './tien-ich';

describe('tiện ích', () => {
  it('so khớp đường dẫn', () => {
    expect(khop('/diem/:id', '/diem/12')).toEqual({ id: '12' });
    expect(khop('/diem/:id', '/diem/12/')).toEqual({ id: '12' });
    expect(khop('/', '/')).toEqual({});
    expect(khop('/diem/:id', '/san-pham/1')).toBeNull();
  });
  it('tìm không dấu', () => { expect(boDau('Bưởi Năm Roi – Đông Phú')).toBe('buoi nam roi – dong phu'); });
  it('giờ Việt Nam', () => {
    expect(ngayGioVN(new Date('2026-12-20T17:30:00Z'))).toEqual({ ngay: '2026-12-21', gio: '00:30' });
    expect(thuVN(new Date('2026-12-20T17:30:00Z'))).toBe(1);
  });
  it('video: chỉ nhúng tệp trực tiếp', () => {
    expect(timVideo('Xem tại https://x.vn/a.mp4 nhé')).toEqual({ tep: 'https://x.vn/a.mp4' });
    expect(timVideo('https://youtu.be/abc')).toEqual({ lien: 'https://youtu.be/abc' });
    expect(timVideo('javascript:alert(1)')).toEqual({});
    expect(timVideo('http://x.vn/trang')).toEqual({});
  });
});

describe('sự kiện Tuần này ở ấp', () => {
  const bay = new Date('2026-12-29T03:00:00Z'); // 10:00 thứ Ba 29/12 giờ Việt Nam
  const sk = (bat: string, ket: string | null, loai = 'su_kien') => ({ loai, bat_dau: bat, ket_thuc: ket });
  it('chỉ lấy sự kiện chưa qua trong 7 ngày, gần nhất trước', () => {
    const ds = [sk('2027-01-02T12:00:00Z', null), sk('2026-12-29T01:00:00Z', null), sk('2026-12-28T01:00:00Z', '2026-12-28T02:00:00Z'), sk('2027-01-20T01:00:00Z', null), sk('2026-12-30T01:00:00Z', null, 'tin')];
    expect(dsSuKienSapToi(ds, bay).map((x) => x.bat_dau)).toEqual(['2026-12-29T01:00:00Z', '2027-01-02T12:00:00Z']);
  });
  it('ghi ngày, giờ dễ đọc', () => {
    expect(chuNgaySuKien('2026-12-29T12:00:00Z', bay)).toBe('Hôm nay');
    expect(chuNgaySuKien('2026-12-30T00:30:00Z', bay)).toBe('Ngày mai');
    expect(chuNgaySuKien('2027-01-02T12:00:00Z', bay)).toBe('Thứ Bảy 02/01');
    expect(chuGioSuKien(sk('2026-12-29T12:00:00Z', '2026-12-29T14:00:00Z'))).toBe('19:00–21:00');
    expect(suKienDangDien(sk('2026-12-29T02:00:00Z', null), bay)).toBe(true);
  });
});
