import { describe, expect, it } from 'vitest';
import { khop } from './dinh-tuyen';
import { boDau } from './dien-thoai/CacTrang';
import { ngayGioVN, thuVN, timVideo } from './tien-ich';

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
