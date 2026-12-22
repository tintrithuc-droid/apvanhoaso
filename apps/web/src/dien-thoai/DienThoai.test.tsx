import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { xoaBoNho } from '../api';
import { KhungDienThoai } from './Khung';

const DU: Record<string, unknown> = {
  '/api/v1/ap': [{ id: 1, ma: 'nga-sau', ten: 'Ấp Ngã Sáu', thu_tu: 1 }],
  '/api/v1/noi-dung?loai=tin&so_luong=6': [{ id: 7, loai: 'tin', tieu_de: 'Tin họp dân', tom_tat: '', than_bai: 'Nội dung', ngay_duyet: '2026-12-19T00:00:00Z', anh_bia: null }],
  '/api/v1/san-pham': [{ id: 3, ten: 'Bưởi Năm Roi', chu_the: 'HTX', ap_id: 1, ap_ten: 'Ấp Ngã Sáu', diem_id: null, hang_sao: 4, nam_cong_nhan: 2025, mua_vu: '', mo_ta: '', gia_tham_khao: '', anh_bia: null, lien_he: null }],
  '/api/v1/diem': { features: [] },
  '/api/v1/san-pham/3': { id: 3, ten: 'Bưởi Năm Roi', chu_the: 'HTX', ap_id: 1, ap_ten: 'Ấp Ngã Sáu', diem_id: null, hang_sao: 4, nam_cong_nhan: 2025, mua_vu: 'Quanh năm', mo_ta: 'Ngon', gia_tham_khao: '', anh_bia: null, lien_he: '0909 123 456' },
};
const dv = { ma: 'chau-thanh', ten: 'Xã Châu Thành', loai: 'xa' as const, ten_goi_co_so: 'ấp', giao_dien: 'A' as const, logo: null };

beforeEach(() => {
  xoaBoNho();
  window.history.replaceState(null, '', '/');
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('thong-ke')) return new Response(null, { status: 204 });
    const du = DU[url];
    return du === undefined ? new Response('{}', { status: 404 }) : new Response(JSON.stringify(du), { status: 200, headers: { 'content-type': 'application/json' } });
  }));
  Object.defineProperty(navigator, 'sendBeacon', { value: () => true, configurable: true });
});

describe('trang điện thoại', () => {
  it('trang chủ hiện tin, đặc sản, ấp; bấm sản phẩm mở chi tiết có nút gọi', async () => {
    render(<KhungDienThoai dv={dv} />);
    expect(await screen.findByText('Tin họp dân')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ấp Ngã Sáu' })).toHaveAttribute('href', '/ap/nga-sau');
    expect(screen.getByRole('navigation', { name: 'Điều hướng chính' })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('link', { name: /Bưởi Năm Roi/ }));
    expect(await screen.findByRole('heading', { name: 'Bưởi Năm Roi' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/san-pham/3');
    expect(screen.getByRole('link', { name: /Gọi/ })).toHaveAttribute('href', 'tel:0909123456');
  });
  it('đổi sang tiếng Anh', async () => {
    render(<KhungDienThoai dv={dv} />);
    await userEvent.click(screen.getByRole('button', { name: 'EN – Đổi sang tiếng Anh' }));
    expect(screen.getByRole('link', { name: 'Map' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'VI – Switch to Vietnamese' }));
  });
  it('đường dẫn lạ báo không tìm thấy', async () => {
    window.history.replaceState(null, '', '/khong-co');
    render(<KhungDienThoai dv={dv} />);
    expect(screen.getByRole('heading', { name: 'Không tìm thấy trang' })).toBeInTheDocument();
  });
});
