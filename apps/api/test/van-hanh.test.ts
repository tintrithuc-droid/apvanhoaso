import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { napDuLieuMau } from '../src/du-lieu-mau.js';
import { oCsv } from '../src/routes/van-hanh.js';
import { chuanHoaMa, taoMaKichHoat } from '../src/routes/may-tram.js';
import { dungMoiTruong, TEN_MIEN_GOC } from './ho-tro.js';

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

let apNgaSau = 0;
beforeAll(async () => {
  mt = await dungMoiTruong();
  await napDuLieuMau(mt.db);
  tk.xa = await mt.token('ct-xa', ['quan_tri_xa']);
  tk.duyet = await mt.token('ct-duyet', ['duyet_noi_dung']);
  tk.kt = await mt.token('ct-kt', ['ky_thuat']);
  tk.ap = await mt.token('ct-ap', ['can_bo_ap'], { ap_ma: 'nga-sau' });
  tk.chuThe = await mt.token('ct-chu-the', ['chu_the_ocop']);
  tk.chuThe2 = await mt.token('ct-chu-the-2', ['chu_the_ocop']);
  for (const t of Object.values(tk)) await goi(CT, 'GET', '/api/v1/quan-tri/toi', t);
  apNgaSau = (await goi(CT, 'GET', '/api/v1/ap/nga-sau')).body.id;
});
afterAll(async () => { await mt.app.close(); await mt.pool.end(); });

describe('mã kích hoạt', () => {
  it('8 ký tự dễ đọc, chuẩn hóa khi gõ thường hoặc thiếu gạch', () => {
    const m = taoMaKichHoat();
    expect(m).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
    expect(chuanHoaMa(m.toLowerCase().replace('-', ' '))).toBe(m);
  });
});

describe('màn hình tại ấp: kích hoạt, đồng bộ, lệnh từ xa', () => {
  let khoa = '';
  let mhId = 0;

  it('quản trị thêm màn hình, màn hình kích hoạt một lần', async () => {
    expect((await goi(CT, 'POST', '/api/v1/quan-tri/man-hinh', tk.ap, { ten: 'Ngã Sáu', ap_id: apNgaSau })).status).toBe(403);
    const r = await goi(CT, 'POST', '/api/v1/quan-tri/man-hinh', tk.kt, { ten: 'Nhà văn hóa ấp Ngã Sáu', ap_id: apNgaSau });
    expect(r.status).toBe(201);
    mhId = r.body.id;
    // Mã của Châu Thành không dùng được ở Vị Thanh.
    expect((await goi(VT, 'POST', '/api/v1/may-tram/kich-hoat', undefined, { ma_kich_hoat: r.body.ma_kich_hoat })).status).toBe(400);
    const kh = await goi(CT, 'POST', '/api/v1/may-tram/kich-hoat', undefined, { ma_kich_hoat: r.body.ma_kich_hoat.toLowerCase(), thiet_bi: { model: 'TV 55' } });
    expect(kh.status).toBe(200);
    expect(kh.body.khoa).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(kh.body.cau_hinh.nhan_biet.nguon).toBe('radar');
    khoa = `May-Tram ${kh.body.khoa}`;
    expect((await goi(CT, 'POST', '/api/v1/may-tram/kich-hoat', undefined, { ma_kich_hoat: r.body.ma_kich_hoat })).status).toBe(400);
  });

  it('đồng bộ chỉ nội dung đã đăng của ấp mình và của xã; khóa sai hoặc khác xã bị từ chối', async () => {
    expect((await goi(CT, 'GET', '/api/v1/may-tram/dong-bo')).status).toBe(401);
    expect((await goi(VT, 'GET', '/api/v1/may-tram/dong-bo', khoa)).status).toBe(401);
    const r = await goi(CT, 'GET', '/api/v1/may-tram/dong-bo', khoa);
    expect(r.status).toBe(200);
    expect(r.body.ap).toHaveLength(9);
    expect(r.body.noi_dung.length).toBeGreaterThan(0);
    expect(r.body.noi_dung.every((n: { ap_id: number | null }) => n.ap_id === null || n.ap_id === apNgaSau)).toBe(true);
    expect(r.body.con_lai.noi_dung.sort()).toEqual(r.body.noi_dung.map((n: { id: string }) => Number(n.id)).sort());
    expect(r.body.giao_dien).toBe('A');
    // Lần sau theo mốc: không có gì mới.
    const sau = await goi(CT, 'GET', `/api/v1/may-tram/dong-bo?tu=${encodeURIComponent(new Date(Date.now() + 60_000).toISOString())}`, khoa);
    expect(sau.body.noi_dung).toEqual([]);
    expect(sau.body.con_lai.noi_dung.length).toBe(r.body.con_lai.noi_dung.length);
  });

  it('màn hình giả lập (môi trường thử radar): không cần khóa, chỉ nội dung công khai, không ghi gì', async () => {
    const r = await goi(CT, 'GET', `/api/v1/may-tram/gia-lap?ap_id=${apNgaSau}`);
    expect(r.status).toBe(200);
    expect(r.body.man_hinh).toEqual({ id: 0, ten: 'Màn hình giả lập', ap_id: apNgaSau });
    expect(r.body.noi_dung.length).toBeGreaterThan(0);
    expect(r.body.noi_dung.every((n: { ap_id: number | null }) => n.ap_id === null || n.ap_id === apNgaSau)).toBe(true);
    const bay = Date.now();
    expect(r.body.noi_dung.every((n: { lich_dang: string | null; lich_go: string | null }) =>
      (!n.lich_dang || Date.parse(n.lich_dang) <= bay) && (!n.lich_go || Date.parse(n.lich_go) > bay))).toBe(true);
    expect(r.body.cau_hinh.nhan_biet.nguon).toBe('radar');
    // Không chỉ định ấp: lấy ấp đầu danh sách. Khác xã thì ra dữ liệu xã đó.
    expect((await goi(CT, 'GET', '/api/v1/may-tram/gia-lap')).body.man_hinh.ap_id).toBeGreaterThan(0);
    expect((await goi(CT, 'GET', '/api/v1/may-tram/gia-lap?ap_id=abc')).status).toBe(400);
    const vt = await goi(VT, 'GET', '/api/v1/may-tram/gia-lap');
    expect(vt.status).toBe(200);
    expect(vt.body.don_vi.ma).not.toBe(r.body.don_vi.ma);
  });

  it('lệnh từ xa: gửi, màn hình nhận khi báo tình trạng, báo kết quả', async () => {
    const l = await goi(CT, 'POST', `/api/v1/quan-tri/man-hinh/${mhId}/lenh`, tk.kt, { lenh: 'khoi_dong_lai' });
    expect(l.status).toBe(201);
    const bt = await goi(CT, 'POST', '/api/v1/may-tram/bao-tinh-trang', khoa, { phien_ban_ung_dung: '1.0.0', man_hinh_bat: true, cam_bien: { nguon: 'radar', ket_noi: true } });
    expect(bt.body.lenh).toEqual([expect.objectContaining({ lenh: 'khoi_dong_lai' })]);
    expect((await goi(CT, 'POST', '/api/v1/may-tram/bao-tinh-trang', khoa, {})).body.lenh).toEqual([]);
    expect((await goi(CT, 'POST', `/api/v1/may-tram/lenh/${bt.body.lenh[0].id}/ket-qua`, khoa, { thanh_cong: true })).status).toBe(200);
    const ds = await goi(CT, 'GET', `/api/v1/quan-tri/man-hinh/${mhId}/lenh`, tk.kt);
    expect(ds.body[0]).toMatchObject({ lenh: 'khoi_dong_lai', trang_thai: 'xong' });
    const mh = (await goi(CT, 'GET', '/api/v1/quan-tri/man-hinh', tk.xa)).body.find((m: { id: string }) => Number(m.id) === mhId);
    expect(mh).toMatchObject({ ket_noi: 'truc_tuyen', tinh_trang: { phien_ban_ung_dung: '1.0.0' } });
    // Cán bộ ấp xem được màn hình của ấp mình.
    expect((await goi(CT, 'GET', '/api/v1/quan-tri/man-hinh', tk.ap)).body).toHaveLength(1);
  });

  it('cấu hình nhận biết người đến, cấp lại mã làm khóa cũ hết hiệu lực', async () => {
    const s = await goi(CT, 'PUT', `/api/v1/quan-tri/man-hinh/${mhId}`, tk.kt, { cau_hinh: { nhan_biet: { khoang_cach_m: 2 }, gio_tat: '22:00' } });
    expect(s.body.cau_hinh).toMatchObject({ nhan_biet: { nguon: 'radar', khoang_cach_m: 2 }, gio_tat: '22:00' });
    expect((await goi(CT, 'PUT', `/api/v1/quan-tri/man-hinh/${mhId}`, tk.kt, { cau_hinh: { gio_tat: '25:00' } })).status).toBe(400);
    const m = await goi(CT, 'POST', `/api/v1/quan-tri/man-hinh/${mhId}/ma-kich-hoat`, tk.kt);
    expect(m.body.ma_kich_hoat).toBeTruthy();
    expect((await goi(CT, 'GET', '/api/v1/may-tram/dong-bo', khoa)).status).toBe(401);
    const kh = await goi(CT, 'POST', '/api/v1/may-tram/kich-hoat', undefined, { ma_kich_hoat: m.body.ma_kich_hoat });
    khoa = `May-Tram ${kh.body.khoa}`;
    expect((await goi(CT, 'GET', '/api/v1/may-tram/dong-bo', khoa)).body.cau_hinh.nhan_biet.khoang_cach_m).toBe(2);
  });

  it('kết nối radar qua cổng serial trên bo: lưu, màn hình nhận, chặn giá trị sai, báo mô tả cổng', async () => {
    const nb = { cong: '/dev/ttyS3', baud: 9600, giao_thuc: 'mau_hex', lenh_hoi_hex: 'F0', chu_ky_hoi_ms: 1000, mau_co_hex: 'F0 01|AA 01', mau_khong_hex: 'F0 00' };
    const s = await goi(CT, 'PUT', `/api/v1/quan-tri/man-hinh/${mhId}`, tk.kt, { cau_hinh: { nhan_biet: nb } });
    expect(s.status).toBe(200);
    expect(s.body.cau_hinh.nhan_biet).toMatchObject({ nguon: 'radar', ...nb });
    expect((await goi(CT, 'GET', '/api/v1/may-tram/dong-bo', khoa)).body.cau_hinh.nhan_biet).toMatchObject(nb);
    for (const sai of [{ cong: '/etc/passwd' }, { baud: 1234 }, { lenh_hoi_hex: 'XYZ' }, { giao_thuc: 'khac' }, { mau_co_hex: '<script>' }, { lenh_hoi_hex: 'F' }, { cong: '/dev/ttyFIQ0' }, { mau_khong_hex: 'F0 0' }]) {
      expect((await goi(CT, 'PUT', `/api/v1/quan-tri/man-hinh/${mhId}`, tk.kt, { cau_hinh: { nhan_biet: sai } })).status).toBe(400);
    }
    const bt = await goi(CT, 'POST', '/api/v1/may-tram/bao-tinh-trang', khoa, { cam_bien: { nguon: 'radar', ket_noi: true, mo_ta: 'ttyS3 · 9600 · mau_hex' } });
    expect(bt.status).toBe(200);
    const ds = await goi(CT, 'GET', '/api/v1/quan-tri/man-hinh', tk.kt);
    expect(ds.body.find((m: { id: number }) => m.id === mhId).tinh_trang.cam_bien.mo_ta).toBe('ttyS3 · 9600 · mau_hex');
  });

  it('giao diện: đổi cả xã và riêng một ấp, màn hình nhận đúng', async () => {
    expect((await goi(CT, 'PUT', '/api/v1/quan-tri/giao-dien', tk.duyet, { xa: 'B' })).status).toBe(403);
    expect((await goi(CT, 'PUT', '/api/v1/quan-tri/giao-dien', tk.xa, { xa: 'B' })).status).toBe(200);
    expect((await goi(CT, 'GET', '/api/v1/cau-hinh')).body.don_vi.giao_dien).toBe('B');
    expect((await goi(VT, 'GET', '/api/v1/cau-hinh')).body.don_vi.giao_dien).toBe('A');
    expect((await goi(CT, 'GET', '/api/v1/may-tram/dong-bo', khoa)).body.giao_dien).toBe('B');
    await goi(CT, 'PUT', '/api/v1/quan-tri/giao-dien', tk.xa, { ap: [{ id: apNgaSau, giao_dien: 'C' }] });
    expect((await goi(CT, 'GET', '/api/v1/may-tram/dong-bo', khoa)).body.giao_dien).toBe('C');
    const gd = await goi(CT, 'GET', '/api/v1/quan-tri/giao-dien', tk.xa);
    expect(gd.body.xa).toBe('B');
    await goi(CT, 'PUT', '/api/v1/quan-tri/giao-dien', tk.xa, { xa: 'A', ap: [{ id: apNgaSau, giao_dien: null }] });
  });

  it('lịch phát: kiểm tra giờ và phạm vi ấp, màn hình nhận lịch', async () => {
    const nd = (await goi(CT, 'GET', '/api/v1/noi-dung?ap=nga-sau&so_luong=3')).body;
    const ids = nd.map((n: { id: string }) => Number(n.id));
    expect((await goi(CT, 'POST', '/api/v1/quan-tri/lich-phat', tk.duyet, { ten: 'Sai giờ', noi_dung_ids: ids, gio_bat_dau: '10:00', gio_ket_thuc: '09:00' })).status).toBe(400);
    expect((await goi(CT, 'POST', '/api/v1/quan-tri/lich-phat', tk.duyet, { ten: 'Không có', noi_dung_ids: [999999] })).status).toBe(400);
    const r = await goi(CT, 'POST', '/api/v1/quan-tri/lich-phat', tk.duyet, { ten: 'Buổi sáng', ap_id: apNgaSau, noi_dung_ids: ids, gio_bat_dau: '06:00', gio_ket_thuc: '09:00', ngay_trong_tuan: [1, 3, 5] });
    expect(r.status).toBe(201);
    expect(r.body.noi_dung).toHaveLength(ids.length);
    const ds = (await goi(CT, 'GET', '/api/v1/may-tram/dong-bo', khoa)).body.lich_phat;
    expect(ds).toEqual([expect.objectContaining({ ten: 'Buổi sáng', gio_bat_dau: '06:00', ngay_trong_tuan: [1, 3, 5] })]);
    expect((await goi(CT, 'PUT', `/api/v1/quan-tri/lich-phat/${r.body.id}`, tk.duyet, { bat: false })).body.bat).toBe(false);
    expect((await goi(CT, 'GET', '/api/v1/may-tram/dong-bo', khoa)).body.lich_phat).toEqual([]);
    expect((await goi(CT, 'DELETE', `/api/v1/quan-tri/lich-phat/${r.body.id}`, tk.duyet)).status).toBe(204);
  });

  it('thống kê: màn hình và điện thoại cộng dồn theo ngày, cán bộ ấp chỉ xem ấp mình', async () => {
    const homNay = new Date().toISOString().slice(0, 10);
    await goi(CT, 'POST', '/api/v1/may-tram/thong-ke', khoa, { muc: [{ ngay: homNay, loai: 'co_nguoi_den', so_luong: 7 }, { ngay: homNay, loai: 'luot_cham', so_luong: 3 }, { ngay: '2000-01-01', loai: 'luot_cham', so_luong: 99 }] });
    await goi(CT, 'POST', '/api/v1/may-tram/thong-ke', khoa, { muc: [{ ngay: homNay, loai: 'co_nguoi_den', so_luong: 2 }] });
    expect((await goi(CT, 'POST', '/api/v1/thong-ke/su-kien', undefined, { loai: 'mo_trang', ap: 'nga-sau' })).status).toBe(204);
    expect((await goi(CT, 'POST', '/api/v1/thong-ke/su-kien', undefined, { loai: 'co_nguoi_den' })).status).toBe(400);
    const tk1 = await goi(CT, 'GET', '/api/v1/quan-tri/thong-ke', tk.xa);
    const so = (loai: string) => tk1.body.tong.filter((t: { loai: string }) => t.loai === loai).reduce((a: number, t: { so: number }) => a + t.so, 0);
    expect(so('co_nguoi_den')).toBe(9);
    expect(so('luot_cham')).toBe(3);
    expect(so('mo_trang')).toBe(1);
    const ap = await goi(CT, 'GET', '/api/v1/quan-tri/thong-ke?ap_id=999', tk.ap);
    expect(ap.body.ap_id).toBe(apNgaSau);
    // Vị Thanh không thấy số của Châu Thành.
    const tkVt = await mt.token('vt-xa', ['quan_tri_xa'], { realm: 'apvhs-vi-thanh' });
    expect((await goi(VT, 'GET', '/api/v1/quan-tri/thong-ke', tkVt)).body.tong).toEqual([]);
  });

  it('vô hiệu màn hình: khóa hết hiệu lực', async () => {
    expect((await goi(CT, 'POST', `/api/v1/quan-tri/man-hinh/${mhId}/vo-hieu`, tk.xa)).status).toBe(200);
    expect((await goi(CT, 'GET', '/api/v1/may-tram/dong-bo', khoa)).status).toBe(401);
    expect((await goi(CT, 'POST', `/api/v1/quan-tri/man-hinh/${mhId}/lenh`, tk.kt, { lenh: 'bat_man_hinh' })).status).toBe(409);
  });
});

describe('bản đồ và OCOP', () => {
  it('mã QR: SVG trỏ /d/<mã>, quét thì chuyển trang và đếm lượt', async () => {
    const diem = (await goi(CT, 'GET', '/api/v1/diem')).body.features[0];
    const qr = await goi(CT, 'GET', `/api/v1/quan-tri/qr/diem/${diem.id}`, tk.duyet);
    expect(qr.status).toBe(200);
    expect(qr.headers['x-duong-dan']).toBe(`https://${CT}/d/d${diem.id}`);
    expect(String(qr.body)).toContain('<svg');
    const q = await goi(CT, 'GET', `/api/v1/qr/d${diem.id}`);
    expect(q.status).toBe(302);
    expect(q.headers.location).toBe(`/diem/${diem.id}?qr=1`);
    expect((await goi(CT, 'GET', '/api/v1/qr/d999999')).headers.location).toBe('/?qr=1');
    expect((await goi(CT, 'GET', '/api/v1/qr/anga-sau')).headers.location).toBe('/ap/nga-sau?qr=1');
    const t = await goi(CT, 'GET', '/api/v1/quan-tri/thong-ke', tk.xa);
    expect(t.body.tong.find((x: { loai: string }) => x.loai === 'quet_qr').so).toBe(2);
  });

  it('tuyến tham quan: chỉ tuyến công khai hiện ra ngoài', async () => {
    const ds = (await goi(CT, 'GET', '/api/v1/diem')).body.features.slice(0, 3).map((f: { id: string }) => Number(f.id));
    expect((await goi(CT, 'POST', '/api/v1/quan-tri/tuyen', tk.duyet, { ten: 'Thiếu', ds_diem: [ds[0], 999999] })).status).toBe(400);
    const r = await goi(CT, 'POST', '/api/v1/quan-tri/tuyen', tk.duyet, { ten: 'Về miền sông nước', ds_diem: ds, thoi_luong: 'Nửa ngày' });
    expect(r.status).toBe(201);
    expect(r.body.diem.map((d: { id: string }) => Number(d.id))).toEqual(ds);
    expect((await goi(CT, 'GET', '/api/v1/tuyen')).body).toEqual([]);
    await goi(CT, 'PUT', `/api/v1/quan-tri/tuyen/${r.body.id}`, tk.duyet, { cong_khai: true });
    const cong = (await goi(CT, 'GET', '/api/v1/tuyen')).body;
    expect(cong).toHaveLength(1);
    expect(cong[0].diem).toHaveLength(3);
    expect((await goi(VT, 'GET', '/api/v1/tuyen')).body).toEqual([]);
  });

  it('chủ thể OCOP: chỉ gửi đề nghị cho mục của mình, người duyệt áp dụng hoặc từ chối', async () => {
    const sp = (await goi(CT, 'GET', '/api/v1/san-pham')).body[0];
    const nguoiChuThe = (await goi(CT, 'GET', '/api/v1/quan-tri/nguoi-dung?vai_tro=chu_the_ocop', tk.xa)).body;
    expect(nguoiChuThe.map((n: { id: string }) => n.id).sort()).toEqual(['ct-chu-the', 'ct-chu-the-2']);
    expect((await goi(CT, 'PUT', `/api/v1/quan-tri/san-pham/${sp.id}/chu-so-huu`, tk.xa, { chu_so_huu: 'ct-ap' })).status).toBe(400);
    expect((await goi(CT, 'PUT', `/api/v1/quan-tri/san-pham/${sp.id}/chu-so-huu`, tk.xa, { chu_so_huu: 'ct-chu-the' })).status).toBe(200);
    const spSau = await goi(CT, 'GET', `/api/v1/quan-tri/san-pham/${sp.id}`, tk.xa);
    expect(spSau.body.chu_so_huu).toBe('ct-chu-the');
    expect(typeof spSau.body.chu_so_huu_ten).toBe('string');
    const cuaToi = await goi(CT, 'GET', '/api/v1/quan-tri/cua-toi', tk.chuThe);
    expect(cuaToi.body.san_pham.map((x: { id: string }) => x.id)).toEqual([sp.id]);
    // Không phải của mình / sửa trường không được phép.
    expect((await goi(CT, 'POST', '/api/v1/quan-tri/de-nghi', tk.chuThe2, { doi_tuong: 'san_pham', id: Number(sp.id), du_lieu_moi: { gia_tham_khao: '1đ' } })).status).toBe(403);
    expect((await goi(CT, 'POST', '/api/v1/quan-tri/de-nghi', tk.chuThe, { doi_tuong: 'san_pham', id: Number(sp.id), du_lieu_moi: { ten: 'Đổi tên' } })).status).toBe(400);
    const dn = await goi(CT, 'POST', '/api/v1/quan-tri/de-nghi', tk.chuThe, { doi_tuong: 'san_pham', id: Number(sp.id), du_lieu_moi: { gia_tham_khao: '120.000 đ/kg', mua_vu: 'Tháng 5 – 8' }, ghi_chu: 'Giá mới vụ này' });
    expect(dn.status).toBe(201);
    expect((await goi(CT, 'POST', '/api/v1/quan-tri/de-nghi', tk.chuThe, { doi_tuong: 'san_pham', id: Number(sp.id), du_lieu_moi: { mua_vu: 'x' } })).status).toBe(409);
    const ds = (await goi(CT, 'GET', '/api/v1/quan-tri/de-nghi?trang_thai=cho_duyet', tk.duyet)).body;
    expect(ds[0]).toMatchObject({ ten: sp.ten, du_lieu_moi: { gia_tham_khao: '120.000 đ/kg' } });
    expect((await goi(CT, 'POST', `/api/v1/quan-tri/de-nghi/${dn.body.id}/xu-ly`, tk.duyet, { dong_y: false })).status).toBe(400);
    expect((await goi(CT, 'POST', `/api/v1/quan-tri/de-nghi/${dn.body.id}/xu-ly`, tk.duyet, { dong_y: true })).body.trang_thai).toBe('da_ap_dung');
    const moi = (await goi(CT, 'GET', `/api/v1/san-pham/${sp.id}`)).body;
    expect(moi).toMatchObject({ gia_tham_khao: '120.000 đ/kg', mua_vu: 'Tháng 5 – 8' });
    expect((await goi(CT, 'GET', '/api/v1/quan-tri/de-nghi', tk.chuThe2)).body).toEqual([]);
  });

  it('xuất dữ liệu: CSV có BOM, chặn công thức; GeoJSON đúng tọa độ', async () => {
    expect(oCsv('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    const c = await goi(CT, 'GET', '/api/v1/quan-tri/xuat/san-pham.csv', tk.duyet);
    expect(c.status).toBe(200);
    expect(String(c.body).charCodeAt(0)).toBe(0xfeff);
    expect(c.headers['content-disposition']).toContain('chau-thanh-san-pham.csv');
    const g = await goi(CT, 'GET', '/api/v1/quan-tri/xuat/diem.geojson', tk.duyet);
    expect(g.body.features[0].geometry.coordinates[0]).toBeGreaterThan(100);
    expect((await goi(CT, 'GET', '/api/v1/quan-tri/xuat/noi-dung.csv', tk.ap)).status).toBe(403);
  });
});
