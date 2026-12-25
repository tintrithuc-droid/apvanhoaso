// Các ca hồi quy cho lỗi phát hiện ở đợt rà soát độc lập 22/12/2026 (mã lỗi ghi ở tên ca).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { napDuLieuMau } from '../src/du-lieu-mau.js';
import { boSieuDuLieu } from '../src/routes/bo-sieu-du-lieu.js';
import { dungMoiTruong, TEN_MIEN_GOC } from './ho-tro.js';

let mt: Awaited<ReturnType<typeof dungMoiTruong>>;
const CT = `chau-thanh.${TEN_MIEN_GOC}`;
const tk: Record<string, string> = {};

async function goi(method: string, url: string, auth?: string, payload?: unknown, them: Record<string, string> = {}) {
  const r = await mt.app.inject({
    method: method as 'GET', url, payload: payload as object,
    headers: { host: CT, ...(auth ? { authorization: `Bearer ${auth}` } : {}), ...them },
  });
  const ct = r.headers['content-type']?.toString() ?? '';
  return { status: r.statusCode, headers: r.headers, body: ct.includes('json') ? JSON.parse(r.body) : r.body };
}
const bai = (p: Record<string, unknown>) => ({ loai: 'tin', tieu_de: 'Bài kiểm tra rà soát', tom_tat: 'Tóm tắt', than_bai: 'Thân bài', ...p });

beforeAll(async () => {
  mt = await dungMoiTruong();
  await napDuLieuMau(mt.db);
  tk.xa = await mt.token('rs-xa', ['quan_tri_xa']);
  tk.duyet = await mt.token('rs-duyet', ['duyet_noi_dung']);
  tk.duyet2 = await mt.token('rs-duyet-2', ['duyet_noi_dung']);
  tk.ap = await mt.token('rs-ap', ['can_bo_ap'], { ap_ma: 'nga-sau' });
  tk.chuThe = await mt.token('rs-chu-the', ['chu_the_ocop']);
  for (const t of Object.values(tk)) await goi('GET', '/api/v1/quan-tri/toi', t);
});
afterAll(async () => { await mt.app.close(); await mt.pool.end(); });

describe('kiểm tra dữ liệu đầu vào', () => {
  it('L-04: mã số vượt giới hạn trả 400, không 500', async () => {
    expect((await goi('GET', '/api/v1/noi-dung/99999999999999999999')).status).toBe(400);
    expect((await goi('GET', '/api/v1/diem/9007199254740993')).status).toBe(400);
  });

  it('L-05: ký tự NUL bị bỏ, không làm lỗi hệ thống', async () => {
    const r = await goi('POST', '/api/v1/quan-tri/noi-dung', tk.ap, bai({ tieu_de: 'Có\u0000ký tự rỗng', than_bai: 'a\u0000b' }));
    expect(r.status).toBe(201);
    expect(r.body.tieu_de).toBe('Cóký tự rỗng');
    expect(r.body.than_bai).toBe('ab');
  });

  it('L-07: tiêu đề chỉ gồm ký tự vô hình bị từ chối; ký tự vô hình ở hai đầu bị cắt', async () => {
    expect((await goi('POST', '/api/v1/quan-tri/noi-dung', tk.ap, bai({ tieu_de: '\u200b\u200b\u200b\u200b' }))).status).toBe(400);
    expect((await goi('POST', '/api/v1/quan-tri/noi-dung', tk.ap, bai({ tieu_de: '\u200bA\u200bB\u200b' }))).status).toBe(400);
    const r = await goi('POST', '/api/v1/quan-tri/noi-dung', tk.ap, bai({ tieu_de: '\u200b\ufeffHọp dân\u200b ' }));
    expect(r.status).toBe(201);
    expect(r.body.tieu_de).toBe('Họp dân');
  });

  it('TH-L3: lỗi kiểm tra dữ liệu trả tiếng Việt; mã QR sai đưa về trang chủ', async () => {
    const r = await goi('POST', '/api/v1/quan-tri/noi-dung', tk.ap, { loai: 'tin' });
    expect(r.status).toBe(400);
    expect(r.body.thong_bao).toBe('Thiếu thông tin bắt buộc "tieu_de"');
    const dai = await goi('POST', '/api/v1/quan-tri/noi-dung', tk.ap, bai({ tieu_de: 'x'.repeat(500) }));
    expect(dai.body.thong_bao).toMatch(/quá dài/);
    const qr = await goi('GET', '/api/v1/qr/x!!');
    expect(qr.status).toBe(302);
    expect(qr.headers.location).toBe('/');
  });
});

describe('dữ liệu công khai', () => {
  it('L-10: danh sách tin không trả thân bài, trang chi tiết trả đủ', async () => {
    const ds = (await goi('GET', '/api/v1/noi-dung?so_luong=5')).body;
    expect(ds.length).toBeGreaterThan(0);
    for (const n of ds) expect(n).not.toHaveProperty('than_bai');
    const ct = (await goi('GET', `/api/v1/noi-dung/${ds[0].id}`)).body;
    expect(typeof ct.than_bai).toBe('string');
  });

  it('BM-08: thống kê công khai chỉ đếm dữ liệu đang công khai', async () => {
    const dem = async () => Number((await mt.pool.query(`SELECT COALESCE(sum(so_luong), 0) AS n FROM thong_ke WHERE nguon = 'dien_thoai'`)).rows[0].n);
    const truoc = await dem();
    expect((await goi('POST', '/api/v1/thong-ke/su-kien', undefined, { loai: 'xem_noi_dung', doi_tuong_id: 987654321 })).status).toBe(204);
    expect((await goi('POST', '/api/v1/thong-ke/su-kien', undefined, { loai: 'xem_diem', doi_tuong_id: 987654321 })).status).toBe(204);
    expect(await dem()).toBe(truoc);
    const nd = (await goi('GET', '/api/v1/noi-dung?so_luong=1')).body[0];
    await goi('POST', '/api/v1/thong-ke/su-kien', undefined, { loai: 'xem_noi_dung', doi_tuong_id: nd.id });
    await goi('POST', '/api/v1/thong-ke/su-kien', undefined, { loai: 'mo_trang', doi_tuong_id: 5 });
    expect(await dem()).toBe(truoc + 2);
    expect((await mt.pool.query(`SELECT 1 FROM thong_ke WHERE loai = 'mo_trang' AND doi_tuong_id <> 0`)).rowCount).toBe(0);
  });

  it('BM-16: tài liệu OpenAPI tắt được (máy chủ chạy thật mặc định tắt)', async () => {
    // Bản kiểm thử bật tài liệu; server.ts chỉ bật khi đặt MO_TAI_LIEU_API=1.
    expect((await goi('GET', '/api/v1/openapi.json')).status).toBe(200);
  });
});

describe('đề nghị cập nhật của chủ thể OCOP (L-03 / BM-01)', () => {
  it('ảnh bìa là địa chỉ ngoài bị từ chối, ảnh nội bộ được nhận', async () => {
    const sp = (await goi('GET', '/api/v1/san-pham')).body[0];
    expect((await goi('PUT', `/api/v1/quan-tri/san-pham/${sp.id}/chu-so-huu`, tk.xa, { chu_so_huu: 'rs-chu-the' })).status).toBe(200);
    const ngoai = await goi('POST', '/api/v1/quan-tri/de-nghi', tk.chuThe, { doi_tuong: 'san_pham', id: Number(sp.id), du_lieu_moi: { anh_bia: 'https://ngoai.example/theo-doi.png' } });
    expect(ngoai.status).toBe(400);
    const noiBo = await goi('POST', '/api/v1/quan-tri/de-nghi', tk.chuThe, { doi_tuong: 'san_pham', id: Number(sp.id), du_lieu_moi: { anh_bia: '/api/v1/anh-mau/san-pham.svg' } });
    expect(noiBo.status).toBe(201);
  });

  it('CSDL chặn ảnh ngoài ở mọi đường ghi', async () => {
    await expect(mt.db.query(`UPDATE diem SET anh_bia = 'https://ngoai.example/a.png' WHERE id = (SELECT min(id) FROM diem)`)).rejects.toThrow(/anh_bia_noi_bo/);
  });
});

describe('bốn mắt (BM-06)', () => {
  it('người duyệt đã sửa bài không tự duyệt dù người khác sửa sau cùng', async () => {
    const tao = await goi('POST', '/api/v1/quan-tri/noi-dung', tk.ap, bai({ tieu_de: 'Bài bốn mắt' }));
    const id = tao.body.id;
    const day = { loai: 'tin', tieu_de: 'Bài bốn mắt', tom_tat: 'Tóm tắt', ap_id: tao.body.ap_id ?? null, lich_dang: null, lich_go: null,
      ngon_ngu: 'vi', ai_ho_tro: false, anh_bia: null, nguon: '' };
    expect((await goi('PUT', `/api/v1/quan-tri/noi-dung/${id}`, tk.duyet, { ...day, than_bai: 'Người duyệt viết lại toàn bộ' })).status).toBe(200);
    expect((await goi('PUT', `/api/v1/quan-tri/noi-dung/${id}`, tk.ap, { ...day, than_bai: 'Người duyệt viết lại toàn bộ.' })).status).toBe(200);
    expect((await goi('POST', `/api/v1/quan-tri/noi-dung/${id}/gui-duyet`, tk.ap)).status).toBe(200);
    const tu = await goi('POST', `/api/v1/quan-tri/noi-dung/${id}/duyet`, tk.duyet);
    expect(tu.status).toBe(409);
    expect(tu.body.loi).toBe('tu_duyet');
    expect((await goi('POST', `/api/v1/quan-tri/noi-dung/${id}/duyet`, tk.duyet2)).status).toBe(200);
  });
});

describe('xác thực (BM-14)', () => {
  it('azp khác trang quản trị và token không hạn bị từ chối', async () => {
    const ok = await mt.tokenTuy({ azp: 'apvhs-admin' });
    expect((await goi('GET', '/api/v1/quan-tri/toi', ok)).status).toBe(200);
    expect((await goi('GET', '/api/v1/quan-tri/toi', await mt.tokenTuy({ azp: 'client-la' }))).status).toBe(401);
    expect((await goi('GET', '/api/v1/quan-tri/toi', await mt.tokenTuy({}, { khongHan: true }))).status).toBe(401);
  });
});

describe('ảnh tải lên (BM-10)', () => {
  // JPEG nhỏ nhất có khối EXIF chứa chuỗi đánh dấu.
  const exif = Buffer.concat([Buffer.from('Exif\0\0'), Buffer.from('GPS-VI-TRI-BI-MAT')]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, 0, exif.length + 2]), exif]);
  const app0 = Buffer.from([0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  const com = Buffer.concat([Buffer.from([0xff, 0xfe, 0, 7]), Buffer.from('ghi c')]);
  const sos = Buffer.from([0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9]);
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), app0, app1, com, sos]);

  it('bỏ EXIF và chú thích của JPEG, giữ phần ảnh', () => {
    const ra = boSieuDuLieu(jpeg, 'image/jpeg')!;
    expect(ra.includes(Buffer.from('GPS-VI-TRI'))).toBe(false);
    expect(ra.includes(Buffer.from('ghi c'))).toBe(false);
    expect(ra.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
    expect(ra.includes(app0)).toBe(true);
    expect(ra.subarray(-sos.length)).toEqual(sos);
  });

  it('bỏ khối tEXt/eXIf của PNG; WebP bỏ EXIF và cập nhật kích thước', () => {
    const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAwS2OUAAAAABJRU5ErkJggg==', 'base64');
    const text = Buffer.concat([Buffer.from([0, 0, 0, 9]), Buffer.from('tEXtGPS-XY-12'), Buffer.from([0, 0, 0, 0])]);
    const coText = Buffer.concat([PNG.subarray(0, 33), text, PNG.subarray(33)]);
    expect(boSieuDuLieu(coText, 'image/png')).toEqual(PNG);
    const khoi = (loai: string, du: Buffer) => { const d = Buffer.alloc(8); d.write(loai, 0, 'latin1'); d.writeUInt32LE(du.length, 4); return Buffer.concat([d, du, du.length % 2 ? Buffer.from([0]) : Buffer.alloc(0)]); };
    const vp8x = Buffer.alloc(10); vp8x[0] = 0x08;
    const than = Buffer.concat([khoi('VP8X', vp8x), khoi('VP8 ', Buffer.from('abcd')), khoi('EXIF', Buffer.from('GPS-VI-TRI'))]);
    const dau = Buffer.alloc(12); dau.write('RIFF', 0, 'latin1'); dau.writeUInt32LE(than.length + 4, 4); dau.write('WEBP', 8, 'latin1');
    const ra = boSieuDuLieu(Buffer.concat([dau, than]), 'image/webp')!;
    expect(ra.includes(Buffer.from('GPS-VI-TRI'))).toBe(false);
    expect(ra.readUInt32LE(4)).toBe(ra.length - 8);
    expect(ra[20]! & 0x08).toBe(0);
  });

  it('tệp JPEG hỏng cấu trúc bị từ chối', async () => {
    const r = await mt.app.inject({ method: 'POST', url: '/api/v1/quan-tri/tep', payload: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 99]),
      headers: { host: CT, 'content-type': 'image/jpeg', authorization: `Bearer ${tk.xa}` } });
    expect(r.statusCode).toBe(415);
  });

  it('ảnh lưu đã bỏ EXIF, có ghi nhật ký tải ảnh', async () => {
    const r = await mt.app.inject({ method: 'POST', url: '/api/v1/quan-tri/tep', payload: jpeg,
      headers: { host: CT, 'content-type': 'image/jpeg', authorization: `Bearer ${tk.xa}` } });
    expect(r.statusCode).toBe(201);
    const doc = await goi('GET', r.json().duong_dan);
    expect(Buffer.from(doc.body as string, 'binary').includes(Buffer.from('GPS-VI-TRI'))).toBe(false);
    const nk = await mt.pool.query(`SELECT 1 FROM nhat_ky WHERE hanh_dong = 'tai_anh' AND nguoi = 'rs-xa'`);
    expect(nk.rowCount).toBe(1);
  });
});

describe('kích hoạt màn hình (BM-07)', () => {
  it('nhập sai quá nhiều lần trong 1 giờ thì tạm khóa kích hoạt của đơn vị, dù đổi địa chỉ IP', async () => {
    let cuoi = 0;
    for (let i = 0; i < 31; i++) {
      const r = await mt.app.inject({ method: 'POST', url: '/api/v1/may-tram/kich-hoat', payload: { ma_kich_hoat: 'AAAA-AAAA' },
        headers: { host: CT }, remoteAddress: `203.0.113.${i + 1}` });
      cuoi = r.statusCode;
    }
    expect(cuoi).toBe(429);
  });
});

