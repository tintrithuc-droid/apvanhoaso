import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { nhanDangAnh } from '../src/routes/tep.js';
import { dungMoiTruong, TEN_MIEN_GOC } from './ho-tro.js';

let mt: Awaited<ReturnType<typeof dungMoiTruong>>;
const CT = `chau-thanh.${TEN_MIEN_GOC}`;
const VT = `vi-thanh.${TEN_MIEN_GOC}`;
const tk: Record<string, string> = {};
// PNG 1x1 hợp lệ.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAwS2OUAAAAABJRU5ErkJggg==', 'base64');

async function tai(host: string, auth: string | null, du: Buffer, kieu = 'image/png') {
  return mt.app.inject({ method: 'POST', url: '/api/v1/quan-tri/tep', payload: du,
    headers: { host, 'content-type': kieu, ...(auth ? { authorization: `Bearer ${auth}` } : {}) } });
}

beforeAll(async () => {
  mt = await dungMoiTruong();
  tk.xa = await mt.token('tep-xa', ['quan_tri_xa']);
  tk.kt = await mt.token('tep-kt', ['ky_thuat']);
  tk.vt = await mt.token('tep-vt', ['quan_tri_xa'], { realm: 'apvhs-vi-thanh' });
  for (const [k, t] of Object.entries(tk)) {
    await mt.app.inject({ method: 'GET', url: '/api/v1/quan-tri/toi', headers: { host: k === 'vt' ? VT : CT, authorization: `Bearer ${t}` } });
  }
});
afterAll(async () => { await mt.app.close(); await mt.pool.end(); });

describe('tải ảnh lên', () => {
  it('nhận dạng theo chữ ký tệp', () => {
    expect(nhanDangAnh(PNG)).toBe('image/png');
    expect(nhanDangAnh(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(nhanDangAnh(Buffer.from('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp');
    expect(nhanDangAnh(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
  });

  it('tải lên, trùng nội dung chỉ lưu một bản, đọc lại đúng byte', async () => {
    const r = await tai(CT, tk.xa!, PNG);
    expect(r.statusCode).toBe(201);
    const { duong_dan } = r.json();
    expect(duong_dan).toMatch(/^\/api\/v1\/tep\/[a-f0-9]{32}\.png$/);
    expect((await tai(CT, tk.xa!, PNG)).json().duong_dan).toBe(duong_dan);
    const doc = await mt.app.inject({ method: 'GET', url: duong_dan, headers: { host: CT } });
    expect(doc.statusCode).toBe(200);
    expect(doc.headers['content-type']).toBe('image/png');
    expect(doc.headers['cache-control']).toContain('immutable');
    expect(doc.headers['content-security-policy']).toContain('sandbox');
    expect(doc.rawPayload.equals(PNG)).toBe(true);
    // Xã khác không đọc được ảnh của Châu Thành.
    expect((await mt.app.inject({ method: 'GET', url: duong_dan, headers: { host: VT } })).statusCode).toBe(404);
  });

  it('từ chối giả mạo định dạng, chưa đăng nhập, vai trò không được tải', async () => {
    expect((await tai(CT, tk.xa!, Buffer.from('<svg/>'), 'image/png')).statusCode).toBe(415);
    expect((await tai(CT, null, PNG)).statusCode).toBe(401);
    expect((await tai(CT, tk.kt!, PNG)).statusCode).toBe(403);
    expect((await tai(CT, tk.xa!, PNG, 'image/svg+xml')).statusCode).toBe(415);
  });

  it('quá 5 MB bị chặn', async () => {
    const lon = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);
    expect((await tai(CT, tk.xa!, lon)).statusCode).toBe(413);
  });
});
