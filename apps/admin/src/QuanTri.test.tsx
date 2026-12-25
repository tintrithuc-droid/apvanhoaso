import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { menuTheoVaiTro, trangMacDinh } from './App';
import { LatTrang } from './LatTrang';
import { tieuChi } from './TongQuan';
import type { DongTongQuan, Toi, TrangSach } from './kieu';

const xa: Toi = { id: 'x', ho_ten: 'Quản trị xã', vai_tro: ['quan_tri_xa'], ap_ma: null, ap_id: null };
const ap: Toi = { id: 'a', ho_ten: 'Cán bộ ấp', vai_tro: ['can_bo_ap'], ap_ma: 'nga-sau', ap_id: 1, ap_ten: 'Ấp Ngã Sáu' };
const duong = (t: Toi) => menuTheoVaiTro(t).flatMap((n) => n.muc.map((m) => m.duong));

describe('Phân quyền menu hai cấp', () => {
  it('cấp xã có tổng quan, hàng chờ, hồ sơ ấp, nhật ký', () => {
    expect(duong(xa)).toEqual(['tong-quan', 'hang-cho', 'de-nghi', 'noi-dung', 'sach', 'diem', 'san-pham', 'tuyen',
      'man-hinh', 'lich-phat', 'giao-dien', 'thong-ke', 'ap', 'nhat-ky']);
    expect(trangMacDinh(xa)).toBe('tong-quan');
  });
  it('cấp ấp chỉ có trang ấp mình và các mục soạn, không có duyệt hay nhật ký', () => {
    expect(duong(ap)).toEqual(['ap-cua-toi', 'noi-dung', 'sach', 'diem', 'san-pham', 'man-hinh', 'thong-ke']);
    expect(trangMacDinh(ap)).toBe('ap-cua-toi');
  });
  it('cán bộ chỉ duyệt nội dung không có mục Màn hình (API không cho xem danh sách), vẫn có lịch phát và thống kê', () => {
    const dn = { ...xa, vai_tro: ['duyet_noi_dung' as const] };
    expect(duong(dn)).toEqual(['tong-quan', 'hang-cho', 'de-nghi', 'noi-dung', 'sach', 'diem', 'san-pham', 'tuyen',
      'lich-phat', 'thong-ke', 'ap', 'nhat-ky']);
  });
  it('tài khoản chưa phân quyền không có menu', () => {
    expect(menuTheoVaiTro({ ...ap, vai_tro: [] })).toEqual([]);
  });
  it('kỹ thuật quản lý màn hình, lịch phát, thống kê; không có giao diện, không có duyệt', () => {
    const kt = { ...ap, ap_id: null, vai_tro: ['ky_thuat' as const] };
    expect(duong(kt)).toEqual(['man-hinh', 'lich-phat', 'thong-ke']);
    expect(trangMacDinh(kt)).toBe('man-hinh');
  });
  it('chủ thể OCOP chỉ có trang cơ sở, sản phẩm của mình', () => {
    const ct = { ...ap, ap_id: null, vai_tro: ['chu_the_ocop' as const] };
    expect(duong(ct)).toEqual(['cua-toi']);
    expect(trangMacDinh(ct)).toBe('cua-toi');
  });
});

describe('Tiêu chí hoàn thiện dữ liệu ấp', () => {
  it('đếm đúng 5 tiêu chí', () => {
    const d = { co_gioi_thieu: true, co_vi_tri: true, noi_dung_da_dang: 2, diem_da_dang: 0, san_pham_da_dang: 1 } as DongTongQuan;
    expect(tieuChi(d).filter((c) => c.dat)).toHaveLength(4);
  });
});

describe('Sách lật trang', () => {
  const trang: TrangSach[] = Array.from({ length: 5 }, (_, i) => ({ tieu_de: `Trang ${i + 1}`, noi_dung: 'x', anh: null, chu_thich: '' }));
  it('lật bằng nút và phím mũi tên, dừng ở trang cuối', () => {
    render(<LatTrang trang={trang} ten="Sách thử" />);
    expect(screen.getByText('Trang 1–2 / 5')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Trang sau/ }));
    expect(screen.getByText('Trang 3–4 / 5')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('region', { name: 'Sách thử' }), { key: 'ArrowRight' });
    expect(screen.getByText('Trang 5 / 5')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Trang sau/ })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('region', { name: 'Sách thử' }), { key: 'ArrowLeft' });
    expect(screen.getByText('Trang 3–4 / 5')).toBeInTheDocument();
  });
  it('sách rỗng báo chưa có trang', () => {
    render(<LatTrang trang={[]} ten="Rỗng" />);
    expect(screen.getByText('Sách chưa có trang nào.')).toBeInTheDocument();
  });
});
