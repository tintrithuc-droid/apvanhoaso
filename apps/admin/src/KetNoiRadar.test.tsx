import { describe, expect, it } from 'vitest';
import { loiKetNoiRadar } from './VanHanh';

const nb = (m: Record<string, unknown>) => ({ nguon: 'radar', khoang_cach_m: 1.5, giu_giay: 30, do_nhay: 5, ...m }) as Parameters<typeof loiKetNoiRadar>[0];

describe('kiểm tra kết nối radar trên trang quản trị', () => {
  it('cấu hình cổng serial trên bo hợp lệ', () => {
    expect(loiKetNoiRadar(nb({ cong: '/dev/ttyS3', baud: 9600, lenh_hoi_hex: 'F0', mau_co_hex: 'F0 01|AA 01' }))).toEqual({});
  });
  it('lệnh hỏi khi để Tự dò cổng thì báo phải chọn cổng', () => {
    expect(loiKetNoiRadar(nb({ cong: '', lenh_hoi_hex: 'F0' }))['lenh-hoi']).toMatch(/chọn cổng/);
  });
  it('bắt cổng gỡ lỗi, hex lẻ, mẫu hex trống và chu kỳ sai', () => {
    const l = loiKetNoiRadar(nb({ cong: '/dev/ttyFIQ0', lenh_hoi_hex: 'F', giao_thuc: 'mau_hex', chu_ky_hoi_ms: 50 }));
    expect(Object.keys(l).sort()).toEqual(['chu-ky', 'duong-cong', 'lenh-hoi', 'mau-co']);
  });
});
