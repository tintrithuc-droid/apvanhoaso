import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { napDuLieuMau } from '../src/du-lieu-mau.js';
import { LoiCapPhat } from '../src/keycloak-cap-phat.js';
import { dungMoiTruong, OIDC_GOC, TEN_MIEN_GOC } from './ho-tro.js';

let mt: Awaited<ReturnType<typeof dungMoiTruong>>;
const CT = `chau-thanh.${TEN_MIEN_GOC}`;
const VT = `vi-thanh.${TEN_MIEN_GOC}`;
const NSX = `quantri.${TEN_MIEN_GOC}`;
const tk: Record<string, string> = {};

async function goi(host: string, method: string, url: string, token?: string, payload?: unknown) {
  const r = await mt.app.inject({
    method: method as 'GET', url, payload: payload as object,
    headers: { host, ...(token ? { authorization: `Bearer ${token}` } : {}) },
  });
  return { status: r.statusCode, body: r.headers['content-type']?.toString().includes('json') ? JSON.parse(r.body) : r.body };
}

beforeAll(async () => {
  mt = await dungMoiTruong();
  await napDuLieuMau(mt.db);
  tk.ctXa = await mt.token('ct-xa', ['quan_tri_xa']);
  tk.vtXa = await mt.token('vt-xa', ['quan_tri_xa'], { realm: 'apvhs-vi-thanh' });
  tk.nsx = await mt.token('nsx-1', ['quan_ly_cao_nhat'], { realm: 'nha-san-xuat' });
  tk.nsxKt = await mt.token('nsx-2', ['ky_thuat_nsx'], { realm: 'nha-san-xuat' });
  tk.nsxKhongVaiTro = await mt.token('nsx-3', [], { realm: 'nha-san-xuat' });
});
afterAll(async () => { await mt.app.close(); await mt.pool.end(); });

describe('nhận đơn vị theo tên miền', () => {
  it('mỗi tên miền con trả cấu hình và realm đăng nhập của đơn vị đó', async () => {
    const ct = await goi(CT, 'GET', '/api/v1/cau-hinh');
    expect(ct.body.don_vi.ten).toBe('Xã Châu Thành');
    expect(ct.body.oidc.authority).toBe(`${OIDC_GOC}/realms/apvhs-chau-thanh`);
    const vt = await goi(VT, 'GET', '/api/v1/cau-hinh');
    expect(vt.body.oidc.authority).toBe(`${OIDC_GOC}/realms/apvhs-vi-thanh`);
    const nsx = await goi(NSX, 'GET', '/api/v1/cau-hinh');
    expect(nsx.body).toMatchObject({ che_do: 'nsx', oidc: { authority: `${OIDC_GOC}/realms/nha-san-xuat`, client_id: 'apvhs-nsx' } });
  });

  it('tên miền con không có đơn vị: 404, không rơi về đơn vị mặc định', async () => {
    const r = await goi(`khong-co.${TEN_MIEN_GOC}`, 'GET', '/api/v1/ap');
    expect(r.status).toBe(404);
    expect(r.body.loi).toBe('khong_tim_thay_don_vi');
  });

  it('cổng nhà sản xuất không phục vụ tuyến của đơn vị, đơn vị không phục vụ tuyến nhà sản xuất', async () => {
    expect((await goi(NSX, 'GET', '/api/v1/ap')).status).toBe(404);
    expect((await goi(CT, 'GET', '/api/v1/nsx/don-vi', tk.nsx)).status).toBe(404);
  });

  it('Caddy chỉ được cấp chứng chỉ cho tên miền của đơn vị có thật', async () => {
    expect((await goi('127.0.0.1', 'GET', `/api/v1/kiem-ten-mien?domain=${CT}`)).status).toBe(200);
    expect((await goi('127.0.0.1', 'GET', `/api/v1/kiem-ten-mien?domain=gia.${TEN_MIEN_GOC}`)).status).toBe(404);
    expect((await goi('127.0.0.1', 'GET', '/api/v1/kiem-ten-mien?domain=vi-du.com')).status).toBe(404);
    // Qua proxy (có X-Forwarded-For) tức là từ ngoài: không trả lời.
    const ngoai = await mt.app.inject({ method: 'GET', url: `/api/v1/kiem-ten-mien?domain=${CT}`, headers: { host: CT, 'x-forwarded-for': '1.2.3.4' } });
    expect(ngoai.statusCode).toBe(404);
    // Caddy trên máy chủ, API trong Docker: kết nối đến từ cổng mạng Docker.
    const docker = await mt.app.inject({ method: 'GET', url: `/api/v1/kiem-ten-mien?domain=${CT}`, remoteAddress: '172.18.0.1' });
    expect(docker.statusCode).toBe(200);
    const congCong = await mt.app.inject({ method: 'GET', url: `/api/v1/kiem-ten-mien?domain=${CT}`, remoteAddress: '203.0.113.9' });
    expect(congCong.statusCode).toBe(404);
  });
});

describe('tách dữ liệu giữa các xã phường', () => {
  it('trang công khai của Vị Thanh không thấy dữ liệu Châu Thành', async () => {
    expect((await goi(CT, 'GET', '/api/v1/ap')).body.length).toBe(9);
    expect((await goi(VT, 'GET', '/api/v1/ap')).body).toEqual([]);
    expect((await goi(VT, 'GET', '/api/v1/ap/nga-sau')).status).toBe(404);
    expect((await goi(VT, 'GET', '/api/v1/noi-dung')).body.muc ?? (await goi(VT, 'GET', '/api/v1/noi-dung')).body).toHaveLength(0);
  });

  it('token của xã này không dùng được ở xã khác', async () => {
    expect((await goi(VT, 'GET', '/api/v1/quan-tri/toi', tk.ctXa)).status).toBe(401);
    expect((await goi(CT, 'GET', '/api/v1/quan-tri/toi', tk.vtXa)).status).toBe(401);
    expect((await goi(CT, 'GET', '/api/v1/quan-tri/toi', tk.nsx)).status).toBe(401);
  });

  it('cùng mã ấp được dùng ở hai đơn vị', async () => {
    const r = await goi(VT, 'POST', '/api/v1/quan-tri/ap', tk.vtXa, { ma: 'nga-sau', ten: 'Khu vực Ngã Sáu', thu_tu: 1 });
    expect(r.status).toBe(201);
    expect((await goi(VT, 'GET', '/api/v1/ap')).body.map((a: { ten: string }) => a.ten)).toEqual(['Khu vực Ngã Sáu']);
    expect((await goi(CT, 'GET', '/api/v1/ap/nga-sau')).body.ten).toBe('Ấp Ngã Sáu');
  });

  it('quản trị Vị Thanh không đọc, không sửa, không gắn được dữ liệu Châu Thành', async () => {
    const ctNd = (await goi(CT, 'GET', '/api/v1/quan-tri/noi-dung', tk.ctXa)).body.muc[0];
    expect((await goi(VT, 'GET', `/api/v1/quan-tri/noi-dung/${ctNd.id}`, tk.vtXa)).status).toBe(404);
    expect((await goi(VT, 'POST', `/api/v1/quan-tri/noi-dung/${ctNd.id}/gui-duyet`, tk.vtXa)).status).toBe(404);
    expect((await goi(VT, 'DELETE', `/api/v1/quan-tri/noi-dung/${ctNd.id}`, tk.vtXa)).status).toBe(404);
    // Gắn bài của Vị Thanh vào ấp của Châu Thành bằng mã số: khóa ngoại kèm đơn vị chặn.
    const apCt = (await goi(CT, 'GET', '/api/v1/ap/tan-hung')).body;
    const r = await goi(VT, 'POST', '/api/v1/quan-tri/noi-dung', tk.vtXa, { loai: 'tin', tieu_de: 'Bài thử gắn chéo', ap_id: apCt.id });
    expect(r.status).toBe(400);
    expect((await goi(VT, 'GET', '/api/v1/quan-tri/hang-cho', tk.vtXa)).body).toHaveLength(0);
    expect((await goi(VT, 'GET', '/api/v1/quan-tri/nhat-ky', tk.vtXa)).body.every((n: { doi_tuong: string }) => !n.doi_tuong.startsWith('noi_dung'))).toBe(true);
  });

  it('kết nối CSDL của API không đặt đơn vị thì không thấy dòng nào', async () => {
    const r = await mt.poolUngDung.query('SELECT count(*)::int AS n FROM noi_dung');
    expect(r.rows[0].n).toBe(0);
    await expect(mt.poolUngDung.query(`INSERT INTO ap (ma, ten, don_vi_id) VALUES ('lau', 'Ấp lậu', ${mt.idDonVi['chau-thanh']})`))
      .rejects.toThrow(/row-level security/);
  });
});

describe('cổng nhà sản xuất (Superadmin)', () => {
  it('đòi đăng nhập realm nhà sản xuất và có vai trò', async () => {
    expect((await goi(NSX, 'GET', '/api/v1/nsx/don-vi')).status).toBe(401);
    expect((await goi(NSX, 'GET', '/api/v1/nsx/don-vi', tk.ctXa)).status).toBe(401);
    expect((await goi(NSX, 'GET', '/api/v1/nsx/don-vi', tk.nsxKhongVaiTro)).status).toBe(403);
  });

  it('danh sách đơn vị kèm số liệu tổng hợp, không kèm nội dung', async () => {
    const r = await goi(NSX, 'GET', '/api/v1/nsx/don-vi', tk.nsxKt);
    expect(r.status).toBe(200);
    const ct = r.body.find((d: { ma: string }) => d.ma === 'chau-thanh');
    expect(ct).toMatchObject({ so_ap: 9, ten: 'Xã Châu Thành' });
    expect(ct.noi_dung_da_dang).toBeGreaterThan(0);
    expect(JSON.stringify(r.body)).not.toContain('tieu_de');
    const ct1 = await goi(NSX, 'GET', '/api/v1/nsx/don-vi/chau-thanh', tk.nsxKt);
    expect(ct1.body.ap).toHaveLength(9);
    expect(ct1.body.nguon).toEqual([`https://chau-thanh.${TEN_MIEN_GOC}`]);
  });

  it('nhà sản xuất xem cùng lúc nội dung nhiều xã, có lọc, xem chi tiết', async () => {
    const tao = await goi(VT, 'POST', '/api/v1/quan-tri/noi-dung', tk.vtXa, { loai: 'tin', tieu_de: 'Tin của Vị Thanh', tom_tat: 'Tóm tắt' });
    expect(tao.status).toBe(201);
    const ca = await goi(NSX, 'GET', '/api/v1/nsx/noi-dung?don_vi=chau-thanh&don_vi=vi-thanh&so_luong=100', tk.nsxKt);
    expect(ca.status).toBe(200);
    const dv = new Set(ca.body.muc.map((m: { don_vi_ma: string }) => m.don_vi_ma));
    expect([...dv].sort()).toEqual(['chau-thanh', 'vi-thanh']);
    const vt = await goi(NSX, 'GET', '/api/v1/nsx/noi-dung?don_vi=vi-thanh', tk.nsxKt);
    expect(vt.body.tong).toBe(1);
    expect(vt.body.muc[0]).toMatchObject({ kieu: 'noi_dung', tieu_de: 'Tin của Vị Thanh', don_vi_ten: expect.any(String) });
    const sp = await goi(NSX, 'GET', '/api/v1/nsx/noi-dung?kieu=san_pham&so_luong=100', tk.nsxKt);
    expect(sp.body.tong).toBeGreaterThan(0);
    expect(sp.body.muc.every((m: { kieu: string }) => m.kieu === 'san_pham')).toBe(true);
    const ct = await goi(NSX, 'GET', `/api/v1/nsx/don-vi/vi-thanh/noi_dung/${tao.body.id}`, tk.nsxKt);
    expect(ct.status).toBe(200);
    expect(ct.body).toMatchObject({ tieu_de: 'Tin của Vị Thanh', don_vi_ma: 'vi-thanh', trang_thai: 'nhap' });
    // Đúng id nhưng khác xã: không thấy.
    expect((await goi(NSX, 'GET', `/api/v1/nsx/don-vi/chau-thanh/noi_dung/${tao.body.id}`, tk.nsxKt)).status).toBe(404);
    // Xã không gọi được tuyến xem của nhà sản xuất.
    expect((await goi(CT, 'GET', '/api/v1/nsx/noi-dung', tk.ctXa)).status).toBe(404);
  });

  it('kết nối nhà sản xuất chỉ đọc được bảng nghiệp vụ, không ghi được', async () => {
    const { csdlNhaSanXuat } = await import('../src/csdl.js');
    const db = csdlNhaSanXuat(mt.poolUngDung);
    expect((await db.query('SELECT count(*)::int AS n FROM noi_dung')).rows[0].n).toBeGreaterThan(0);
    await expect(db.query(`UPDATE noi_dung SET tieu_de = 'sửa lậu'`)).resolves.toMatchObject({ rowCount: 0 });
    await expect(db.query(`INSERT INTO ap (ma, ten, don_vi_id) VALUES ('lau', 'Ấp lậu', ${mt.idDonVi['chau-thanh']})`))
      .rejects.toThrow(/row-level security/);
  });

  it('kỹ thuật nhà sản xuất không tạo, không sửa đơn vị', async () => {
    expect((await goi(NSX, 'POST', '/api/v1/nsx/don-vi', tk.nsxKt,
      { ma: 'tan-phu', ten: 'Xã Tân Phú', quan_tri: { email: 'a@vi-du.vn', ho_ten: 'Nguyễn An' } })).status).toBe(403);
    expect((await goi(NSX, 'PUT', '/api/v1/nsx/don-vi/chau-thanh', tk.nsxKt, { ghi_chu: 'x' })).status).toBe(403);
  });

  it('tạo xã mới: realm, tài khoản quản trị, danh mục ấp; dùng được ngay qua tên miền con', async () => {
    mt.capPhat.da.length = 0;
    const r = await goi(NSX, 'POST', '/api/v1/nsx/don-vi', tk.nsx, {
      ma: 'tan-phu', ten: 'Xã Tân Phú', loai: 'xa', tinh: 'Thành phố Cần Thơ', ten_goi_co_so: 'ấp',
      phan_he: { ai_ho_tro: true }, han_muc: { so_man_hinh: 12 },
      ds_ap: [{ ma: 'tan-phu-a', ten: 'Ấp Tân Phú A' }, { ma: 'tan-phu-b', ten: 'Ấp Tân Phú B' }],
      quan_tri: { email: 'quantri@tanphu.vi-du.vn', ho_ten: 'Lê Thị Hoa' },
    });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ ma: 'tan-phu', realm: 'apvhs-tan-phu', trang_thai: 'dang_dung', da_gui_thu_moi: true });
    expect(r.body.phan_he).toEqual({ van_hoa_so: true, ban_do_ocop: true, nhan_biet_nguoi_den: true, ai_ho_tro: true });
    expect(r.body.han_muc).toMatchObject({ so_man_hinh: 12, dung_luong_gb: 50 });
    expect(mt.capPhat.da[0]).toMatchObject({ lenh: 'tao', yc: { realm: 'apvhs-tan-phu', nguon: [`https://tan-phu.${TEN_MIEN_GOC}`],
      quanTri: { email: 'quantri@tanphu.vi-du.vn', hoTen: 'Lê Thị Hoa' } } });
    const ap = await goi(`tan-phu.${TEN_MIEN_GOC}`, 'GET', '/api/v1/ap');
    expect(ap.body.map((a: { ten: string }) => a.ten)).toEqual(['Ấp Tân Phú A', 'Ấp Tân Phú B']);
    const qt = await mt.token('tp-xa', ['quan_tri_xa'], { realm: 'apvhs-tan-phu' });
    expect((await goi(`tan-phu.${TEN_MIEN_GOC}`, 'GET', '/api/v1/quan-tri/toi', qt)).status).toBe(200);
    expect((await goi(NSX, 'POST', '/api/v1/nsx/don-vi', tk.nsx, { ma: 'tan-phu', ten: 'Trùng', quan_tri: { email: 'b@vi-du.vn', ho_ten: 'B B' } })).status).toBe(409);
  });

  it('Keycloak lỗi: không để lại đơn vị dở dang', async () => {
    mt.capPhat.loi = new LoiCapPhat('Keycloak POST : 500');
    const r = await goi(NSX, 'POST', '/api/v1/nsx/don-vi', tk.nsx,
      { ma: 'loi-kc', ten: 'Xã Lỗi', ds_ap: [{ ma: 'a1', ten: 'Ấp 1' }], quan_tri: { email: 'c@vi-du.vn', ho_ten: 'C C' } });
    mt.capPhat.loi = null;
    expect(r.status).toBe(502);
    expect((await mt.pool.query(`SELECT 1 FROM don_vi WHERE ma = 'loi-kc'`)).rowCount).toBe(0);
    expect((await goi(`loi-kc.${TEN_MIEN_GOC}`, 'GET', '/api/v1/ap')).status).toBe(404);
  });

  it('tên miền riêng: kiểm tra trùng, cập nhật nguồn đăng nhập, truy cập được', async () => {
    mt.capPhat.da.length = 0;
    const r = await goi(NSX, 'PUT', '/api/v1/nsx/don-vi/vi-thanh', tk.nsx, { ten_mien_rieng: ['VanHoaSo.ViThanh.Vi-Du.vn'], ten_goi_co_so: 'khu vực' });
    expect(r.status).toBe(200);
    expect(r.body.ten_mien_rieng).toEqual(['vanhoaso.vithanh.vi-du.vn']);
    expect(mt.capPhat.da[0]).toMatchObject({ lenh: 'nguon', yc: { realm: 'apvhs-vi-thanh' } });
    expect((await goi('vanhoaso.vithanh.vi-du.vn', 'GET', '/api/v1/cau-hinh')).body.don_vi.ten_goi_co_so).toBe('khu vực');
    expect((await goi(NSX, 'PUT', '/api/v1/nsx/don-vi/tan-phu', tk.nsx, { ten_mien_rieng: ['vanhoaso.vithanh.vi-du.vn'] })).status).toBe(409);
    expect((await goi(NSX, 'PUT', '/api/v1/nsx/don-vi/tan-phu', tk.nsx, { ten_mien_rieng: [`x.${TEN_MIEN_GOC}`] })).status).toBe(400);
  });

  it('tạm dừng đơn vị chặn cả trang công khai và quản trị; mở lại được', async () => {
    const r = await goi(NSX, 'POST', '/api/v1/nsx/don-vi/tan-phu/trang-thai', tk.nsx, { trang_thai: 'tam_dung', ly_do: 'Hết hạn hợp đồng thử' });
    expect(r.status).toBe(200);
    expect((await goi(`tan-phu.${TEN_MIEN_GOC}`, 'GET', '/api/v1/ap')).status).toBe(503);
    await goi(NSX, 'POST', '/api/v1/nsx/don-vi/tan-phu/trang-thai', tk.nsx, { trang_thai: 'chay_thu', ly_do: 'Gia hạn chạy thử' });
    expect((await goi(`tan-phu.${TEN_MIEN_GOC}`, 'GET', '/api/v1/ap')).status).toBe(200);
  });

  it('mọi thao tác ghi nhật ký nhà sản xuất, nhật ký không sửa xóa được', async () => {
    const r = await goi(NSX, 'GET', '/api/v1/nsx/nhat-ky?don_vi=tan-phu', tk.nsxKt);
    expect(r.body.muc.map((n: { hanh_dong: string }) => n.hanh_dong)).toEqual(['doi_trang_thai', 'doi_trang_thai', 'tao_don_vi']);
    expect(r.body.muc[0].nguoi_ten).toBe('Người nsx-1');
    await expect(mt.pool.query('DELETE FROM nhat_ky_nsx')).rejects.toThrow(/chỉ được thêm/);
  });
});

describe('bảo vệ bảng cấu hình đơn vị', () => {
  it('kết nối của một xã chỉ đọc được dòng của mình, không sửa được cấu hình xã nào', async () => {
    const { csdlDonVi } = await import('../src/csdl.js');
    const db = csdlDonVi(mt.poolUngDung, mt.idDonVi['vi-thanh']);
    expect((await db.query('SELECT ma FROM don_vi')).rows.map((r) => r.ma)).toEqual(['vi-thanh']);
    expect((await db.query(`UPDATE don_vi SET realm = 'chiem' WHERE ma = 'chau-thanh'`)).rowCount).toBe(0);
    expect((await db.query(`UPDATE don_vi SET realm = 'chiem' WHERE ma = 'vi-thanh'`)).rowCount).toBe(0);
    await expect(db.query(`INSERT INTO nhat_ky_nsx (nguoi, hanh_dong) VALUES ('x', 'gia')`)).rejects.toThrow(/row-level security/);
  });
});
