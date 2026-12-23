import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { docPhanHoiOsrm, duongThang, khoangCachM, timDuong } from '../src/chi-duong.js';
import { napDuLieuMau } from '../src/du-lieu-mau.js';
import { dungMoiTruong, TEN_MIEN_GOC } from './ho-tro.js';

/** Phản hồi thật của OSRM (bản 5.26, hồ sơ bicycle và foot) trên một mạng đường mẫu quanh Ngã Sáu; xem test/mau-osrm/README.md. */
const mau = (ten: string) => JSON.parse(readFileSync(new URL(`./mau-osrm/${ten}.json`, import.meta.url), 'utf8'));
const TU: [number, number] = [105.8095, 9.9325];
const DEN: [number, number] = [105.8035, 9.928];

describe('đọc phản hồi OSRM thành chỉ dẫn tiếng Việt', () => {
  it('xe máy: các bước, quãng đường gồm đoạn nối hai đầu, thời gian theo 25 km/giờ', () => {
    const kq = docPhanHoiOsrm(mau('xe-may'), TU, DEN, 'xe_may')!;
    expect(kq.nguon).toBe('osrm');
    expect(kq.buoc.map((b) => b.chi_dan)).toEqual(['Bắt đầu đi theo Đường tỉnh 921 (ĐT921)', 'Rẽ trái vào đường Xẻo Chồi', 'Đến nơi']);
    // Đường vẽ bắt đầu đúng vị trí người dùng và kết thúc đúng vị trí điểm (kể cả đoạn ngoài đường trên bản đồ).
    expect(kq.toa_do[0]).toEqual(TU);
    expect(kq.toa_do[kq.toa_do.length - 1]).toEqual(DEN);
    expect(kq.doan_cuoi_m).toBeGreaterThan(50);
    expect(kq.quang_duong_m).toBeGreaterThan(952);
    expect(kq.thoi_gian_giay).toBe(Math.round((kq.quang_duong_m / 1000 / 25) * 3600));
  });

  it('đi bộ: đổi tên đường có rẽ vẫn là một bước riêng', () => {
    const kq = docPhanHoiOsrm(mau('di-bo'), TU, DEN, 'di_bo')!;
    expect(kq.buoc.map((b) => b.chi_dan)).toEqual([
      'Bắt đầu đi theo Đường tỉnh 921 (ĐT921)', 'Rẽ trái vào Hẻm chợ Ngã Sáu', 'Rẽ trái vào đường Xẻo Chồi', 'Đến nơi']);
    expect(kq.thoi_gian_giay).toBe(Math.round((kq.quang_duong_m / 1000 / 4.5) * 3600));
  });

  it('vòng xuyến, phà, ngã ba, cuối đường; đổi tên không rẽ gộp vào bước trước', () => {
    const buoc = (type: string, modifier?: string, them: Record<string, unknown> = {}) => ({ distance: 100, name: '', maneuver: { type, modifier }, ...them });
    const ph = {
      code: 'Ok',
      routes: [{
        distance: 700, geometry: { coordinates: [TU, DEN] },
        legs: [{ steps: [
          buoc('depart', 'right', { name: 'Quốc lộ 91' }),
          buoc('new name', 'straight', { name: 'Lộ Hậu Giang' }),
          buoc('roundabout', undefined, { maneuver: { type: 'roundabout', exit: 2 }, name: 'Trần Hưng Đạo' }),
          buoc('turn', 'left', { mode: 'ferry', name: 'Bến đò Cái Muồng' }),
          buoc('fork', 'slight right'),
          buoc('end of road', 'left', { name: 'Hương lộ 6' }),
          buoc('arrive', 'left', { distance: 0 }),
        ] }],
      }],
    };
    const kq = docPhanHoiOsrm(ph, TU, DEN, 'xe_may')!;
    expect(kq.buoc.map((b) => [b.loai, b.chi_dan, b.quang_duong_m])).toEqual([
      ['xuat_phat', 'Bắt đầu đi theo Quốc lộ 91', 200],
      ['vong_xuyen', 'Vào vòng xuyến, ra ở lối thứ 2 vào đường Trần Hưng Đạo', 100],
      ['qua_pha', 'Qua phà, đò (Bến đò Cái Muồng)', 100],
      ['cheo_phai', 'Đi theo nhánh bên phải', 100],
      ['re_trai', 'Đến cuối đường, rẽ trái vào Hương lộ 6', 100],
      ['den_noi', 'Đến nơi', 0],
    ]);
  });

  it('không có đường thì trả null; đường thẳng ước tính thời gian theo hệ số vòng', () => {
    expect(docPhanHoiOsrm({ code: 'NoRoute' }, TU, DEN, 'xe_may')).toBeNull();
    const d = duongThang(TU, DEN, 'di_bo');
    expect(d.nguon).toBe('duong_thang');
    expect(d.quang_duong_m).toBe(Math.round(khoangCachM(TU, DEN)));
    expect(d.thoi_gian_giay).toBe(Math.round((khoangCachM(TU, DEN) * 1.3 / 1000 / 4.5) * 3600));
    expect(d.buoc).toEqual([]);
  });

  it('chưa cài bộ tìm đường hoặc bộ tìm đường không trả lời: lùi về đường thẳng, không ném lỗi', async () => {
    expect((await timDuong({}, TU, DEN, 'xe_may')).loi).toBe('chua_cau_hinh');
    const r = await timDuong({ xe_may: 'http://127.0.0.1:9', thoiGianCho: 1000 }, TU, DEN, 'xe_may');
    expect(r.ket_qua.nguon).toBe('duong_thang');
    expect(r.loi).toMatch(/^osrm_khong_tra_loi/);
  });
});

// ---------------- API /chi-duong với một OSRM giả trả phản hồi mẫu ----------------
let mt: Awaited<ReturnType<typeof dungMoiTruong>>;
let osrm: Server;
const daGoi: string[] = [];
let traLoi: 'ok' | 'no_route' = 'ok';
const CT = `chau-thanh.${TEN_MIEN_GOC}`;
const VT = `vi-thanh.${TEN_MIEN_GOC}`;
const diemId: Record<string, number> = {};

async function goi(host: string, method: string, url: string, payload?: unknown, token?: string) {
  const r = await mt.app.inject({ method: method as 'GET', url, payload: payload as object, headers: { host, ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  return { status: r.statusCode, headers: r.headers, body: r.body ? JSON.parse(r.body) : null };
}

beforeAll(async () => {
  osrm = createServer((req, res) => {
    daGoi.push(`${req.headers.host}|${req.url}`);
    res.setHeader('Content-Type', 'application/json');
    if (traLoi === 'no_route') { res.statusCode = 400; res.end(JSON.stringify({ code: 'NoRoute', message: 'Impossible route' })); return; }
    res.end(JSON.stringify(mau(req.headers['x-kieu'] === 'di_bo' || req.url!.includes('di-bo') ? 'di-bo' : 'xe-may')));
  });
  await new Promise<void>((ok) => osrm.listen(0, '127.0.0.1', ok));
  const cong = (osrm.address() as AddressInfo).port;
  mt = await dungMoiTruong({ chiDuong: { xe_may: `http://127.0.0.1:${cong}/xe-may`, di_bo: `http://127.0.0.1:${cong}/di-bo` } });
  await napDuLieuMau(mt.db);
  const ds = (await goi(CT, 'GET', '/api/v1/diem')).body.features as { properties: { id: number; ten: string } }[];
  for (const f of ds) diemId[f.properties.ten] = f.properties.id;
});
afterAll(async () => { await mt.app.close(); await mt.pool.end(); osrm.close(); });

describe('API chỉ đường', () => {
  const VUON = 'Vườn trái cây sinh học ven kênh Cái Muồng';

  it('từ vị trí người dùng: gọi bộ tìm đường theo kiểu đi, trả đường đi và điểm đến; không giữ lại', async () => {
    const truoc = daGoi.length;
    const than = { den_diem: diemId[VUON], kieu: 'xe_may', tu: { vi_do: 9.9325, kinh_do: 105.8095 } };
    const r = await goi(CT, 'POST', '/api/v1/chi-duong', than);
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body.nguon).toBe('osrm');
    expect(r.body.den).toMatchObject({ id: diemId[VUON], ten: VUON });
    expect(r.body.tu).toEqual([105.8095, 9.9325]);
    expect(r.body.buoc.at(-1).loai).toBe('den_noi');
    expect(daGoi.at(-1)).toContain('/xe-may/route/v1/driving/105.8095,9.9325;105.8035,9.928?');
    // Gọi lại cùng vị trí vẫn hỏi bộ tìm đường: vị trí người dân không được giữ trong bộ nhớ đệm.
    await goi(CT, 'POST', '/api/v1/chi-duong', than);
    expect(daGoi.length).toBe(truoc + 2);
    const bo = await goi(CT, 'POST', '/api/v1/chi-duong', { ...than, kieu: 'di_bo' });
    expect(bo.body.kieu).toBe('di_bo');
    expect(daGoi.at(-1)).toContain('/di-bo/route/v1/driving/');
  });

  it('từ nhà văn hóa ấp: dùng tọa độ trong hồ sơ ấp, giữ kết quả để các màn hình không hỏi lại', async () => {
    const ap = (await goi(CT, 'GET', '/api/v1/ap/nga-sau')).body;
    const truoc = daGoi.length;
    const r = await goi(CT, 'POST', '/api/v1/chi-duong', { den_diem: diemId[VUON], tu_ap: 'nga-sau' });
    expect(r.status).toBe(200);
    expect(r.body.kieu).toBe('xe_may');
    expect(r.body.tu).toEqual([ap.kinh_do, ap.vi_do]);
    await goi(CT, 'POST', '/api/v1/chi-duong', { den_diem: diemId[VUON], tu_ap: 'nga-sau' });
    expect(daGoi.length).toBe(truoc + 1);
  });

  it('bộ tìm đường không có đường: trả đường thẳng', async () => {
    traLoi = 'no_route';
    try {
      const r = await goi(CT, 'POST', '/api/v1/chi-duong', { den_diem: diemId['Chợ Ngã Sáu'], tu: { vi_do: 9.93, kinh_do: 105.81 } });
      expect(r.status).toBe(200);
      expect(r.body.nguon).toBe('duong_thang');
      expect(r.body.toa_do).toHaveLength(2);
    } finally { traLoi = 'ok'; }
  });

  it('kiểm tra đầu vào: đúng một điểm xuất phát, điểm đã duyệt, trong phạm vi 100 km, đúng đơn vị', async () => {
    const vuon = diemId[VUON];
    expect((await goi(CT, 'POST', '/api/v1/chi-duong', { den_diem: vuon })).status).toBe(400);
    expect((await goi(CT, 'POST', '/api/v1/chi-duong', { den_diem: vuon, tu_ap: 'nga-sau', tu: { vi_do: 9.93, kinh_do: 105.8 } })).status).toBe(400);
    expect((await goi(CT, 'POST', '/api/v1/chi-duong', { den_diem: vuon, tu: { vi_do: 9.93, kinh_do: 105.8 }, kieu: 'o_to' })).status).toBe(400);
    const xa = await goi(CT, 'POST', '/api/v1/chi-duong', { den_diem: vuon, tu: { vi_do: 21.03, kinh_do: 105.85 } });
    expect(xa.status).toBe(400);
    expect(xa.body.loi).toBe('qua_xa');
    // Điểm đang chờ duyệt không chỉ đường; ấp chưa có tọa độ nhà văn hóa báo rõ.
    const choDuyet = (await mt.db.query<{ id: number }>(`SELECT id FROM diem WHERE trang_thai = 'cho_duyet' LIMIT 1`)).rows[0]!.id;
    expect((await goi(CT, 'POST', '/api/v1/chi-duong', { den_diem: choDuyet, tu: { vi_do: 9.93, kinh_do: 105.8 } })).status).toBe(404);
    const chuaToaDo = await goi(CT, 'POST', '/api/v1/chi-duong', { den_diem: vuon, tu_ap: 'tan-hung' });
    expect(chuaToaDo.status).toBe(409);
    expect((await goi(CT, 'POST', '/api/v1/chi-duong', { den_diem: vuon, tu_ap: 'khong-co' })).status).toBe(404);
    // Xã khác không chỉ đường tới điểm của Châu Thành.
    expect((await goi(VT, 'POST', '/api/v1/chi-duong', { den_diem: vuon, tu: { vi_do: 9.93, kinh_do: 105.8 } })).status).toBe(404);
  });
});

describe('quản trị thử chỉ đường từ nhà văn hóa', () => {
  it('cán bộ thử với tọa độ đang nhập; cần đăng nhập, đúng vai trò, ấp có tọa độ', async () => {
    const ap = (await mt.db.query<{ id: number }>(`SELECT id FROM ap WHERE ma = 'nga-sau'`)).rows[0]!.id;
    const than = { ap_id: ap, vi_do: 9.928, kinh_do: 105.8035 };
    expect((await goi(CT, 'POST', '/api/v1/quan-tri/thu-chi-duong', than)).status).toBe(401);
    const ocop = await mt.token('ct-ocop-cd', ['chu_the_ocop']);
    expect((await goi(CT, 'POST', '/api/v1/quan-tri/thu-chi-duong', than, ocop)).status).toBe(403);
    const tk = await mt.token('ct-ap-cd', ['can_bo_ap']);
    const r = await goi(CT, 'POST', '/api/v1/quan-tri/thu-chi-duong', { ...than, kieu: 'di_bo' }, tk);
    expect(r.status).toBe(200);
    expect(r.body.nguon).toBe('osrm');
    expect(r.body.kieu).toBe('di_bo');
    expect(r.body.den).toMatchObject({ vi_do: 9.928, kinh_do: 105.8035 });
    const tanHung = (await mt.db.query<{ id: number }>(`SELECT id FROM ap WHERE ma = 'tan-hung'`)).rows[0]!.id;
    expect((await goi(CT, 'POST', '/api/v1/quan-tri/thu-chi-duong', { ...than, ap_id: tanHung }, tk)).status).toBe(409);
    expect((await goi(CT, 'POST', '/api/v1/quan-tri/thu-chi-duong', { ...than, vi_do: 21.03, kinh_do: 105.85 }, tk)).body.loi).toBe('qua_xa');
  });
});

describe('mã QR mang đường đi theo', () => {
  it('c<id>-<ấp> mở chỉ đường từ nhà văn hóa ấp đó và đếm lượt quét', async () => {
    const id = diemId['Chợ Ngã Sáu'];
    const r = await mt.app.inject({ method: 'GET', url: `/api/v1/qr/c${id}-nga-sau`, headers: { host: CT } });
    expect(r.statusCode).toBe(302);
    expect(r.headers.location).toBe(`/chi-duong/${id}?tu=nga-sau&qr=1`);
    const r2 = await mt.app.inject({ method: 'GET', url: `/api/v1/qr/c${id}`, headers: { host: CT } });
    expect(r2.headers.location).toBe(`/chi-duong/${id}?qr=1`);
    const sai = await mt.app.inject({ method: 'GET', url: '/api/v1/qr/c999999-nga-sau', headers: { host: CT } });
    expect(sai.headers.location).toBe('/?qr=1');
    // Mã ấp không có: bỏ điểm xuất phát, mở chỉ đường từ vị trí người dùng.
    const apLa = await mt.app.inject({ method: 'GET', url: `/api/v1/qr/c${id}-khong-co`, headers: { host: CT } });
    expect(apLa.headers.location).toBe(`/chi-duong/${id}?qr=1`);
    const dem = await mt.db.query(`SELECT sum(so_luong)::int AS n FROM thong_ke WHERE loai = 'quet_qr' AND doi_tuong_id = $1`, [id]);
    expect(dem.rows[0].n).toBe(3);
  });
});

describe('giới thiệu điểm: trường mới', () => {
  it('trang công khai trả ảnh thêm, nổi bật, giờ theo ngày, đường vào, ngày cập nhật', async () => {
    const vuon = (await goi(CT, 'GET', `/api/v1/diem/${diemId['Vườn trái cây sinh học ven kênh Cái Muồng']}`)).body;
    expect(vuon.ds_anh).toHaveLength(3);
    expect(vuon.ds_anh[0]).toMatchObject({ anh: '/api/v1/anh-mau/buoi-nam-roi.svg', chu_thich: 'Bưởi Năm Roi' });
    expect(vuon.noi_bat.split('\n')).toHaveLength(3);
    expect(vuon.loi_xe_lan).toBe('mot_phan');
    expect(vuon.duong_vao).not.toBe('');
    expect(vuon.ngay_cap_nhat).toMatch(/^\d{4}-/);
    const nvh = (await goi(CT, 'GET', `/api/v1/diem/${diemId['Nhà văn hóa ấp Ngã Sáu']}`)).body;
    expect(nvh.gio_theo_ngay).toMatchObject({ 1: '07:00-11:00, 13:30-17:00', 7: 'Nghỉ' });
    // Danh sách GeoJSON cũng mang đủ để tính "đang mở" và khoảng cách.
    const ds = (await goi(CT, 'GET', '/api/v1/diem')).body.features;
    expect(ds.find((f: { properties: { ten: string } }) => f.properties.ten === 'Nhà văn hóa ấp Ngã Sáu').properties.gio_theo_ngay['7']).toBe('Nghỉ');
  });

  it('quản trị tạo, sửa điểm với trường mới; chuẩn hóa và kiểm tra ảnh, giờ', async () => {
    const tk = await mt.token('ct-xa-cd', ['quan_tri_xa']);
    await goi(CT, 'GET', '/api/v1/quan-tri/toi', undefined, tk);
    const than = {
      loai: 'du_lich', ten: 'Bến xuồng thử', vi_do: 9.93, kinh_do: 105.805, anh_bia: '/api/v1/anh-mau/vuon-trai-cay.svg',
      ds_anh: [
        { anh: '/api/v1/anh-mau/vuon-trai-cay.svg', chu_thich: 'trùng ảnh bìa' },
        { anh: '/api/v1/anh-mau/mit-thai.svg', chu_thich: '  Mít  ', tac_gia: ' Ấp ' },
        { anh: '/api/v1/anh-mau/mit-thai.svg' },
      ],
      noi_bat: '- Đi xuồng\n\n• Ngắm kênh  \n', phi_tham_quan: ' 20.000 đ/người ', gui_xe: 'Có',
      loi_xe_lan: 'khong', gio_theo_ngay: { 1: ' 07:00-17:00 ', 2: '', 7: 'Theo hẹn' }, duong_vao: '  Qua cầu khỉ  ',
    };
    const tao = await goi(CT, 'POST', '/api/v1/quan-tri/diem', than, tk);
    expect(tao.status).toBe(201);
    expect(tao.body.ds_anh).toEqual([{ anh: '/api/v1/anh-mau/mit-thai.svg', chu_thich: 'Mít', tac_gia: 'Ấp' }]);
    expect(tao.body.noi_bat).toBe('Đi xuồng\nNgắm kênh');
    expect(tao.body.phi_tham_quan).toBe('20.000 đ/người');
    expect(tao.body.gio_theo_ngay).toEqual({ 1: '07:00-17:00', 7: 'Theo hẹn' });
    expect(tao.body.duong_vao).toBe('Qua cầu khỉ');
    // Xóa hết giờ theo ngày thì về null (dùng ô giờ mở cửa chữ tự do).
    const sua = await goi(CT, 'PUT', `/api/v1/quan-tri/diem/${tao.body.id}`, {
      ...than, mo_ta: '', ap_id: null, dia_chi: '', gio_mo_cua: '', lien_he: '', cong_khai_lien_he: false, nguon: '',
      gio_theo_ngay: { 3: '  ' }, ds_anh: [],
    }, tk);
    expect(sua.body).toMatchObject({ id: tao.body.id });
    expect(sua.body.gio_theo_ngay).toBeNull();
    expect(sua.body.ds_anh).toEqual([]);
    // Ảnh ngoài hệ thống, quá 9 ảnh thêm, ngày ngoài 1–7, lối xe lăn lạ: từ chối.
    for (const sai of [
      { ds_anh: [{ anh: 'https://vi-du.com/a.jpg' }] },
      { ds_anh: Array.from({ length: 10 }, () => ({ anh: '/api/v1/anh-mau/mit-thai.svg' })) },
      { gio_theo_ngay: { 8: '07:00-17:00' } },
      { loi_xe_lan: 'tot' },
    ]) expect((await goi(CT, 'POST', '/api/v1/quan-tri/diem', { ...than, ...sai }, tk)).status).toBe(400);
  });

  it('ràng buộc CSDL chặn ảnh ngoài trong ds_anh kể cả khi ghi thẳng', async () => {
    await expect(mt.db.query(`UPDATE diem SET ds_anh = '[{"anh": "https://x.vn/a.jpg"}]' WHERE id = $1`, [diemId['Chợ Ngã Sáu']]))
      .rejects.toThrow(/diem_ds_anh_hop_le/);
    await expect(mt.db.query(`UPDATE diem SET gio_theo_ngay = '{"9": "x"}' WHERE id = $1`, [diemId['Chợ Ngã Sáu']]))
      .rejects.toThrow(/diem_gio_theo_ngay_hop_le/);
  });
});
