import { describe, expect, it } from 'vitest';
import { dangHien, demThem, dsPhatCho, hopNhat, lichDangPhat, trongGioBat, type DuLieuMay, type GoiDongBo, type LichPhat, type MucDem } from './may-tram';
import { kho } from './kho';

const nd = (id: number, ngay: string, them: object = {}) => ({ id, loai: 'tin', tieu_de: `Bài ${id}`, tom_tat: '', than_bai: '', ngay_duyet: ngay, anh_bia: null, ...them }) as never;
const goi = (p: Partial<GoiDongBo>): GoiDongBo => ({
  moc: '2026-12-20T00:00:00Z', don_vi: { ma: 'x', ten: 'Xã X', loai: 'xa', ten_goi_co_so: 'ấp', logo: null }, man_hinh: { id: 1, ten: 'MH', ap_id: 1 },
  cau_hinh: {} as never, giao_dien: 'A', ap: [], noi_dung: [], trang_sach: [], diem: [], san_pham: [], tuyen: [], lich_phat: [],
  con_lai: { noi_dung: [], diem: [], san_pham: [], tuyen: [] }, ...p,
});
const lich = (p: Partial<LichPhat>): LichPhat => ({ id: 1, ten: 'L', tu_ngay: null, den_ngay: null, gio_bat_dau: '00:00', gio_ket_thuc: '23:59', ngay_trong_tuan: [1, 2, 3, 4, 5, 6, 7], noi_dung_ids: [], che_do: 'xen_ke', uu_tien: 0, ...p });
// 2026-12-21 là thứ Hai; 09:00 giờ Việt Nam = 02:00 UTC.
const T2_9H = new Date('2026-12-21T02:00:00Z');

describe('gộp gói đồng bộ', () => {
  it('kệ sách: lấy theo gói mới; máy chủ cũ chưa gửi thì giữ kệ đã lưu (hoặc rỗng)', () => {
    const ke = [{ id: 1, ten: 'Thiếu nhi', thu_tu: 1 }];
    expect(hopNhat(undefined, goi({})).ke_sach).toEqual([]);
    const a = hopNhat(undefined, goi({ ke_sach: ke }));
    expect(a.ke_sach).toEqual(ke);
    expect(hopNhat(a, goi({})).ke_sach).toEqual(ke);
    expect(hopNhat(a, goi({ ke_sach: [] })).ke_sach).toEqual([]);
  });
  it('thêm, sửa, xóa theo danh sách còn lại; thay trang sách', () => {
    const lan1 = hopNhat(undefined, goi({
      noi_dung: [nd(1, 'a'), nd(2, 'b', { loai: 'sach' })], con_lai: { noi_dung: [1, 2], diem: [], san_pham: [], tuyen: [] },
      trang_sach: [{ noi_dung_id: 2, so_trang: 1, tieu_de: 'cũ', noi_dung: '', anh: null, chu_thich: '' }],
    }));
    expect(lan1.noi_dung.map((x) => x.id)).toEqual([1, 2]);
    const lan2 = hopNhat(lan1, goi({
      noi_dung: [nd(2, 'b', { loai: 'sach', tieu_de: 'Sửa' }), nd(3, 'c')], con_lai: { noi_dung: [2, 3], diem: [], san_pham: [], tuyen: [] },
      trang_sach: [{ noi_dung_id: 2, so_trang: 1, tieu_de: 'mới', noi_dung: '', anh: null, chu_thich: '' }],
    }));
    expect(lan2.noi_dung.map((x) => x.id).sort()).toEqual([2, 3]);
    expect(lan2.noi_dung.find((x) => x.id === 2)!.tieu_de).toBe('Sửa');
    expect(lan2.trang_sach.map((t) => t.tieu_de)).toEqual(['mới']);
    const lan3 = hopNhat(lan2, goi({ con_lai: { noi_dung: [3], diem: [], san_pham: [], tuyen: [] } }));
    expect(lan3.trang_sach).toEqual([]);
  });
});

describe('lịch phát và giờ bật', () => {
  it('chọn lịch ưu tiên cao nhất đang hiệu lực theo ngày, thứ, giờ Việt Nam', () => {
    const ds = [lich({ id: 1, uu_tien: 1 }), lich({ id: 2, uu_tien: 9, ngay_trong_tuan: [6, 7] }), lich({ id: 3, uu_tien: 5, gio_bat_dau: '08:00', gio_ket_thuc: '10:00' }),
      lich({ id: 4, uu_tien: 50, den_ngay: '2026-12-20' })];
    expect(lichDangPhat(ds, T2_9H)!.id).toBe(3);
    expect(lichDangPhat(ds, new Date('2026-12-21T05:00:00Z'))!.id).toBe(1);
    expect(lichDangPhat([], T2_9H)).toBeNull();
  });
  it('giờ bật tắt, kể cả qua nửa đêm', () => {
    expect(trongGioBat({ gio_bat: '06:00', gio_tat: '21:30' }, T2_9H)).toBe(true);
    expect(trongGioBat({ gio_bat: '06:00', gio_tat: '21:30' }, new Date('2026-12-21T15:00:00Z'))).toBe(false);
    expect(trongGioBat({ gio_bat: '18:00', gio_tat: '02:00' }, new Date('2026-12-21T17:30:00Z'))).toBe(true);
  });
  it('chỉ phát nội dung trong lịch; xen kẽ với tin mới; bỏ bài hết hạn đăng', () => {
    const du = { ...goi({}), noi_dung: [nd(1, '2026-12-19'), nd(2, '2026-12-18'), nd(3, '2026-12-17', { lich_go: '2026-12-20T00:00:00Z' })] } as DuLieuMay;
    expect(dangHien(du.noi_dung[2]!, T2_9H)).toBe(false);
    expect(dsPhatCho({ ...du, lich_phat: [lich({ noi_dung_ids: [2], che_do: 'chi_phat' })] }, T2_9H).map((x) => x.id)).toEqual([2]);
    expect(dsPhatCho({ ...du, lich_phat: [lich({ noi_dung_ids: [2] })] }, T2_9H).map((x) => x.id)).toEqual([2, 1]);
    expect(dsPhatCho(du, T2_9H).map((x) => x.id)).toEqual([1, 2]);
  });
});

describe('đếm lượt và kho trên máy', () => {
  it('cộng dồn theo ngày, loại, đối tượng', () => {
    const b: Record<string, MucDem> = {};
    demThem(b, 'xem_diem', 5, T2_9H); demThem(b, 'xem_diem', 5, T2_9H); demThem(b, 'luot_cham', 0, T2_9H);
    expect(Object.values(b)).toEqual([{ ngay: '2026-12-21', loai: 'xem_diem', doi_tuong_id: 5, so_luong: 2 }, { ngay: '2026-12-21', loai: 'luot_cham', so_luong: 1 }]);
  });
  it('ghi đọc xóa IndexedDB', async () => {
    await kho.ghi('k', { a: 1 });
    expect(await kho.doc('k')).toEqual({ a: 1 });
    await kho.xoaHet();
    expect(await kho.doc('k')).toBeUndefined();
  });
});
