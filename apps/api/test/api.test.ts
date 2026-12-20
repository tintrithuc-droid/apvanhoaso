import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dungMoiTruong } from './ho-tro.js';

type MT = Awaited<ReturnType<typeof dungMoiTruong>>;
let mt: MT;
let tk: Record<string, string>;
let apMotId: number;

const day = (p: Record<string, unknown>) => ({ loai: 'tin', tom_tat: '', than_bai: '', ap_id: null, lich_dang: null,
  lich_go: null, ngon_ngu: 'vi', ai_ho_tro: false, anh_bia: null, nguon: '', ...p });
const goi = async (method: string, url: string, token?: string, payload?: unknown) => {
  const r = await mt.app.inject({ method: method as 'GET', url, payload: payload as object,
    headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null, headers: r.headers };
};

beforeAll(async () => {
  mt = await dungMoiTruong();
  tk = {
    quanTri: await mt.token('qt', ['quan_tri_xa']),
    duyet: await mt.token('dv', ['duyet_noi_dung']),
    duyet2: await mt.token('dv2', ['duyet_noi_dung']),
    apMot: await mt.token('cb1', ['can_bo_ap'], { ap_ma: 'ap-mot' }),
    apHai: await mt.token('cb2', ['can_bo_ap'], { ap_ma: 'ap-hai' }),
    kyThuat: await mt.token('kt', ['ky_thuat']),
  };
  await goi('POST', '/api/v1/quan-tri/ap', tk.quanTri, { ma: 'ap-mot', ten: 'Ấp Một', thu_tu: 1 });
  await goi('POST', '/api/v1/quan-tri/ap', tk.quanTri, { ma: 'ap-hai', ten: 'Ấp Hai', thu_tu: 2 });
  apMotId = (await goi('GET', '/api/v1/ap')).body.find((x: { ma: string }) => x.ma === 'ap-mot').id;
});
afterAll(async () => { await mt.app.close(); await mt.pool.end(); });

describe('sức khỏe và bảo mật đầu trả', () => {
  it('trả trạng thái tốt và có tiêu đề bảo mật', async () => {
    const r = await goi('GET', '/api/v1/suc-khoe');
    expect(r.status).toBe(200);
    expect(r.body.trang_thai).toBe('tot');
    expect(r.headers['content-security-policy']).toContain("default-src 'none'");
    expect(r.headers['x-content-type-options']).toBe('nosniff');
  });
  it('xuất đặc tả OpenAPI 3.1', async () => {
    const r = await goi('GET', '/api/v1/openapi.json');
    expect(r.body.openapi).toBe('3.1.0');
    expect(Object.keys(r.body.paths)).toContain('/api/v1/quan-tri/noi-dung/{id}/duyet');
  });
});

describe('xác thực', () => {
  it('từ chối khi không có token', async () => {
    expect((await goi('GET', '/api/v1/quan-tri/toi')).status).toBe(401);
  });
  it('từ chối token ký bằng khóa lạ, sai issuer, sai audience, hết hạn', async () => {
    for (const t of [
      await mt.token('x', ['quan_tri_xa'], { khoaLa: true }),
      await mt.token('x', ['quan_tri_xa'], { iss: 'https://gia-mao/realms/apvhs' }),
      await mt.token('x', ['quan_tri_xa'], { aud: 'account' }),
      await mt.token('x', ['quan_tri_xa'], { het: '-5m' }),
    ]) {
      const r = await goi('GET', '/api/v1/quan-tri/toi', t);
      expect(r.status).toBe(401);
      expect(r.body.loi).toBe('token_khong_hop_le');
    }
  });
  it('đọc vai trò và ấp được phân công', async () => {
    const r = await goi('GET', '/api/v1/quan-tri/toi', tk.apMot);
    expect(r.body).toMatchObject({ id: 'cb1', vai_tro: ['can_bo_ap'], ap_ma: 'ap-mot' });
    expect(r.body.ap_id).toBeTypeOf('number');
  });
});

describe('quy trình nội dung', () => {
  let id: number;
  it('cán bộ ấp tạo bản nháp, mặc định thuộc ấp của mình', async () => {
    const r = await goi('POST', '/api/v1/quan-tri/noi-dung', tk.apMot, { loai: 'tin', tieu_de: 'Họp dân ấp Một', tom_tat: 'Tóm tắt' });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ trang_thai: 'nhap', ap_ma: 'ap-mot', nguoi_gui: 'cb1' });
    id = r.body.id;
  });
  it('cán bộ ấp khác không xem, không sửa được', async () => {
    expect((await goi('GET', `/api/v1/quan-tri/noi-dung/${id}`, tk.apHai)).status).toBe(403);
    expect((await goi('PUT', `/api/v1/quan-tri/noi-dung/${id}`, tk.apHai, day({ tieu_de: 'Sửa trái phép' }))).status).toBe(403);
    const ds = await goi('GET', '/api/v1/quan-tri/noi-dung', tk.apHai);
    expect(ds.body.tong).toBe(0);
  });
  it('danh sách quản trị trả tên ấp để hiện cột phạm vi', async () => {
    const ds = await goi('GET', '/api/v1/quan-tri/noi-dung', tk.apMot);
    const muc = ds.body.muc.find((m: { id: number }) => m.id === id);
    expect(muc.ap_ten).toBeTruthy();
  });
  it('cán bộ ấp không tạo được nội dung cho ấp khác', async () => {
    const ds = await goi('GET', '/api/v1/ap');
    const apHai = ds.body.find((a: { ma: string }) => a.ma === 'ap-hai').id;
    expect((await goi('POST', '/api/v1/quan-tri/noi-dung', tk.apMot, { loai: 'tin', tieu_de: 'Lấn phạm vi', ap_id: apHai })).status).toBe(403);
  });
  it('vai trò kỹ thuật không vào được nội dung', async () => {
    expect((await goi('GET', '/api/v1/quan-tri/noi-dung', tk.kyThuat)).status).toBe(403);
  });
  it('chưa duyệt thì công khai không thấy', async () => {
    expect((await goi('GET', `/api/v1/noi-dung/${id}`)).status).toBe(404);
  });
  it('không duyệt thẳng từ bản nháp', async () => {
    const r = await goi('POST', `/api/v1/quan-tri/noi-dung/${id}/duyet`, tk.duyet);
    expect(r.status).toBe(409);
  });
  it('gửi duyệt, vào hàng chờ; cán bộ ấp không duyệt được', async () => {
    expect((await goi('POST', `/api/v1/quan-tri/noi-dung/${id}/gui-duyet`, tk.apMot)).body.trang_thai).toBe('cho_duyet');
    const hc = await goi('GET', '/api/v1/quan-tri/hang-cho', tk.duyet);
    expect(hc.body.map((n: { id: number }) => n.id)).toContain(id);
    expect((await goi('GET', '/api/v1/quan-tri/hang-cho', tk.apMot)).status).toBe(403);
    expect((await goi('POST', `/api/v1/quan-tri/noi-dung/${id}/duyet`, tk.apMot)).status).toBe(403);
  });
  it('cán bộ ấp không sửa khi đang chờ duyệt', async () => {
    expect((await goi('PUT', `/api/v1/quan-tri/noi-dung/${id}`, tk.apMot, day({ tieu_de: 'Sửa khi chờ' }))).status).toBe(409);
  });
  it('trả lại phải có lý do', async () => {
    expect((await goi('POST', `/api/v1/quan-tri/noi-dung/${id}/tra-lai`, tk.duyet, {})).status).toBe(400);
    const r = await goi('POST', `/api/v1/quan-tri/noi-dung/${id}/tra-lai`, tk.duyet, { ly_do: 'Bổ sung ảnh minh họa' });
    expect(r.body).toMatchObject({ trang_thai: 'tra_lai', ly_do: 'Bổ sung ảnh minh họa' });
  });
  it('sửa lại, gửi lại, duyệt thì công khai thấy', async () => {
    expect((await goi('PUT', `/api/v1/quan-tri/noi-dung/${id}`, tk.apMot, day({ tieu_de: 'Họp dân ấp Một (đã bổ sung)', ap_id: apMotId }))).status).toBe(200);
    await goi('POST', `/api/v1/quan-tri/noi-dung/${id}/gui-duyet`, tk.apMot);
    const r = await goi('POST', `/api/v1/quan-tri/noi-dung/${id}/duyet`, tk.duyet);
    expect(r.body).toMatchObject({ trang_thai: 'da_duyet', nguoi_duyet: 'dv', ly_do: null });
    const ck = await goi('GET', `/api/v1/noi-dung/${id}`);
    expect(ck.status).toBe(200);
    expect(ck.body.tieu_de).toBe('Họp dân ấp Một (đã bổ sung)');
    expect(ck.body).not.toHaveProperty('nguoi_gui');
    expect((await goi('GET', '/api/v1/noi-dung?ap=ap-mot')).body.map((n: { id: number }) => n.id)).toContain(id);
    expect((await goi('GET', '/api/v1/noi-dung?ap=ap-hai')).body.map((n: { id: number }) => n.id)).not.toContain(id);
  });
  it('đã duyệt thì không sửa, không xóa; gỡ thì công khai hết thấy', async () => {
    expect((await goi('PUT', `/api/v1/quan-tri/noi-dung/${id}`, tk.duyet, day({ tieu_de: 'Sửa khi đã đăng' }))).status).toBe(409);
    expect((await goi('DELETE', `/api/v1/quan-tri/noi-dung/${id}`, tk.apMot)).status).toBe(409);
    expect((await goi('POST', `/api/v1/quan-tri/noi-dung/${id}/go`, tk.duyet, { ly_do: 'Hết thời hạn thông báo' })).body.trang_thai).toBe('go');
    expect((await goi('GET', `/api/v1/noi-dung/${id}`)).status).toBe(404);
  });
  it('người tạo không tự duyệt nội dung của mình', async () => {
    const t = await goi('POST', '/api/v1/quan-tri/noi-dung', tk.duyet, { loai: 'lich_su', tieu_de: 'Lịch sử xã' });
    expect(t.body.ap_id).toBeNull();
    await goi('POST', `/api/v1/quan-tri/noi-dung/${t.body.id}/gui-duyet`, tk.duyet);
    expect((await goi('POST', `/api/v1/quan-tri/noi-dung/${t.body.id}/duyet`, tk.duyet)).body.loi).toBe('tu_duyet');
    expect((await goi('POST', `/api/v1/quan-tri/noi-dung/${t.body.id}/duyet`, tk.duyet2)).status).toBe(200);
    // nội dung chung của xã hiện ở mọi ấp
    expect((await goi('GET', '/api/v1/noi-dung?ap=ap-hai')).body.map((n: { id: number }) => n.id)).toContain(t.body.id);
  });
  it('lịch đăng trong tương lai thì chưa hiện', async () => {
    const mai = new Date(Date.now() + 86_400_000).toISOString();
    const t = await goi('POST', '/api/v1/quan-tri/noi-dung', tk.apMot, { loai: 'tin', tieu_de: 'Tin hẹn giờ', lich_dang: mai });
    await goi('POST', `/api/v1/quan-tri/noi-dung/${t.body.id}/gui-duyet`, tk.apMot);
    await goi('POST', `/api/v1/quan-tri/noi-dung/${t.body.id}/duyet`, tk.duyet);
    expect((await goi('GET', `/api/v1/noi-dung/${t.body.id}`)).status).toBe(404);
  });
  it('xóa bản nháp được', async () => {
    const t = await goi('POST', '/api/v1/quan-tri/noi-dung', tk.apMot, { loai: 'anh', tieu_de: 'Nháp sẽ xóa' });
    expect((await goi('DELETE', `/api/v1/quan-tri/noi-dung/${t.body.id}`, tk.apMot)).status).toBe(204);
    expect((await goi('GET', `/api/v1/quan-tri/noi-dung/${t.body.id}`, tk.duyet)).status).toBe(404);
  });
  it('nhật ký ghi đủ các bước và không sửa được', async () => {
    const r = await goi('GET', `/api/v1/quan-tri/nhat-ky?doi_tuong=noi_dung:${id}`, tk.quanTri);
    expect(r.body.map((k: { hanh_dong: string }) => k.hanh_dong).reverse())
      .toEqual(['tao', 'gui_duyet', 'tra_lai', 'sua', 'gui_duyet', 'duyet', 'go']);
    await expect(mt.pool.query('DELETE FROM nhat_ky')).rejects.toThrow(/chỉ được thêm/);
  });
});

describe('tách bạch người sửa và người duyệt', () => {
  it('người duyệt sửa nội dung của người khác thì không tự duyệt được', async () => {
    const t = await goi('POST', '/api/v1/quan-tri/noi-dung', tk.apMot, { loai: 'tin', tieu_de: 'Tin gốc' });
    await goi('POST', `/api/v1/quan-tri/noi-dung/${t.body.id}/gui-duyet`, tk.apMot);
    // đang chờ duyệt thì không ai sửa được, kể cả người duyệt
    expect((await goi('PUT', `/api/v1/quan-tri/noi-dung/${t.body.id}`, tk.duyet, day({ tieu_de: 'Thay ruột', ap_id: apMotId }))).status).toBe(409);
    await goi('POST', `/api/v1/quan-tri/noi-dung/${t.body.id}/duyet`, tk.duyet2);
    await goi('POST', `/api/v1/quan-tri/noi-dung/${t.body.id}/go`, tk.duyet2, { ly_do: 'Cần sửa nội dung' });
    const s = await goi('PUT', `/api/v1/quan-tri/noi-dung/${t.body.id}`, tk.duyet, day({ tieu_de: 'Thay ruột', ap_id: apMotId }));
    expect(s.body.nguoi_sua_cuoi).toBe('dv');
    await goi('POST', `/api/v1/quan-tri/noi-dung/${t.body.id}/gui-duyet`, tk.duyet);
    expect((await goi('POST', `/api/v1/quan-tri/noi-dung/${t.body.id}/duyet`, tk.duyet)).body.loi).toBe('tu_duyet');
    expect((await goi('POST', `/api/v1/quan-tri/noi-dung/${t.body.id}/duyet`, tk.duyet2)).status).toBe(200);
  });
  it('sửa thiếu trường thì báo lỗi, không tự đổi phạm vi', async () => {
    const t = await goi('POST', '/api/v1/quan-tri/noi-dung', tk.apMot, { loai: 'tin', tieu_de: 'Giữ phạm vi' });
    expect((await goi('PUT', `/api/v1/quan-tri/noi-dung/${t.body.id}`, tk.duyet, { loai: 'tin', tieu_de: 'Thiếu ap_id' })).status).toBe(400);
    expect((await goi('GET', `/api/v1/quan-tri/noi-dung/${t.body.id}`, tk.duyet)).body.ap_id).toBe(apMotId);
  });
  it('tài khoản chưa có vai trò bị chặn và không được ghi vào CSDL', async () => {
    const r = await goi('GET', '/api/v1/quan-tri/toi', await mt.token('khach', []));
    expect(r.status).toBe(403);
    expect((await mt.pool.query("SELECT 1 FROM nguoi_dung WHERE id = 'khach'")).rowCount).toBe(0);
  });
});

describe('kiểm tra dữ liệu vào', () => {
  it('từ chối trường lạ, tiêu đề quá ngắn, loại sai, lịch gỡ trước lịch đăng', async () => {
    const sai = [
      { loai: 'tin', tieu_de: 'Hợp lệ', trang_thai: 'da_duyet' },
      { loai: 'tin', tieu_de: 'ab' },
      { loai: 'quang_cao', tieu_de: 'Loại sai' },
      { loai: 'tin', tieu_de: 'Lịch sai', lich_dang: '2027-01-02T00:00:00Z', lich_go: '2027-01-01T00:00:00Z' },
    ];
    for (const p of sai) expect((await goi('POST', '/api/v1/quan-tri/noi-dung', tk.duyet, p)).status).toBe(400);
  });
  it('tìm kiếm có ký tự đặc biệt không lỗi', async () => {
    expect((await goi('GET', `/api/v1/quan-tri/noi-dung?q=${encodeURIComponent("%_'\\")}`, tk.duyet)).status).toBe(200);
  });
  it('mã ấp trùng báo 409, chỉ quản trị xã thêm ấp', async () => {
    expect((await goi('POST', '/api/v1/quan-tri/ap', tk.quanTri, { ma: 'ap-mot', ten: 'Trùng' })).status).toBe(409);
    expect((await goi('POST', '/api/v1/quan-tri/ap', tk.duyet, { ma: 'ap-ba', ten: 'Ấp Ba' })).status).toBe(403);
  });
});
