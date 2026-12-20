import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiContext } from './ApContext';
import { HangCho } from './HangCho';
import type { Api } from './api';
import type { Kieu, MucCho, Toi } from './kieu';

const mau = (id: number, nguoi_gui = 'cb1', kieu: Kieu = 'noi_dung'): MucCho => ({
  kieu, id, loai: kieu === 'noi_dung' ? 'tin' : kieu === 'diem' ? 'du_lich' : 'ocop', tieu_de: `Mục số ${id}`, tom_tat: '',
  ap_id: 1, ap_ten: 'Ấp Ngã Sáu', nguoi_gui, nguoi_gui_ten: 'Cán bộ ấp', nguoi_sua_cuoi: null,
  ngay_sua: '2026-12-19T01:00:00Z', du_lieu_mau: false,
});
const toi: Toi = { id: 'dv', ho_ten: 'Người duyệt', vai_tro: ['duyet_noi_dung'], ap_ma: null, ap_id: null };

function dung(ds: MucCho[]) {
  let hienTai = [...ds];
  const bo = () => ({
    duyet: vi.fn(async (id: number) => { hienTai = hienTai.filter((n) => n.id !== id); return {}; }),
    traLai: vi.fn(async (id: number) => { hienTai = hienTai.filter((n) => n.id !== id); return {}; }),
  });
  const api = { hangCho: vi.fn(async () => hienTai), noiDung: bo(), diem: bo(), sanPham: bo() };
  render(<ApiContext.Provider value={{ api: api as unknown as Api, toi }}><HangCho /></ApiContext.Provider>);
  return api;
}

describe('Hàng chờ duyệt', () => {
  it('hiện trạng thái rỗng khi không có gì chờ', async () => {
    dung([]);
    expect(await screen.findByText('Không còn mục nào chờ duyệt.')).toBeInTheDocument();
  });

  it('gộp ba loại và lọc theo loại', async () => {
    dung([mau(1), mau(2, 'cb1', 'diem'), mau(3, 'cb1', 'san_pham')]);
    await screen.findByText('Mục số 1');
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    await userEvent.click(screen.getByRole('button', { name: /Điểm bản đồ/ }));
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('Mục số 2')).toBeInTheDocument();
  });

  it('duyệt một mục thì biến khỏi hàng chờ, gọi đúng loại và có thông báo', async () => {
    const api = dung([mau(1), mau(2, 'cb1', 'diem')]);
    const the = (await screen.findByText('Mục số 2')).closest('li')!;
    await userEvent.click(within(the).getByRole('button', { name: 'Duyệt' }));
    expect(api.diem.duyet).toHaveBeenCalledWith(2);
    expect(api.noiDung.duyet).not.toHaveBeenCalled();
    expect(await screen.findByRole('status')).toHaveTextContent('Đã duyệt và đăng: Mục số 2');
    expect(screen.queryByText('Mục số 2')).not.toBeInTheDocument();
  });

  it('trả lại bắt buộc nhập lý do', async () => {
    const api = dung([mau(3)]);
    const the = (await screen.findByText('Mục số 3')).closest('li')!;
    await userEvent.click(within(the).getByRole('button', { name: 'Trả lại' }));
    const hop = await screen.findByRole('dialog', { name: 'Trả lại để sửa' });
    await userEvent.click(within(hop).getByRole('button', { name: 'Trả lại' }));
    expect(within(hop).getByRole('alert')).toHaveTextContent('tối thiểu 5 ký tự');
    expect(api.noiDung.traLai).not.toHaveBeenCalled();
    await userEvent.type(within(hop).getByLabelText(/Lý do trả lại/), 'Thiếu ảnh minh họa');
    await userEvent.click(within(hop).getByRole('button', { name: 'Trả lại' }));
    expect(api.noiDung.traLai).toHaveBeenCalledWith(3, 'Thiếu ảnh minh họa');
  });

  it('không cho người tạo tự duyệt', async () => {
    const api = dung([mau(4, 'dv')]);
    const the = (await screen.findByText('Mục số 4')).closest('li')!;
    const nut = within(the).getByRole('button', { name: 'Duyệt' });
    expect(nut).toHaveAttribute('aria-disabled', 'true');
    expect(nut).toHaveAccessibleDescription(/cần người duyệt khác/);
    await userEvent.click(nut);
    expect(api.noiDung.duyet).not.toHaveBeenCalled();
  });
});
