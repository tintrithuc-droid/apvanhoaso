import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiContext } from './ApContext';
import type { Api } from './api';
import { BieuMauDiem } from './CacBieuMau';
import type { Diem, Toi } from './kieu';

const toi: Toi = { id: 'a', ho_ten: 'Cán bộ ấp', vai_tro: ['can_bo_ap'], ap_ma: 'nga-sau', ap_id: 1, ap_ten: 'Ấp Ngã Sáu' };
const cu = {
  id: 9, loai: 'du_lich', ten: 'Vườn trái cây', mo_ta: 'Vườn', ap_id: 1, ap_ma: 'nga-sau', dia_chi: '', vi_do: 9.93, kinh_do: 105.86,
  gio_mo_cua: '', lien_he: '', cong_khai_lien_he: false, anh_bia: '/api/v1/tep/bia.webp', nguon: '', trang_thai: 'nhap',
  ds_anh: [{ anh: '/api/v1/tep/a.webp', chu_thich: 'Lối vào', tac_gia: '' }, { anh: '/api/v1/tep/b.webp', chu_thich: '', tac_gia: '' }],
  noi_bat: 'Bưởi', phi_tham_quan: '', gui_xe: '', loi_xe_lan: 'chua_ro', gio_theo_ngay: { 1: '7h-11h' }, duong_vao: '',
} as unknown as Diem;

function dung() {
  const sua = vi.fn(async (_id: number, b: unknown) => ({ ...cu, ...(b as object) }) as Diem);
  const thuChiDuong = vi.fn(async () => ({
    nguon: 'osrm' as const, kieu: 'xe_may' as const, quang_duong_m: 2300, thoi_gian_giay: 360,
    buoc: [{ loai: 'xuat_phat', chi_dan: 'Đi về hướng bắc', quang_duong_m: 800 }, { loai: 'den_noi', chi_dan: 'Đến nơi', quang_duong_m: 0 }],
  }));
  const api = { dsAp: async () => [{ id: 1, ma: 'nga-sau', ten: 'Ấp Ngã Sáu', thu_tu: 1 }], diem: { sua, tao: vi.fn() }, thuChiDuong } as unknown as Api;
  const xong = vi.fn();
  render(<ApiContext.Provider value={{ api, toi }}><BieuMauDiem cu={cu} onXong={xong} onHuy={() => undefined} /></ApiContext.Provider>);
  return { sua, thuChiDuong, xong };
}

describe('biểu mẫu điểm: thông tin giới thiệu và chỉ đường', () => {
  it('sửa ảnh thêm, giờ từng ngày, phí, đường vào; gửi đủ mọi trường', async () => {
    const { sua, xong } = dung();
    fireEvent.change(screen.getByLabelText('Chú thích ảnh 2'), { target: { value: 'Mương nước' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đưa ảnh 2 lên trước' }));
    fireEvent.click(screen.getByRole('button', { name: 'Chép giờ Thứ Hai cho Thứ Ba đến Thứ Bảy' }));
    fireEvent.change(screen.getByLabelText('Chủ nhật'), { target: { value: 'Nghỉ' } });
    fireEvent.change(screen.getByLabelText('Phí tham quan'), { target: { value: 'Miễn phí' } });
    fireEvent.change(screen.getByLabelText('Lối đi cho xe lăn'), { target: { value: 'mot_phan' } });
    fireEvent.change(screen.getByLabelText(/^Đường vào/), { target: { value: 'Rẽ vào hẻm 3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(xong).toHaveBeenCalled());
    const b = sua.mock.calls[0]![1] as Record<string, unknown>;
    expect(b.ds_anh).toEqual([{ anh: '/api/v1/tep/b.webp', chu_thich: 'Mương nước', tac_gia: '' }, { anh: '/api/v1/tep/a.webp', chu_thich: 'Lối vào', tac_gia: '' }]);
    expect(b.gio_theo_ngay).toEqual({ 1: '7h-11h', 2: '7h-11h', 3: '7h-11h', 4: '7h-11h', 5: '7h-11h', 6: '7h-11h', 7: 'Nghỉ' });
    expect(b).toMatchObject({ phi_tham_quan: 'Miễn phí', gui_xe: '', loi_xe_lan: 'mot_phan', duong_vao: 'Rẽ vào hẻm 3', noi_bat: 'Bưởi' });
    // PUT cần đủ mọi trường (kể cả trường cũ).
    for (const k of ['loai', 'ten', 'mo_ta', 'ap_id', 'dia_chi', 'vi_do', 'kinh_do', 'gio_mo_cua', 'lien_he', 'cong_khai_lien_he', 'anh_bia', 'nguon']) expect(b).toHaveProperty(k);
  });
  it('cả tuần để trống thì gửi giờ theo ngày là null', async () => {
    const { sua, xong } = dung();
    fireEvent.change(screen.getByLabelText('Thứ Hai'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(xong).toHaveBeenCalled());
    expect((sua.mock.calls[0]![1] as Record<string, unknown>).gio_theo_ngay).toBeNull();
  });
  it('thử chỉ đường từ nhà văn hóa với tọa độ đang nhập', async () => {
    const { thuChiDuong } = dung();
    fireEvent.click(screen.getByRole('button', { name: 'Thử chỉ đường từ nhà văn hóa' }));
    expect(await screen.findByText('6 phút')).toBeInTheDocument();
    expect(screen.getByText(/Đi về hướng bắc/)).toBeInTheDocument();
    expect(thuChiDuong).toHaveBeenCalledWith({ ap_id: 1, vi_do: 9.93, kinh_do: 105.86, kieu: 'xe_may' });
  });
});
