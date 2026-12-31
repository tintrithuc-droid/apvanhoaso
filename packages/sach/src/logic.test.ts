import { describe, expect, it } from 'vitest';
import { boDau, catVua, laSachMoi, matCuaTrang, nhanViTri, nhomTheoKe, timSach, toDam, trangCuaMat, type MatGiay } from './logic';

const ke = [{ id: 1, ten: 'Quê hương – Lịch sử', thu_tu: 1 }, { id: 2, ten: 'Kỹ năng số', thu_tu: 2 }, { id: 3, ten: 'Thiếu nhi', thu_tu: 3 }];
const bay = new Date('2026-12-30T08:00:00Z');
const sach = [
  { id: 1, tieu_de: 'Ngã Sáu – nơi sáu dòng kênh gặp nhau', tac_gia: 'Tri Thức biên soạn', ke_id: 1, anh_bia: null, ngay_duyet: '2026-12-20T00:00:00Z' },
  { id: 2, tieu_de: 'Sổ tay người dân số', tac_gia: 'Tổ công nghệ số cộng đồng', ke_id: 2, anh_bia: null, ngay_duyet: '2026-10-01T00:00:00Z' },
  { id: 3, tieu_de: 'Phòng chống lừa đảo qua mạng', tac_gia: 'Công an xã', ke_id: 2, anh_bia: null, ngay_duyet: '2026-12-28T00:00:00Z' },
  { id: 4, tieu_de: 'Đường về quê', tac_gia: '', ke_id: null, anh_bia: null, ngay_duyet: '2025-01-01T00:00:00Z' },
  { id: 5, tieu_de: 'Sách kệ đã xóa', ke_id: 99, anh_bia: null, ngay_duyet: '2025-01-01T00:00:00Z' },
];

describe('tìm sách không dấu', () => {
  it('bỏ dấu tiếng Việt, đ thành d, giữ độ dài', () => {
    expect(boDau('Đường về Ngã Sáu')).toBe('duong ve nga sau');
    const nfd = 'Ngã Sáu'.normalize('NFD');
    expect(boDau(nfd)).toBe('nga sau');
    expect(boDau('Kỹ năng số').length).toBe('Kỹ năng số'.length);
  });
  it('gõ không dấu, nhiều từ, không theo thứ tự; tìm cả tác giả, tên kệ; tựa khớp xếp trước', () => {
    expect(timSach(sach, 'nga sau', ke).map((s) => s.id)).toEqual([1]);
    expect(timSach(sach, 'sau nga', ke).map((s) => s.id)).toEqual([1]);
    expect(timSach(sach, 'cong an', ke).map((s) => s.id)).toEqual([3]);
    expect(timSach(sach, 'ky nang so', ke).map((s) => s.id)).toEqual([2, 3]);
    expect(timSach(sach, 'so', ke)[0]!.id).toBe(2);
    expect(timSach(sach, 'duong', ke).map((s) => s.id)).toEqual([4]);
    expect(timSach(sach, 'an', ke).map((s) => s.id)).toEqual([3]);
    expect(timSach(sach, 'khong co sach nay', ke)).toEqual([]);
    expect(timSach(sach, '   ', ke)).toHaveLength(5);
  });
  it('tô đậm đúng chữ có dấu', () => {
    expect(toDam('Ngã Sáu – nơi', 'nga sau')).toEqual([
      { chu: 'Ngã', khop: true }, { chu: ' ', khop: false }, { chu: 'Sáu', khop: true }, { chu: ' – nơi', khop: false }]);
    expect(toDam('Sổ tay', '')).toEqual([{ chu: 'Sổ tay', khop: false }]);
  });
});

describe('chia kệ', () => {
  it('Sách mới (30 ngày) đầu tiên, kệ theo thứ tự, sách chưa xếp kệ hoặc kệ đã xóa vào Sách khác, kệ trống ẩn', () => {
    const n = nhomTheoKe(ke, sach, bay);
    expect(n.map((x) => x.ten)).toEqual(['Sách mới', 'Quê hương – Lịch sử', 'Kỹ năng số', 'Sách khác']);
    expect(n[0]!.sach.map((s) => s.id)).toEqual([3, 1]);
    expect(n[2]!.sach.map((s) => s.id)).toEqual([3, 2]);
    expect(n[3]!.sach.map((s) => s.id).sort()).toEqual([4, 5]);
    expect(laSachMoi({ ngay_duyet: null }, bay)).toBe(false);
  });
  it('xã chưa có kệ nào: một kệ "Tất cả sách"', () => {
    const n = nhomTheoKe([], sach.slice(3), bay);
    expect(n.map((x) => x.ten)).toEqual(['Tất cả sách']);
  });
});

describe('số trang', () => {
  const mat: MatGiay[] = [
    { loai: 'bia', trang: 0, vanBan: '' },
    { loai: 'noi', trang: 1, vanBan: 'a' }, { loai: 'noi', trang: 1, vanBan: 'b' },
    { loai: 'noi', trang: 2, vanBan: 'c' }, { loai: 'noi', trang: 3, vanBan: 'd' },
    { loai: 'trong', trang: 3, vanBan: '' }, { loai: 'bia_sau', trang: 3, vanBan: '' },
  ];
  it('nhãn theo số trang người soạn (trang dài chia nhiều mặt vẫn cùng số)', () => {
    expect(nhanViTri(mat, 0, true, 3)).toBe('Bìa sách');
    expect(nhanViTri(mat, 1, true, 3)).toBe('Trang 1 / 3');
    expect(nhanViTri(mat, 3, true, 3)).toBe('Trang 2–3 / 3');
    expect(nhanViTri(mat, 3, false, 3)).toBe('Trang 2 / 3');
    expect(nhanViTri(mat, 5, true, 3)).toBe('Hết sách');
    expect(nhanViTri(mat, 6, true, 3)).toBe('Bìa sau');
  });
  it('mã QR đọc tiếp: trang n là mặt nào, mặt nào là trang mấy', () => {
    expect(matCuaTrang(mat, 2)).toBe(3);
    expect(matCuaTrang(mat, 99)).toBe(0);
    expect(trangCuaMat(mat, 0)).toBe(1);
    expect(trangCuaMat(mat, 2)).toBe(1);
    expect(trangCuaMat(mat, 6)).toBe(3);
  });
  it('cắt đoạn văn tại ranh giới từ', () => {
    const [dau, sau] = catVua('một hai ba bốn năm', (x) => x.length <= 10);
    expect(dau).toBe('một hai ba');
    expect(sau).toBe('bốn năm');
    expect(catVua('dài', () => false)).toEqual(['', 'dài']);
  });
});
