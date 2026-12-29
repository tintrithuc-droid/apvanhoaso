import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { napDuLieuMau } from '../src/du-lieu-mau.js';
import { dungMoiTruong, TEN_MIEN_GOC } from './ho-tro.js';

/** Nâng cấp tương tác: sự kiện "Tuần này ở ấp", mã QR mang về, cấu hình 5 tầng, nhật ký cảm biến, khung giờ họp. */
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
const sauGio = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

let apNgaSau = 0;
beforeAll(async () => {
  mt = await dungMoiTruong();
  await napDuLieuMau(mt.db);
  tk.xa = await mt.token('tt-xa', ['quan_tri_xa']);
  tk.duyet = await mt.token('tt-duyet', ['duyet_noi_dung']);
  tk.kt = await mt.token('tt-kt', ['ky_thuat']);
  tk.ap = await mt.token('tt-ap', ['can_bo_ap'], { ap_ma: 'nga-sau' });
  for (const t of Object.values(tk)) await goi(CT, 'GET', '/api/v1/quan-tri/toi', t);
  apNgaSau = (await goi(CT, 'GET', '/api/v1/ap/nga-sau')).body.id;
});
afterAll(async () => { await mt.app.close(); await mt.pool.end(); });

async function dangSuKien(tieuDe: string, batDau: string, ketThuc: string | null) {
  const t = await goi(CT, 'POST', '/api/v1/quan-tri/noi-dung', tk.ap, { loai: 'su_kien', tieu_de: tieuDe, tom_tat: 'Mời bà con tham dự', bat_dau: batDau, ket_thuc: ketThuc, dia_diem: 'Nhà văn hóa ấp Ngã Sáu' });
  expect(t.status).toBe(201);
  await goi(CT, 'POST', `/api/v1/quan-tri/noi-dung/${t.body.id}/gui-duyet`, tk.ap);
  const d = await goi(CT, 'POST', `/api/v1/quan-tri/noi-dung/${t.body.id}/duyet`, tk.duyet);
  expect(d.body.trang_thai).toBe('da_duyet');
  return t.body.id as number;
}

describe('Sự kiện – Tuần này ở ấp', () => {
  it('sự kiện bắt buộc có giờ bắt đầu, kết thúc sau bắt đầu', async () => {
    expect((await goi(CT, 'POST', '/api/v1/quan-tri/noi-dung', tk.ap, { loai: 'su_kien', tieu_de: 'Họp ấp quý I' })).status).toBe(400);
    expect((await goi(CT, 'POST', '/api/v1/quan-tri/noi-dung', tk.ap, { loai: 'su_kien', tieu_de: 'Họp ấp quý I', bat_dau: sauGio(5), ket_thuc: sauGio(4) })).status).toBe(400);
  });

  it('loại khác không giữ giờ, địa điểm của sự kiện', async () => {
    const r = await goi(CT, 'POST', '/api/v1/quan-tri/noi-dung', tk.ap, { loai: 'tin', tieu_de: 'Tin thử nghiệm', bat_dau: sauGio(1), dia_diem: 'Đâu đó' });
    expect(r.status).toBe(201);
    expect(r.body.bat_dau).toBeNull();
    expect(r.body.dia_diem).toBe('');
  });

  it('trang công khai chỉ liệt kê sự kiện chưa qua, gần nhất trước; có giờ và địa điểm', async () => {
    await dangSuKien('Chi trả lương hưu tháng 1', sauGio(48), null);
    await dangSuKien('Họp ấp cuối năm', sauGio(2), sauGio(4));
    await dangSuKien('Tiêm chủng đã qua', sauGio(-30), sauGio(-26));
    const r = await goi(CT, 'GET', '/api/v1/noi-dung?loai=su_kien&ap=nga-sau');
    expect(r.status).toBe(200);
    const ten = r.body.map((n: { tieu_de: string }) => n.tieu_de);
    expect(ten).toEqual(['Họp ấp cuối năm', 'Chi trả lương hưu tháng 1']);
    expect(r.body[0].dia_diem).toBe('Nhà văn hóa ấp Ngã Sáu');
    expect(new Date(r.body[0].bat_dau).getTime()).toBeGreaterThan(Date.now());
    // Xã khác không thấy.
    expect((await goi(VT, 'GET', '/api/v1/noi-dung?loai=su_kien')).body).toEqual([]);
  });
});

describe('Màn hình: cấu hình 5 tầng, nhật ký cảm biến, khung giờ họp', () => {
  let khoa = '';
  let mhId = 0;
  it('kích hoạt, cấu hình mặc định có thang tương tác', async () => {
    const r = await goi(CT, 'POST', '/api/v1/quan-tri/man-hinh', tk.kt, { ten: 'Màn hình thử tương tác', ap_id: apNgaSau });
    mhId = r.body.id;
    const kh = await goi(CT, 'POST', '/api/v1/may-tram/kich-hoat', undefined, { ma_kich_hoat: r.body.ma_kich_hoat });
    khoa = `May-Tram ${kh.body.khoa}`;
    expect(kh.body.cau_hinh.tuong_tac).toMatchObject({ bat: true, vung_xa_m: 4, vung_gan_m: 1.2, o_yen_giay: 2, chao_cach_phut: 3, nhat_ky_thu: false });
  });

  it('sửa từng khóa tương tác, giữ khóa khác; vùng gần phải nhỏ hơn vùng xa', async () => {
    const r = await goi(CT, 'PUT', `/api/v1/quan-tri/man-hinh/${mhId}`, tk.kt, { cau_hinh: { tuong_tac: { vung_gan_m: 1.5 } } });
    expect(r.status).toBe(200);
    expect(r.body.cau_hinh.tuong_tac).toMatchObject({ vung_gan_m: 1.5, vung_xa_m: 4 });
    expect((await goi(CT, 'PUT', `/api/v1/quan-tri/man-hinh/${mhId}`, tk.kt, { cau_hinh: { tuong_tac: { vung_gan_m: 2.5, vung_xa_m: 2 } } })).status).toBe(400);
    expect((await goi(CT, 'PUT', `/api/v1/quan-tri/man-hinh/${mhId}`, tk.kt, { cau_hinh: { tuong_tac: { khong_co: 1 } } })).status).toBe(400);
  });

  it('nhật ký cảm biến chỉ ghi khi bật chế độ thử nghiệm; quản trị đọc phần mới theo id', async () => {
    const mau = [{ luc: new Date().toISOString(), su_kien: 'doc', tang: 1, khoang_cach_m: 2.4 }, { luc: new Date().toISOString(), su_kien: 'doi_tang', tang: 2, khoang_cach_m: 1.1 }];
    expect((await goi(CT, 'POST', '/api/v1/may-tram/nhat-ky-cam-bien', khoa, { su_kien: mau })).body.ghi).toBe(false);
    await goi(CT, 'PUT', `/api/v1/quan-tri/man-hinh/${mhId}`, tk.kt, { cau_hinh: { tuong_tac: { nhat_ky_thu: true } } });
    const g = await goi(CT, 'POST', '/api/v1/may-tram/nhat-ky-cam-bien', khoa, { su_kien: [...mau, { luc: '2001-01-01T00:00:00Z', su_kien: 'doc', tang: 0, khoang_cach_m: null }] });
    expect(g.body.ghi).toBe(true);
    expect((await goi(CT, 'POST', '/api/v1/may-tram/nhat-ky-cam-bien', khoa, { su_kien: [{ luc: new Date().toISOString(), su_kien: 'X; drop', tang: 1 }] })).status).toBe(400);
    expect((await goi(CT, 'GET', `/api/v1/quan-tri/man-hinh/${mhId}/nhat-ky-cam-bien`, tk.ap)).status).toBe(403);
    const ds = await goi(CT, 'GET', `/api/v1/quan-tri/man-hinh/${mhId}/nhat-ky-cam-bien`, tk.kt);
    expect(ds.body.bat).toBe(true);
    expect(ds.body.su_kien.map((s: { su_kien: string }) => s.su_kien)).toEqual(['doc', 'doi_tang']); // mốc năm 2001 bị bỏ
    const sau = await goi(CT, 'GET', `/api/v1/quan-tri/man-hinh/${mhId}/nhat-ky-cam-bien?sau=${ds.body.su_kien[1].id}`, tk.kt);
    expect(sau.body.su_kien).toEqual([]);
    // Xã khác không đọc được.
    const tkVt = await mt.token('vt-kt', ['ky_thuat'], { realm: 'apvhs-vi-thanh' });
    await goi(VT, 'GET', '/api/v1/quan-tri/toi', tkVt);
    expect((await goi(VT, 'GET', `/api/v1/quan-tri/man-hinh/${mhId}/nhat-ky-cam-bien`, tkVt)).status).toBe(404);
  });

  it('thống kê nhận lượt dừng lại và lưu mang về', async () => {
    const homNay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
    const r = await goi(CT, 'POST', '/api/v1/may-tram/thong-ke', khoa, { muc: [{ ngay: homNay, loai: 'dung_lai', so_luong: 4 }, { ngay: homNay, loai: 'luu_mang_ve', so_luong: 2 }] });
    expect(r.status).toBe(200);
  });

  it('lịch phát đánh dấu khung giờ họp, màn hình nhận được', async () => {
    const nd = (await goi(CT, 'GET', '/api/v1/noi-dung?ap=nga-sau&loai=tin')).body[0].id;
    const l = await goi(CT, 'POST', '/api/v1/quan-tri/lich-phat', tk.duyet, { ten: 'Họp ấp tối thứ Bảy', noi_dung_ids: [nd], gio_bat_dau: '19:00', gio_ket_thuc: '21:00', ngay_trong_tuan: [6], khung_hop: true });
    expect(l.status).toBe(201);
    expect(l.body.khung_hop).toBe(true);
    const db = await goi(CT, 'GET', '/api/v1/may-tram/dong-bo', khoa);
    expect(db.body.lich_phat.find((x: { id: number }) => Number(x.id) === Number(l.body.id)).khung_hop).toBe(true);
    const s = await goi(CT, 'PUT', `/api/v1/quan-tri/lich-phat/${l.body.id}`, tk.duyet, { khung_hop: false });
    expect(s.body.khung_hop).toBe(false);
  });
});

describe('Mã QR "Mang về điện thoại"', () => {
  it('một mã cho nhiều mục: bỏ mục chưa đăng, đếm lượt quét cho ấp đặt màn hình, chuyển tới trang Mang về', async () => {
    const nd = (await goi(CT, 'GET', '/api/v1/noi-dung?ap=nga-sau&loai=tin')).body[0].id;
    const sp = (await goi(CT, 'GET', '/api/v1/san-pham')).body[0].id;
    const r = await goi(CT, 'GET', `/api/v1/qr/tn${nd}.s${sp}.d99999.n${nd}_nga-sau`);
    expect(r.status).toBe(302);
    expect(r.headers.location).toBe(`/mang-ve?ds=n${nd}.s${sp}&qr=1`);
    const tk1 = await goi(CT, 'GET', '/api/v1/quan-tri/thong-ke', tk.xa);
    expect(tk1.status).toBe(200);
    // Mã sai dạng (in hỏng, quá 12 mục): về trang chủ, không báo lỗi với người dân.
    expect((await goi(CT, 'GET', '/api/v1/qr/tx1')).headers.location).toBe('/');
    expect((await goi(CT, 'GET', `/api/v1/qr/t${Array.from({ length: 13 }, (_, i) => `n${i + 1}`).join('.')}`)).headers.location).toBe('/');
  });
});
