import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boDau, cacCuon, cuonNguoiDan, chuCuaMuc, cuonChoVaiTro, mucChoTrang, timTrongHuongDan, type TenGoiHd } from './index.js';

const XA: TenGoiHd = { capTren: 'xã', CapTren: 'Xã', coSo: 'ấp', CoSo: 'Ấp' };
const PHUONG: TenGoiHd = { capTren: 'phường', CapTren: 'Phường', coSo: 'khu vực', CoSo: 'Khu vực' };
const DC = 'https://vi-du.apvanhoaso.trithucsoft.vn';

test('đủ bảy cuốn, mã không trùng, mục trong mỗi cuốn không trùng', () => {
  const ds = cacCuon(XA, DC);
  assert.deepEqual(ds.map((c) => c.ma), ['bat-dau', 'nguoi-dan', 'can-bo-ap', 'duyet', 'quan-tri', 'ky-thuat', 'ocop']);
  for (const c of ds) {
    const id = c.muc.map((m) => m.id);
    assert.equal(new Set(id).size, id.length, c.ma);
    assert.ok(c.muc.length > 0 && c.muc.every((m) => m.khoi.length > 0), c.ma);
  }
});

test('phường: không còn chữ "xã", "ấp" viết cứng (trừ tên tài liệu, tên chương trình OCOP, nhãn cố định trên giao diện)', () => {
  const chu = JSON.stringify(cacCuon(PHUONG, DC))
    .replace(/Hướng dẫn lắp đặt màn hình tại ấp/g, '')
    .replace(/Mỗi xã một sản phẩm/g, '')
    .replace(/Văn hóa – Xã hội/g, '')
    .replace(/hợp tác xã/g, '')
    // Nhãn đang viết cố định trên màn hình tại chỗ, ô lớp bản đồ và trang thử radar: hướng dẫn ghi đúng như giao diện.
    .replace(/\*\*(Lịch sử ấp|Bản đồ ấp|Ấp mình)\*\*|Nhà văn hóa ấp|Chọn \*\*Ấp\*\* \(/g, '');
  assert.doesNotMatch(chu, /(?<!\p{L})(xã|ấp)(?!\p{L})/iu);
  assert.match(chu, /Quản trị phường/);
  assert.match(chu, /Cán bộ khu vực/);
});

test('địa chỉ trang lấy theo đơn vị đang mở', () => {
  const chu = JSON.stringify(cacCuon(XA, DC));
  assert.match(chu, /https:\/\/vi-du\.apvanhoaso\.trithucsoft\.vn\/quan-tri\//);
  assert.doesNotMatch(chu, /chau-thanh/);
});

test('mỗi vai trò thấy cuốn của mình; quản trị xem được tất cả', () => {
  assert.deepEqual(cuonChoVaiTro(['can_bo_ap']), ['bat-dau', 'can-bo-ap', 'nguoi-dan']);
  assert.deepEqual(cuonChoVaiTro(['duyet_noi_dung']), ['bat-dau', 'duyet', 'can-bo-ap', 'nguoi-dan']);
  assert.deepEqual(cuonChoVaiTro(['ky_thuat']), ['bat-dau', 'ky-thuat', 'nguoi-dan']);
  assert.deepEqual(cuonChoVaiTro(['chu_the_ocop']), ['bat-dau', 'ocop']);
  assert.deepEqual(cuonChoVaiTro([]), ['bat-dau']);
  assert.equal(cuonChoVaiTro(['quan_tri_xa']).length, 7);
  assert.deepEqual(cuonChoVaiTro(['can_bo_ap', 'chu_the_ocop']), ['bat-dau', 'can-bo-ap', 'ocop', 'nguoi-dan']);
});

test('nút Hướng dẫn trên từng trang trỏ tới mục có thật và tài khoản được xem', () => {
  const ds = cacCuon(XA, DC);
  const trang = ['tong-quan', 'hang-cho', 'de-nghi', 'ap-cua-toi', 'noi-dung', 'sach', 'diem', 'san-pham', 'tuyen', 'man-hinh', 'lich-phat', 'giao-dien', 'thong-ke', 'ap', 'nhat-ky', 'cua-toi'];
  const vai = [['quan_tri_xa'], ['duyet_noi_dung'], ['can_bo_ap'], ['ky_thuat'], ['chu_the_ocop']];
  for (const v of vai) for (const t of trang) {
    const { cuon, muc } = mucChoTrang(t, v);
    assert.ok(cuonChoVaiTro(v).includes(cuon), `${v} ${t}`);
    if (muc) assert.ok(ds.find((c) => c.ma === cuon)!.muc.some((m) => m.id === muc), `${t} → ${cuon}#${muc}`);
  }
  assert.deepEqual(mucChoTrang('man-hinh', ['can_bo_ap']), { cuon: 'can-bo-ap', muc: 'man-hinh-ap' });
  assert.deepEqual(mucChoTrang('man-hinh', ['ky_thuat']), { cuon: 'ky-thuat', muc: 'ds-man-hinh' });
  // Cán bộ duyệt có menu Lịch phát, Tuyến, Hồ sơ, Nhật ký: nút Hướng dẫn phải tới đúng mục, không về đầu cuốn.
  for (const t of ['lich-phat', 'tuyen', 'ap', 'nhat-ky', 'thong-ke', 'san-pham']) assert.equal(mucChoTrang(t, ['duyet_noi_dung']).cuon, 'duyet', t);
  assert.deepEqual(mucChoTrang('san-pham', ['quan_tri_xa']), { cuon: 'quan-tri', muc: 'chu-the' });
  assert.deepEqual(mucChoTrang('lich-phat', ['ky_thuat']), { cuon: 'ky-thuat', muc: 'lich-thong-ke' });
});

test('tìm không dấu', () => {
  const kq = timTrongHuongDan(cacCuon(XA, DC), 'ma kich hoat');
  assert.ok(kq.some((k) => k.cuon.ma === 'ky-thuat' && k.muc.id === 'them-man-hinh'));
  assert.deepEqual(timTrongHuongDan(cacCuon(XA, DC), '   '), []);
  // Có mục chứa nguyên cụm "chi duong" thì không lẫn các mục chỉ có "chỉ" và "đường" rời nhau.
  const cd = timTrongHuongDan(cacCuon(XA, DC), 'chi duong');
  assert.ok(cd.length > 0 && cd.every((k) => boDau(chuCuaMuc(k.muc)).replace(/\s+/g, ' ').includes('chi duong')));
  assert.ok(!cd.some((k) => k.muc.id === 'lich-phat'));
  assert.match(cd[0]!.muc.tieuDe, /chỉ đường/i);
});

test('cuốn Người dân dùng riêng trùng với cuốn trong bộ đầy đủ', () => {
  assert.deepEqual(cuonNguoiDan(XA, DC), cacCuon(XA, DC)[1]);
});
