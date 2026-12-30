import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiContext } from './ApContext';
import { LoiGoiApi, type Api } from './api';
import { QuanLyKe } from './QuanLyKe';
import { SoanSach } from './SoanSach';
import { XemSach } from './XemSach';
import { ghepChu } from './pdf-sach';
import type { KeSach, NoiDung, Toi, TrangSach } from './kieu';

vi.mock('./pdf-sach', async (goc) => ({
  ...(await goc<typeof import('./pdf-sach')>()),
  chuyenPdf: vi.fn(async (_t: File, onTrang: (t: { so: number; anh: Blob; chu: string }, tong: number) => Promise<void>) => {
    for (let i = 1; i <= 3; i++) await onTrang({ so: i, anh: new Blob(['x'], { type: 'image/webp' }), chu: `Chữ trang ${i}` }, 3);
    return 3;
  }),
}));

const toi: Toi = { id: 'x', ho_ten: 'Quản trị xã', vai_tro: ['quan_tri_xa'], ap_ma: null, ap_id: null };
const sach = { id: 4, loai: 'sach', tieu_de: 'Cẩm nang', tom_tat: '', than_bai: '', trang_thai: 'nhap', anh_bia: null, tac_gia: 'Tư pháp xã', kieu_sach: 'soan' } as unknown as NoiDung;
const trang: TrangSach[] = [
  { tieu_de: 'Một', noi_dung: 'Trang một.', anh: null, chu_thich: '' },
  { tieu_de: 'Hai', noi_dung: 'Trang hai.', anh: null, chu_thich: '' },
];
const boc = (api: Partial<Record<keyof Api, unknown>>, ui: React.ReactNode) =>
  render(<ApiContext.Provider value={{ api: api as unknown as Api, toi }}>{ui}</ApiContext.Provider>);

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 800, height: 600, left: 0, top: 0, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}) });
  window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as typeof window.matchMedia;
});
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe('Xem thử sách', () => {
  it('lật trang như bà con thấy, đóng thì về', () => {
    const onDong = vi.fn();
    render(<XemSach sach={sach} trang={trang} onDong={onDong} />);
    expect(screen.getByText('Bìa sách')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Trang sau'));
    expect(screen.getByText(/Trang 1/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Về soạn trang/ }));
    expect(onDong).toHaveBeenCalled();
  });
});

describe('Tải sách từ PDF', () => {
  it('ghép chữ của trang PDF: giữ xuống dòng, gộp khoảng trắng, cắt 5.000 ký tự', () => {
    expect(ghepChu([{ str: 'Xin  chào', hasEOL: true }, { str: '  bà con ', hasEOL: true }, { str: '', hasEOL: true }, { str: '', hasEOL: true }, { str: 'Hết' }])).toBe('Xin chào\nbà con\n\nHết');
    expect(ghepChu([{ str: 'a'.repeat(6000) }])).toHaveLength(5000);
  });

  it('mỗi trang PDF thành một ảnh tải lên (máy chủ bận thì chờ gửi tiếp), lưu kiểu ảnh trang', async () => {
    let lan = 0;
    const api = {
      trangSach: vi.fn(async () => []),
      taiAnh: vi.fn(async () => {
        lan++;
        if (lan === 2) throw new LoiGoiApi(429, 'qua_nhieu', 'Quá nhiều yêu cầu');
        return { duong_dan: `/api/v1/tep/${String(lan).padStart(32, 'a')}.webp`, kieu: 'image/webp', kich_thuoc: 1 };
      }),
      luuTrangSach: vi.fn(async () => ({ so_trang: 3 })),
    };
    const onDong = vi.fn();
    boc(api, <SoanSach sach={sach} onDong={onDong} />);
    await screen.findByText('0 trang');
    const nutPdf = screen.getByRole('button', { name: /Tải sách từ tệp PDF/ });
    expect(nutPdf).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /được phép phổ biến/ }));
    expect(nutPdf).toBeEnabled();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const tep = new File(['%PDF-1.4'], 'cam-nang.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('Chọn tệp PDF'), { target: { files: [tep] } });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/máy chủ đang bận/));
    await act(async () => { await vi.advanceTimersByTimeAsync(16_000); });
    await screen.findByText('3 trang');
    expect(api.taiAnh).toHaveBeenCalledTimes(4);
    expect(screen.getByRole('combobox')).toHaveValue('anh');
    expect(screen.getAllByLabelText(/Chữ trong trang/)[2]).toHaveValue('Chữ trang 3');
    vi.useRealTimers();
    await userEvent.click(screen.getByRole('button', { name: 'Lưu các trang' }));
    expect(api.luuTrangSach).toHaveBeenCalledWith(4, expect.arrayContaining([expect.objectContaining({ noi_dung: 'Chữ trang 1', anh: expect.stringMatching(/^\/api\/v1\/tep\//) })]), 'anh');
    expect(onDong).toHaveBeenCalledWith(true);
  });

  it('sách ảnh trang thiếu ảnh thì không cho lưu, báo rõ', async () => {
    const api = { trangSach: vi.fn(async () => trang), luuTrangSach: vi.fn() };
    boc(api, <SoanSach sach={sach} onDong={() => {}} />);
    await screen.findByText('2 trang');
    await userEvent.selectOptions(screen.getByRole('combobox'), 'anh');
    await userEvent.click(screen.getByRole('button', { name: 'Lưu các trang' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/trang nào cũng cần có ảnh/);
    expect(api.luuTrangSach).not.toHaveBeenCalled();
  });
});

describe('Quản lý kệ sách', () => {
  it('thêm, đổi tên, đổi thứ tự, xóa kệ (xác nhận, sách chuyển về Sách khác)', async () => {
    let ds: KeSach[] = [{ id: 1, ten: 'Kỹ năng số', thu_tu: 1, so_sach: 2 }, { id: 2, ten: 'Thiếu nhi', thu_tu: 2, so_sach: 0 }];
    const api = {
      keSach: vi.fn(async () => ds),
      themKeSach: vi.fn(async (b: { ten: string; thu_tu: number }) => { const k = { id: 3, ...b, so_sach: 0 }; ds = [...ds, k]; return k; }),
      suaKeSach: vi.fn(async (id: number, b: { ten: string; thu_tu: number }) => { ds = ds.map((k) => (k.id === id ? { ...k, ...b } : k)).sort((a, c) => a.thu_tu - c.thu_tu); return ds.find((k) => k.id === id)!; }),
      xoaKeSach: vi.fn(async (id: number) => { ds = ds.filter((k) => k.id !== id); }),
    };
    const onDoi = vi.fn();
    boc(api, <QuanLyKe onDoi={onDoi} />);
    await screen.findByText('Kỹ năng số');
    await userEvent.type(screen.getByLabelText('Tên kệ mới'), 'Truyện cổ tích');
    await userEvent.click(screen.getByRole('button', { name: /Thêm kệ/ }));
    expect(api.themKeSach).toHaveBeenCalledWith({ ten: 'Truyện cổ tích', thu_tu: 3 });
    await screen.findByText('Truyện cổ tích');
    await userEvent.click(screen.getByRole('button', { name: 'Đổi tên kệ Thiếu nhi' }));
    const o = screen.getByLabelText('Tên kệ');
    await userEvent.clear(o); await userEvent.type(o, 'Thiếu nhi – Truyện');
    await userEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(api.suaKeSach).toHaveBeenCalledWith(2, { ten: 'Thiếu nhi – Truyện', thu_tu: 2 });
    await userEvent.click(await screen.findByRole('button', { name: 'Đưa kệ Kỹ năng số xuống' }));
    await waitFor(() => expect(api.suaKeSach).toHaveBeenCalledWith(1, { ten: 'Kỹ năng số', thu_tu: 2 }));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await userEvent.click(await screen.findByRole('button', { name: 'Xóa kệ Kỹ năng số' }));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('2 sách trên kệ sẽ chuyển về kệ "Sách khác"'));
    await waitFor(() => expect(api.xoaKeSach).toHaveBeenCalledWith(1));
    expect(onDoi).toHaveBeenCalled();
  });
});
