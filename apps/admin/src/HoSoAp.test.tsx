import { describe, expect, it } from 'vitest';
import { cachM, NGUONG_LECH_NVH_M } from './HoSoAp';

describe('đối chiếu tọa độ nhà văn hóa trong hồ sơ ấp với điểm trên bản đồ', () => {
  it('hai tọa độ trùng nhau thì lệch 0 m', () => {
    expect(cachM([9.9322, 105.806], [9.9322, 105.806])).toBe(0);
  });
  it('lệch như dữ liệu Ngã Sáu trên máy chủ (khoảng 170 m) thì vượt ngưỡng cảnh báo', () => {
    const m = cachM([9.931, 105.807], [9.9322, 105.806]);
    expect(m).toBeGreaterThan(160);
    expect(m).toBeLessThan(180);
    expect(m).toBeGreaterThan(NGUONG_LECH_NVH_M);
  });
  it('lệch vài mét do làm tròn thì không cảnh báo', () => {
    expect(cachM([9.93220, 105.80600], [9.93225, 105.80603])).toBeLessThan(NGUONG_LECH_NVH_M);
  });
});
