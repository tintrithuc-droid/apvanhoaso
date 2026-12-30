import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { napDuLieuMau } from '../src/du-lieu-mau.js';
import { KE_SACH_MAC_DINH } from '../src/routes/schema.js';
import { dungMoiTruong, TEN_MIEN_GOC } from './ho-tro.js';

/** Tủ sách: kệ, tác giả, sách dạng ảnh trang (từ PDF), mã QR đọc tiếp đúng trang, lượt lật trang. */
let mt: Awaited<ReturnType<typeof dungMoiTruong>>;
const CT = `chau-thanh.${TEN_MIEN_GOC}`;
const VT = `vi-thanh.${TEN_MIEN_GOC}`;
const tk: Record<string, string> = {};

async function goi(host: string, method: string, url: string, auth?: string, payload?: unknown) {
  const r = await mt.app.inject({
    method: method as 'GET', url, payload: payload as object,
    headers: { host, ...(auth ? { authorization: auth.startsWith('May-Tram') ? auth : `Bearer ${auth}` } : {}) },
  });
  const ct = r.headers['content-type']?.toString() ?? '';
  return { status: r.statusCode, headers: r.headers, body: ct.includes('json') ? JSON.parse(r.body) : r.body };
}

beforeAll(async () => {
  mt = await dungMoiTruong();
  // Như lúc chạy migration 010 trên hệ thống đang có xã: mỗi xã có sẵn 5 kệ mặc định.
  await mt.pool.query(`INSERT INTO ke_sach (don_vi_id, ten, thu_tu) SELECT d.id, k.ten, k.thu_tu
    FROM don_vi d CROSS JOIN unnest($1::text[]) WITH ORDINALITY AS k(ten, thu_tu)`, [KE_SACH_MAC_DINH]);
  await napDuLieuMau(mt.db);
  tk.xa = await mt.token('ks-xa', ['quan_tri_xa']);
  tk.duyet = await mt.token('ks-duyet', ['duyet_noi_dung']);
  tk.kt = await mt.token('ks-kt', ['ky_thuat']);
  tk.ap = await mt.token('ks-ap', ['can_bo_ap'], { ap_ma: 'nga-sau' });
  for (const t of Object.values(tk)) await goi(CT, 'GET', '/api/v1/quan-tri/toi', t);
});
afterAll(async () => { await mt.app.close(); await mt.pool.end(); });

async function dangSach(body: Record<string, unknown>, trang: unknown[], kieu?: 'anh' | 'soan') {
  const t = await goi(CT, 'POST', '/api/v1/quan-tri/noi-dung', tk.ap, { loai: 'sach', ...body });
  expect(t.status).toBe(201);
  const l = await goi(CT, 'PUT', `/api/v1/quan-tri/noi-dung/${t.body.id}/trang${kieu ? `?kieu_sach=${kieu}` : ''}`, tk.ap, trang);
  expect(l.status).toBe(200);
  await goi(CT, 'POST', `/api/v1/quan-tri/noi-dung/${t.body.id}/gui-duyet`, tk.ap);
  expect((await goi(CT, 'POST', `/api/v1/quan-tri/noi-dung/${t.body.id}/duyet`, tk.duyet)).body.trang_thai).toBe('da_duyet');
  return t.body.id as number;
}

describe('Kệ sách', () => {
  let keMoi = 0;
  it('xã có sẵn 5 kệ mặc định; sách mẫu đã xếp lên kệ, có tác giả', async () => {
    const r = await goi(CT, 'GET', '/api/v1/ke-sach');
    expect(r.status).toBe(200);
    expect(r.body.ke.map((k: { ten: string }) => k.ten)).toEqual(['Quê hương – Lịch sử', 'Kỹ năng số', 'Nông nghiệp – OCOP', 'Pháp luật – Đời sống', 'Thiếu nhi']);
    const ngaSau = r.body.sach.find((s: { tieu_de: string }) => s.tieu_de.startsWith('Ngã Sáu'));
    expect(ngaSau.tac_gia).toBe('Tri Thức biên soạn');
    expect(r.body.ke.find((k: { id: number }) => k.id === ngaSau.ke_id).ten).toBe('Quê hương – Lịch sử');
    expect(ngaSau.kieu_sach).toBe('soan');
    expect(ngaSau.so_trang).toBeGreaterThan(3);
    // Chỉ sách đã duyệt; sách đang chờ duyệt không lên tủ.
    expect(r.body.sach.every((s: { loai: string }) => s.loai === 'sach')).toBe(true);
    expect(r.body.sach.some((s: { tieu_de: string }) => s.tieu_de === 'Sản phẩm đặc trưng xã Châu Thành')).toBe(false);
    // Xã khác cũng có kệ mặc định riêng nhưng không thấy sách của Châu Thành.
    const vt = await goi(VT, 'GET', '/api/v1/ke-sach');
    expect(vt.body.ke).toHaveLength(5);
    expect(vt.body.sach).toEqual([]);
  });

  it('chỉ quản trị xã thêm, đổi tên, xóa kệ; trùng tên, tên rỗng bị chặn', async () => {
    expect((await goi(CT, 'POST', '/api/v1/quan-tri/ke-sach', tk.ap, { ten: 'Truyện cổ tích' })).status).toBe(403);
    const t = await goi(CT, 'POST', '/api/v1/quan-tri/ke-sach', tk.xa, { ten: '  Truyện   cổ tích ', thu_tu: 9 });
    expect(t.status).toBe(201);
    expect(t.body).toMatchObject({ ten: 'Truyện cổ tích', thu_tu: 9, so_sach: 0 });
    keMoi = t.body.id;
    expect((await goi(CT, 'POST', '/api/v1/quan-tri/ke-sach', tk.xa, { ten: 'truyện cổ tích' })).status).toBe(409);
    expect((await goi(CT, 'POST', '/api/v1/quan-tri/ke-sach', tk.xa, { ten: '   ' })).status).toBe(400);
    expect((await goi(CT, 'POST', '/api/v1/quan-tri/ke-sach', tk.xa, { ten: '   a ' })).status).toBe(400);
    const s = await goi(CT, 'PUT', `/api/v1/quan-tri/ke-sach/${keMoi}`, tk.xa, { ten: 'Truyện cổ tích Nam Bộ', thu_tu: 6 });
    expect(s.status).toBe(200);
    expect(s.body.ten).toBe('Truyện cổ tích Nam Bộ');
    expect((await goi(CT, 'PUT', `/api/v1/quan-tri/ke-sach/${keMoi}`, tk.xa, { ten: 'THIẾU NHI', thu_tu: 6 })).status).toBe(409);
    // Cán bộ ấp xem được danh sách kệ để chọn khi soạn sách.
    expect((await goi(CT, 'GET', '/api/v1/quan-tri/ke-sach', tk.ap)).body.some((k: { id: number }) => k.id === keMoi)).toBe(true);
    // Kệ của xã này không lộ sang xã khác.
    expect((await goi(VT, 'GET', '/api/v1/ke-sach')).body.ke.some((k: { id: number }) => k.id === keMoi)).toBe(false);
  });

  it('không xếp sách lên kệ không có (hoặc của xã khác)', async () => {
    const keVt = (await goi(VT, 'GET', '/api/v1/ke-sach')).body.ke[0].id;
    for (const ke_id of [999999, keVt]) {
      const r = await goi(CT, 'POST', '/api/v1/quan-tri/noi-dung', tk.ap, { loai: 'sach', tieu_de: 'Sách thử kệ lạ', ke_id });
      expect(r.status).toBe(400);
    }
  });

  it('xóa kệ: sách trên kệ chuyển về chưa xếp kệ, sách vẫn còn', async () => {
    const id = await dangSach({ tieu_de: 'Sự tích dưa hấu', tac_gia: ' Sưu tầm ', ke_id: keMoi }, [{ tieu_de: 'Ngày xưa', noi_dung: 'Có một chàng trai…' }]);
    let r = await goi(CT, 'GET', '/api/v1/ke-sach?ap=nga-sau');
    expect(r.body.sach.find((x: { id: number }) => x.id === id)).toMatchObject({ ke_id: keMoi, tac_gia: 'Sưu tầm' });
    expect((await goi(CT, 'GET', '/api/v1/quan-tri/ke-sach', tk.ap)).body.find((k: { id: number }) => k.id === keMoi).so_sach).toBe(1);
    expect((await goi(CT, 'DELETE', `/api/v1/quan-tri/ke-sach/${keMoi}`, tk.ap)).status).toBe(403);
    expect((await goi(CT, 'DELETE', `/api/v1/quan-tri/ke-sach/${keMoi}`, tk.xa)).status).toBe(204);
    r = await goi(CT, 'GET', '/api/v1/ke-sach');
    expect(r.body.sach.find((x: { id: number }) => x.id === id).ke_id).toBeNull();
    expect(r.body.ke.some((k: { id: number }) => k.id === keMoi)).toBe(false);
  });

  it('loại khác sách không giữ kệ, tác giả mặc định rỗng', async () => {
    const ke = (await goi(CT, 'GET', '/api/v1/quan-tri/ke-sach', tk.ap)).body[0].id;
    const r = await goi(CT, 'POST', '/api/v1/quan-tri/noi-dung', tk.ap, { loai: 'tin', tieu_de: 'Tin không có kệ', ke_id: ke });
    expect(r.status).toBe(201);
    expect(r.body.ke_id).toBeNull();
    expect(r.body.tac_gia).toBe('');
  });
});

describe('Sách dạng ảnh trang (từ PDF)', () => {
  let id = 0;
  it('kiểu ảnh trang: trang nào cũng phải có ảnh', async () => {
    const t = await goi(CT, 'POST', '/api/v1/quan-tri/noi-dung', tk.ap, { loai: 'sach', tieu_de: 'Cẩm nang PDF lỗi' });
    const thieu = await goi(CT, 'PUT', `/api/v1/quan-tri/noi-dung/${t.body.id}/trang?kieu_sach=anh`, tk.ap, [{ tieu_de: '', noi_dung: 'x', anh: null }]);
    expect(thieu.status).toBe(400);
    // Lỗi thì không lưu dở: sách vẫn không có trang nào, kiểu vẫn là soạn.
    expect((await goi(CT, 'GET', `/api/v1/quan-tri/noi-dung/${t.body.id}/trang`, tk.ap)).body).toEqual([]);
    expect((await goi(CT, 'GET', `/api/v1/quan-tri/noi-dung/${t.body.id}`, tk.ap)).body.kieu_sach).toBe('soan');
    expect((await goi(CT, 'PUT', `/api/v1/quan-tri/noi-dung/${t.body.id}/trang?kieu_sach=pdf`, tk.ap, [])).status).toBe(400);
  });

  it('300 trang kèm chữ lấy từ PDF (vượt 1 MB) vẫn lưu; chữ giữ để tìm và nghe đọc', async () => {
    const chu = 'Hướng dẫn bà con sử dụng dịch vụ công trực tuyến. '.repeat(100).slice(0, 4900);
    const trang = Array.from({ length: 300 }, (_, i) => ({ tieu_de: '', noi_dung: chu, anh: `/api/v1/anh-mau/trang-${i + 1}.webp`, chu_thich: '' }));
    expect(JSON.stringify(trang).length).toBeGreaterThan(1024 * 1024);
    id = await dangSach({ tieu_de: 'Cẩm nang dịch vụ công' }, trang, 'anh');
    const r = await goi(CT, 'GET', `/api/v1/noi-dung/${id}`);
    expect(r.body).toMatchObject({ kieu_sach: 'anh', so_trang: 300 });
    const tr = await goi(CT, 'GET', `/api/v1/noi-dung/${id}/trang`);
    expect(tr.body[11]).toMatchObject({ so_trang: 12, anh: '/api/v1/anh-mau/trang-12.webp' });
    expect(tr.body[11].noi_dung).toContain('dịch vụ công');
  });

  it('mã QR "đọc tiếp": mở đúng sách, đúng trang; sách không có thì về trang chủ', async () => {
    const r = await goi(CT, 'GET', `/api/v1/qr/n${id}p12`);
    expect(r.status).toBe(302);
    expect(r.headers.location).toBe(`/noi-dung/${id}?trang=12&qr=1`);
    expect((await goi(CT, 'GET', '/api/v1/qr/n999999p3')).headers.location).toBe('/?qr=1');
    expect((await goi(VT, 'GET', `/api/v1/qr/n${id}p12`)).headers.location).toBe('/?qr=1');
  });
});

describe('Màn hình tại ấp', () => {
  it('gói đồng bộ có kệ sách và kệ của từng sách; nhận lượt lật trang', async () => {
    const apId = (await goi(CT, 'GET', '/api/v1/ap/nga-sau')).body.id;
    const mh = await goi(CT, 'POST', '/api/v1/quan-tri/man-hinh', tk.kt, { ten: 'Màn hình thử tủ sách', ap_id: apId });
    const kh = await goi(CT, 'POST', '/api/v1/may-tram/kich-hoat', undefined, { ma_kich_hoat: mh.body.ma_kich_hoat });
    const khoa = `May-Tram ${kh.body.khoa}`;
    const d = await goi(CT, 'GET', '/api/v1/may-tram/dong-bo', khoa);
    expect(d.status).toBe(200);
    expect(d.body.ke_sach).toHaveLength(5);
    const sach = d.body.noi_dung.find((n: { loai: string; ke_id: number | null }) => n.loai === 'sach' && n.ke_id);
    expect(sach).toMatchObject({ tac_gia: 'Tri Thức biên soạn', kieu_sach: 'soan' });
    const ngay = new Date().toISOString().slice(0, 10);
    const t = await goi(CT, 'POST', '/api/v1/may-tram/thong-ke', khoa, { muc: [{ ngay, loai: 'lat_trang', doi_tuong_id: sach.id, so_luong: 7 }] });
    expect(t.status).toBe(200);
    const n = await mt.pool.query(`SELECT sum(so_luong)::int AS n FROM thong_ke WHERE loai = 'lat_trang' AND doi_tuong_id = $1`, [sach.id]);
    expect(n.rows[0].n).toBe(7);
  });
});
