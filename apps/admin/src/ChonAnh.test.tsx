import { describe, expect, it } from 'vitest';
import { thuNhoAnh } from './ChonAnh';

describe('thu nhỏ ảnh trước khi tải', () => {
  it('từ chối SVG và tệp không phải ảnh', async () => {
    await expect(thuNhoAnh(new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' }))).rejects.toThrow('JPEG, PNG hoặc WebP');
    await expect(thuNhoAnh(new File(['x'], 'a.pdf', { type: 'application/pdf' }))).rejects.toThrow();
  });
  it('trình duyệt không vẽ được thì gửi nguyên tệp', async () => {
    const f = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'a.jpg', { type: 'image/jpeg' });
    expect(await thuNhoAnh(f)).toBe(f);
  });
});
