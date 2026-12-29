import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiContext } from './ApContext';
import type { Api } from './api';
import { BangKhoangCach } from './BangKhoangCach';
import { BieuMauNoiDung } from './CacBieuMau';
import { TUONG_TAC_MAC_DINH, type NoiDung, type Toi } from './kieu';

const toi: Toi = { id: 'a', ho_ten: 'Cán bộ ấp', vai_tro: ['can_bo_ap'], ap_ma: 'nga-sau', ap_id: 1, ap_ten: 'Ấp Ngã Sáu' };

describe('biểu mẫu sự kiện (Lịch của ấp)', () => {
  function dung() {
    const tao = vi.fn(async (b: unknown) => ({ id: 5, ...(b as object) }) as NoiDung);
    const api = { dsAp: async () => [{ id: 1, ma: 'nga-sau', ten: 'Ấp Ngã Sáu', thu_tu: 1 }], noiDung: { tao, sua: vi.fn() } } as unknown as Api;
    const xong = vi.fn();
    render(<ApiContext.Provider value={{ api, toi }}><BieuMauNoiDung cu={null} onXong={xong} onHuy={() => undefined} /></ApiContext.Provider>);
    return { tao, xong };
  }
  it('bắt buộc giờ bắt đầu, kết thúc sau bắt đầu; gửi đủ thời gian, địa điểm', async () => {
    const { tao, xong } = dung();
    fireEvent.change(screen.getByLabelText('Loại nội dung'), { target: { value: 'su_kien' } });
    fireEvent.change(screen.getByLabelText(/^Tiêu đề/), { target: { value: 'Họp dân ấp quý I' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    expect(await screen.findByText('Sự kiện cần có thời gian bắt đầu.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Bắt đầu/), { target: { value: '2027-01-05T19:00' } });
    fireEvent.change(screen.getByLabelText(/^Kết thúc/), { target: { value: '2027-01-05T18:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    expect(await screen.findByText('Thời gian kết thúc phải sau thời gian bắt đầu.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Kết thúc/), { target: { value: '2027-01-05T21:00' } });
    fireEvent.change(screen.getByLabelText(/^Địa điểm/), { target: { value: ' Nhà văn hóa ấp ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    await waitFor(() => expect(xong).toHaveBeenCalled());
    const b = tao.mock.calls[0]![0] as Record<string, unknown>;
    expect(b).toMatchObject({ loai: 'su_kien', dia_diem: 'Nhà văn hóa ấp' });
    expect(new Date(b.bat_dau as string).getTime()).toBeLessThan(new Date(b.ket_thuc as string).getTime());
  });
  it('loại khác không gửi thời gian sự kiện', async () => {
    const { tao, xong } = dung();
    fireEvent.change(screen.getByLabelText(/^Tiêu đề/), { target: { value: 'Tin thông báo' } });
    expect(screen.queryByLabelText(/^Bắt đầu/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    await waitFor(() => expect(xong).toHaveBeenCalled());
    expect(tao.mock.calls[0]![0]).toMatchObject({ loai: 'tin', bat_dau: null, ket_thuc: null, dia_diem: '' });
  });
});

describe('bảng khoảng cách radar trực tiếp', () => {
  it('chưa bật nhật ký: hướng dẫn bật, không gọi máy chủ', () => {
    const nhatKyCamBien = vi.fn();
    render(<ApiContext.Provider value={{ api: { nhatKyCamBien } as unknown as Api, toi }}><BangKhoangCach manHinhId={1} tt={TUONG_TAC_MAC_DINH} dangBat={false} /></ApiContext.Provider>);
    expect(screen.getByText(/Ghi nhật ký thử nghiệm/)).toBeTruthy();
    expect(nhatKyCamBien).not.toHaveBeenCalled();
  });
  it('hiện khoảng cách, tầng mới nhất và sự kiện đổi tầng; lần sau chỉ hỏi phần mới', async () => {
    const bay = Date.now();
    const iso = (s: number) => new Date(bay - s * 1000).toISOString();
    const nhatKyCamBien = vi.fn(async (_id: number, sau: number) => ({ bat: true, su_kien: sau ? [] : [
      { id: 1, luc: iso(20), su_kien: 'doc', tang: 1, khoang_cach_m: 3.2 },
      { id: 2, luc: iso(10), su_kien: 'doi_tang', tang: 2, khoang_cach_m: 1 },
      { id: 3, luc: iso(5), su_kien: 'doc', tang: 2, khoang_cach_m: 0.9 },
    ] }));
    render(<ApiContext.Provider value={{ api: { nhatKyCamBien } as unknown as Api, toi }}><BangKhoangCach manHinhId={7} tt={TUONG_TAC_MAC_DINH} dangBat /></ApiContext.Provider>);
    expect(await screen.findByText('0,9 m')).toBeTruthy();
    expect(screen.getAllByText('2 · Mời').length).toBeGreaterThan(0);
    expect(screen.getByText('Sang tầng 2 · Mời')).toBeTruthy();
    expect(nhatKyCamBien).toHaveBeenCalledWith(7, 0, 10);
  });
});
