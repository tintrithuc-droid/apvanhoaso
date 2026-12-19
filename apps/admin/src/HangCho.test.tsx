import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiContext } from './ApContext';
import { HangCho } from './HangCho';
import type { Api } from './api';
import type { NoiDung, Toi } from './kieu';

const mau = (id: number, nguoi_gui = 'cb1'): NoiDung => ({
  id, loai: 'tin', tieu_de: `Tin số ${id}`, tom_tat: '', than_bai: 'Nội dung', ap_id: 1, ap_ma: 'ap-mot',
  trang_thai: 'cho_duyet', ly_do: null, nguoi_gui, nguoi_gui_ten: 'Cán bộ ấp Một', nguoi_sua_cuoi: null, nguoi_duyet: null,
  ngay_duyet: null, lich_dang: null, lich_go: null, ngon_ngu: 'vi', ai_ho_tro: false,
  ngay_tao: '2026-12-19T01:00:00Z', ngay_sua: '2026-12-19T01:00:00Z',
});
const toi: Toi = { id: 'dv', ho_ten: 'Người duyệt', vai_tro: ['duyet_noi_dung'], ap_ma: null, ap_id: null };

function dung(ds: NoiDung[]) {
  let hienTai = [...ds];
  const api = {
    hangCho: vi.fn(async () => hienTai),
    duyet: vi.fn(async (id: number) => { hienTai = hienTai.filter((n) => n.id !== id); return mau(id); }),
    traLai: vi.fn(async (id: number) => { hienTai = hienTai.filter((n) => n.id !== id); return mau(id); }),
  } as unknown as Api;
  render(<ApiContext.Provider value={{ api, toi }}><HangCho /></ApiContext.Provider>);
  return api;
}

describe('Hàng chờ duyệt', () => {
  it('hiện trạng thái rỗng khi không có gì chờ', async () => {
    dung([]);
    expect(await screen.findByText('Không còn nội dung chờ duyệt.')).toBeInTheDocument();
  });

  it('duyệt một nội dung thì biến khỏi hàng chờ và có thông báo', async () => {
    const api = dung([mau(1), mau(2)]);
    const the = (await screen.findByText('Tin số 1')).closest('li')!;
    await userEvent.click(within(the).getByRole('button', { name: 'Duyệt' }));
    expect(api.duyet).toHaveBeenCalledWith(1);
    expect(await screen.findByRole('status')).toHaveTextContent('Đã duyệt và đăng: Tin số 1');
    expect(screen.queryByText('Tin số 1')).not.toBeInTheDocument();
  });

  it('trả lại bắt buộc nhập lý do', async () => {
    const api = dung([mau(3)]);
    const the = (await screen.findByText('Tin số 3')).closest('li')!;
    await userEvent.click(within(the).getByRole('button', { name: 'Trả lại' }));
    const hop = await screen.findByRole('dialog', { name: 'Trả lại nội dung' });
    await userEvent.click(within(hop).getByRole('button', { name: 'Trả lại' }));
    expect(within(hop).getByRole('alert')).toHaveTextContent('tối thiểu 5 ký tự');
    expect(api.traLai).not.toHaveBeenCalled();
    await userEvent.type(within(hop).getByLabelText(/Lý do trả lại/), 'Thiếu ảnh minh họa');
    await userEvent.click(within(hop).getByRole('button', { name: 'Trả lại' }));
    expect(api.traLai).toHaveBeenCalledWith(3, 'Thiếu ảnh minh họa');
  });

  it('không cho người tạo tự duyệt', async () => {
    const api = dung([mau(4, 'dv')]);
    const the = (await screen.findByText('Tin số 4')).closest('li')!;
    const nut = within(the).getByRole('button', { name: 'Duyệt' });
    expect(nut).toHaveAttribute('aria-disabled', 'true');
    expect(nut).toHaveAccessibleDescription(/cần người duyệt khác/);
    await userEvent.click(nut);
    expect(api.duyet).not.toHaveBeenCalled();
  });
});
