import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { napDuLieuMau, xoaDuLieuMau } from '../src/du-lieu-mau.js';
import { dungMoiTruong } from './ho-tro.js';

let mt: Awaited<ReturnType<typeof dungMoiTruong>>;
let tk: Record<string, string>;
const goi = async (method: string, url: string, token?: string, payload?: unknown) => {
  const r = await mt.app.inject({ method: method as 'GET', url, payload: payload as object, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: r.statusCode, body: r.headers['content-type']?.toString().includes('json') ? JSON.parse(r.body) : r.body, headers: r.headers };
};

beforeAll(async () => {
  mt = await dungMoiTruong();
  tk = {
    xa: await mt.token('dv', ['duyet_noi_dung']),
    ngaSau: await mt.token('cb-ns', ['can_bo_ap'], { ap_ma: 'nga-sau' }),
    tanHung: await mt.token('cb-th', ['can_bo_ap'], { ap_ma: 'tan-hung' }),
  };
});
afterAll(async () => { await mt.app.close(); await mt.pool.end(); });

describe('bộ dữ liệu mẫu', () => {
  it('nạp một lần, lần hai không nạp lại', async () => {
    expect(await napDuLieuMau(mt.pool)).toMatch(/Đã nạp 9 ấp/);
    expect(await napDuLieuMau(mt.pool)).toMatch(/đã có/);
  });

  it('hồ sơ ấp Ngã Sáu công khai có giới thiệu và tọa độ', async () => {
    const r = await goi('GET', '/api/v1/ap/nga-sau');
    expect(r.body.gioi_thieu).toContain('sáu dòng kênh');
    expect(r.body.vi_do).toBeTypeOf('number');
  });

  it('bản đồ trả GeoJSON, chỉ điểm đã duyệt, ẩn liên hệ chưa đồng ý', async () => {
    const r = await goi('GET', '/api/v1/diem?ap=nga-sau');
    expect(r.headers['content-type']).toContain('application/geo+json');
    expect(r.body.type).toBe('FeatureCollection');
    const ten = r.body.features.map((f: { properties: { ten: string } }) => f.properties.ten);
    expect(ten).toContain('Chợ Ngã Sáu');
    expect(ten).not.toContain('Điểm dừng chân miệt vườn Cái Muồng'); // đang chờ duyệt
    const vuon = r.body.features.find((f: { properties: { ten: string } }) => f.properties.ten.startsWith('Vườn trái cây'));
    expect(vuon.properties.lien_he).toBeNull();
    const [kinh, vi] = vuon.geometry.coordinates;
    expect(kinh).toBeGreaterThan(105); expect(vi).toBeLessThan(11);
    const hop = await goi('GET', '/api/v1/diem?bbox=105.80,9.92,105.81,9.94');
    expect(hop.body.features.length).toBeGreaterThan(0);
    expect((await goi('GET', '/api/v1/diem?bbox=100,1,100.1,1.1')).body.features).toHaveLength(0);
  });

  it('sách lật trang công khai đủ trang; sách chờ duyệt thì không', async () => {
    const ds = await goi('GET', '/api/v1/noi-dung?ap=nga-sau&loai=sach');
    const sach = ds.body.find((n: { tieu_de: string }) => n.tieu_de.startsWith('Ngã Sáu'));
    expect(sach.so_trang).toBe(10);
    expect((await goi('GET', `/api/v1/noi-dung/${sach.id}/trang`)).body[2].tieu_de).toBe('Sáu dòng kênh');
    expect(ds.body.map((n: { tieu_de: string }) => n.tieu_de)).not.toContain('Sản phẩm đặc trưng xã Châu Thành');
  });

  it('sản phẩm OCOP lọc theo hạng sao', async () => {
    const ocop = await goi('GET', '/api/v1/san-pham?ocop=true');
    expect(ocop.body.every((s: { hang_sao: number | null }) => s.hang_sao !== null)).toBe(true);
    expect((await goi('GET', '/api/v1/san-pham?ap=nga-sau')).body.length).toBe(4);
  });

  it('ảnh mẫu phục vụ an toàn, chặn đường dẫn lạ', async () => {
    const r = await goi('GET', '/api/v1/anh-mau/cho-nga-sau.svg');
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toContain('image/svg+xml');
    expect(r.headers['content-security-policy']).toContain('sandbox');
    expect((await goi('GET', '/api/v1/anh-mau/..%2Fdu-lieu-mau.json')).status).toBe(400);
    expect((await goi('GET', '/api/v1/anh-mau/khong-co.svg')).status).toBe(404);
  });

  it('tổng quan: cấp xã thấy 9 ấp và hàng chờ; cấp ấp chỉ thấy ấp mình', async () => {
    const xa = await goi('GET', '/api/v1/quan-tri/tong-quan', tk.xa);
    expect(xa.body.ap).toHaveLength(9);
    expect(xa.body.tong.cho_duyet).toBe(4);
    const ns = xa.body.ap.find((a: { ma: string }) => a.ma === 'nga-sau');
    expect(ns).toMatchObject({ cho_duyet: 3, tra_lai: 1, nhap: 1 });
    const ap = await goi('GET', '/api/v1/quan-tri/tong-quan', tk.ngaSau);
    expect(ap.body.ap).toHaveLength(1);
    expect(ap.body.tong).toBeNull();
  });

  it('hàng chờ gộp nội dung, điểm, sản phẩm', async () => {
    const hc = await goi('GET', '/api/v1/quan-tri/hang-cho', tk.xa);
    expect(new Set(hc.body.map((h: { kieu: string }) => h.kieu))).toEqual(new Set(['noi_dung', 'diem', 'san_pham']));
  });

  it('cán bộ ấp khác không xem được điểm của ấp Ngã Sáu', async () => {
    const ds = await goi('GET', '/api/v1/quan-tri/diem', tk.tanHung);
    expect(ds.body.muc.every((d: { ap_ma: string }) => d.ap_ma === 'tan-hung')).toBe(true);
    const id = (await goi('GET', '/api/v1/quan-tri/diem', tk.ngaSau)).body.muc[0].id;
    expect((await goi('GET', `/api/v1/quan-tri/diem/${id}`, tk.tanHung)).status).toBe(403);
  });

  it('duyệt điểm chờ duyệt thì hiện trên bản đồ; sửa trang sách cần đúng trạng thái', async () => {
    const hc = (await goi('GET', '/api/v1/quan-tri/hang-cho', tk.xa)).body;
    const d = hc.find((h: { kieu: string }) => h.kieu === 'diem');
    expect((await goi('POST', `/api/v1/quan-tri/diem/${d.id}/duyet`, tk.xa)).status).toBe(200);
    expect((await goi('GET', `/api/v1/diem/${d.id}`)).status).toBe(200);
    const sach = hc.find((h: { kieu: string; loai: string }) => h.kieu === 'noi_dung' && h.loai === 'sach');
    expect((await goi('PUT', `/api/v1/quan-tri/noi-dung/${sach.id}/trang`, tk.xa, [{ tieu_de: 'Bìa', noi_dung: 'x' }])).status).toBe(409);
  });

  it('cán bộ ấp tạo điểm mới, sản phẩm OCOP thiếu năm công nhận bị từ chối', async () => {
    const r = await goi('POST', '/api/v1/quan-tri/diem', tk.ngaSau, { loai: 'di_tich', ten: 'Miếu ông Tà', vi_do: 9.93, kinh_do: 105.8 });
    expect(r.status).toBe(201);
    expect(r.body.ap_ma).toBe('nga-sau');
    expect((await goi('POST', '/api/v1/quan-tri/san-pham', tk.ngaSau, { ten: 'Sản phẩm thử', chu_the: 'Hộ A', hang_sao: 4 })).status).toBe(400);
    expect((await goi('POST', '/api/v1/quan-tri/diem', tk.ngaSau, { loai: 'di_tich', ten: 'Ảnh ngoài', vi_do: 9.9, kinh_do: 105.8, anh_bia: 'https://x.test/a.jpg' })).status).toBe(400);
  });

  it('sản phẩm công khai không lộ điểm chưa đăng', async () => {
    const sp = (await goi('GET', '/api/v1/san-pham')).body as { id: number; diem_id: number | null }[];
    const coDiem = sp.find((s) => s.diem_id != null)!;
    expect(coDiem).toBeTruthy();
    await goi('POST', `/api/v1/quan-tri/diem/${coDiem.diem_id}/go`, tk.xa, { ly_do: 'Kiểm tra lại tên điểm' });
    const sau = (await goi('GET', `/api/v1/san-pham/${coDiem.id}`)).body;
    expect(sau.diem_id).toBeNull();
    expect(sau.diem_ten).toBeNull();
  });

  it('cán bộ ấp không gắn sản phẩm vào điểm của ấp khác; tên toàn khoảng trắng bị từ chối', async () => {
    const diemNs = (await goi('GET', '/api/v1/quan-tri/diem', tk.ngaSau)).body.muc[0];
    const r = await goi('POST', '/api/v1/quan-tri/san-pham', tk.tanHung, { ten: 'Thử', chu_the: 'Hộ B', diem_id: diemNs.id });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).not.toContain(diemNs.ten);
    expect((await goi('POST', '/api/v1/quan-tri/san-pham', tk.tanHung, { ten: 'Thử', chu_the: 'Hộ B', diem_id: 999999 })).body.thong_bao).toBe(r.body.thong_bao);
    expect((await goi('POST', '/api/v1/quan-tri/diem', tk.ngaSau, { loai: 'di_tich', ten: '     ', vi_do: 9.9, kinh_do: 105.8 })).status).toBe(400);
  });

  it('xóa dữ liệu mẫu chỉ xóa bản ghi mẫu', async () => {
    expect(await xoaDuLieuMau(mt.pool)).toMatch(/Đã xóa 11 nội dung, 9 điểm, 5 sản phẩm/);
    const con = (await goi('GET', '/api/v1/quan-tri/diem', tk.xa)).body.muc;
    expect(con.map((d: { ten: string }) => d.ten)).toEqual(['Miếu ông Tà']);
    expect((await goi('GET', '/api/v1/ap')).body.map((a: { ma: string }) => a.ma)).toEqual(['nga-sau', 'tan-hung']); // còn dữ liệu thật hoặc tài khoản thật gắn với ấp thì giữ
  });
});

describe('xóa dữ liệu mẫu trên hệ thống mới', () => {
  let mt2: Awaited<ReturnType<typeof dungMoiTruong>>;
  beforeAll(async () => { mt2 = await dungMoiTruong(); });
  afterAll(async () => { await mt2.app.close(); await mt2.pool.end(); });

  it('nạp rồi xóa ngay được, xóa hết 9 ấp mẫu; nạp lại được; bản ghi mẫu đã được người thật sửa thì giữ', async () => {
    await napDuLieuMau(mt2.pool);
    expect(await xoaDuLieuMau(mt2.pool)).toMatch(/9 ấp mẫu/);
    expect(await napDuLieuMau(mt2.pool)).toMatch(/Đã nạp 9 ấp/);
    const xa = await mt2.token('dv2', ['duyet_noi_dung']);
    const ds = await mt2.app.inject({ method: 'GET', url: '/api/v1/quan-tri/noi-dung?trang_thai=nhap', headers: { authorization: `Bearer ${xa}` } });
    const nhap = JSON.parse(ds.body).muc[0];
    const sua = await mt2.app.inject({ method: 'PUT', url: `/api/v1/quan-tri/noi-dung/${nhap.id}`, headers: { authorization: `Bearer ${xa}` },
      payload: { loai: nhap.loai, tieu_de: nhap.tieu_de, tom_tat: nhap.tom_tat, than_bai: 'Đã biên tập thật', ap_id: nhap.ap_id,
        lich_dang: null, lich_go: null, ngon_ngu: 'vi', ai_ho_tro: false, anh_bia: null, nguon: nhap.nguon } });
    expect(sua.statusCode).toBe(200);
    expect(JSON.parse(sua.body).du_lieu_mau).toBe(false);
    // Tài khoản mẫu được gắn lại ấp sau khi nạp lại.
    const tk = (await mt2.pool.query(`SELECT count(*)::int AS n FROM nguoi_dung WHERE id LIKE 'du-lieu-mau:%' AND ap_id IS NOT NULL`)).rows[0];
    expect(tk.n).toBeGreaterThan(0);
    // Sửa trang của một sách mẫu cũng biến sách thành dữ liệu thật.
    const sach = (await mt2.pool.query(`SELECT id FROM noi_dung WHERE loai = 'sach' AND du_lieu_mau AND trang_thai = 'da_duyet' LIMIT 1`)).rows[0];
    await mt2.pool.query(`UPDATE noi_dung SET trang_thai = 'go' WHERE id = $1`, [sach.id]);
    const tr = await mt2.app.inject({ method: 'PUT', url: `/api/v1/quan-tri/noi-dung/${sach.id}/trang`, headers: { authorization: `Bearer ${xa}` },
      payload: [{ tieu_de: 'Bìa', noi_dung: 'Biên tập thật', anh: null, chu_thich: '' }] });
    expect(tr.statusCode).toBe(200);
    expect(await xoaDuLieuMau(mt2.pool)).toMatch(/Đã xóa 9 nội dung/);
    expect((await mt2.pool.query('SELECT count(*)::int AS n FROM sach_trang WHERE noi_dung_id = $1', [sach.id])).rows[0].n).toBe(1);
  });
});
