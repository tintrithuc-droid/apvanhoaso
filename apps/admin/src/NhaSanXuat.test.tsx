import { describe, expect, it } from 'vitest';
import { menuTheoVaiTro } from './App';
import { maTuTen, tachDsAp } from './api-nsx';
import { tenGoiCua } from './CauHinhContext';
import type { Toi } from './kieu';

describe('Mã đơn vị từ tên tiếng Việt', () => {
  it('bỏ dấu, bỏ chữ Xã/Phường đầu, nối bằng gạch ngang', () => {
    expect(maTuTen('Xã Châu Thành')).toBe('chau-thanh');
    expect(maTuTen('Phường Vị Thanh')).toBe('vi-thanh');
    expect(maTuTen('  Xã  Đông Phú  ')).toBe('dong-phu');
    expect(maTuTen('Ấp Tân Hưng A')).toBe('tan-hung-a');
    expect(maTuTen('Khu vực 3')).toBe('3');
  });
  it('danh sách ấp: mỗi dòng một tên, bỏ dòng trống và trùng', () => {
    expect(tachDsAp('Ấp Ngã Sáu\n\n  Ấp Tân   Hưng \nẤp Ngã Sáu')).toEqual([
      { ma: 'nga-sau', ten: 'Ấp Ngã Sáu' }, { ma: 'tan-hung', ten: 'Ấp Tân Hưng' },
    ]);
  });
});

describe('Tên gọi theo đơn vị', () => {
  const xa: Toi = { id: 'x', ho_ten: 'Quản trị', vai_tro: ['quan_tri_xa'], ap_ma: null, ap_id: null };
  it('phường dùng "khu vực": menu không còn chữ xã, ấp viết cứng', () => {
    const tg = tenGoiCua({ ten: 'Phường Vị Thanh', loai: 'phuong', ten_goi_co_so: 'khu vực' });
    const nhan = menuTheoVaiTro(xa, 0, tg).flatMap((n) => n.muc.map((m) => m.nhan));
    expect(nhan).toContain('Tổng quan toàn phường');
    expect(nhan).toContain('Hồ sơ các khu vực');
    expect(nhan.join(' ')).not.toMatch(/\bxã\b|\bấp\b/);
    const cb = menuTheoVaiTro({ ...xa, vai_tro: ['can_bo_ap'], ap_id: 1 }, 0, tg);
    expect(cb[0]!.ten).toBe('Khu vực của tôi');
  });
});

describe('Xem nội dung nhiều xã', () => {
  it('gửi đúng bộ lọc nhiều đơn vị', async () => {
    const { taoApiNsx } = await import('./api-nsx');
    const goi: string[] = [];
    const cu = globalThis.fetch;
    globalThis.fetch = (async (u: string) => { goi.push(u); return new Response('{"tong":0,"muc":[]}', { status: 200 }); }) as typeof fetch;
    try {
      const api = taoApiNsx(async () => 'tk');
      await api.noiDung({ don_vi: ['chau-thanh', 'vi-thanh'], kieu: 'san_pham', trang_thai: '', q: ' nem ', trang: 2 });
      expect(goi[0]).toBe('/api/v1/nsx/noi-dung?don_vi=chau-thanh&don_vi=vi-thanh&kieu=san_pham&q=nem&trang=2&so_luong=30');
      await api.chiTietMuc('vi-thanh', 'diem', 5);
      expect(goi[1]).toBe('/api/v1/nsx/don-vi/vi-thanh/diem/5');
    } finally { globalThis.fetch = cu; }
  });
});
