import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DocSach, type GiongDoc } from './DocSach';
import { KeSach } from './KeSach';

const sach = {
  id: 7, tieu_de: 'Sổ tay người dân số', tac_gia: 'Tổ công nghệ số', anh_bia: null, kieu_sach: 'soan' as const,
  trang: [
    { so_trang: 1, tieu_de: 'Cài ứng dụng', noi_dung: 'Mở kho ứng dụng.\n\nTìm VNeID.', anh: null, chu_thich: '' },
    { so_trang: 2, tieu_de: 'Đăng nhập', noi_dung: 'Nhập số định danh.', anh: '/api/v1/anh-mau/a.svg', chu_thich: 'Màn hình đăng nhập' },
    { so_trang: 3, tieu_de: '', noi_dung: 'Hết.', anh: null, chu_thich: '' },
  ],
};

beforeEach(() => {
  // jsdom không dàn trang: giả kích thước vùng đặt sách, chọn lật phẳng (giảm chuyển động) cho kết quả cố định.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 800, height: 600, left: 0, top: 0, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}) });
  window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as typeof window.matchMedia;
});
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe('Đọc sách', () => {
  it('mở ở bìa, lật tới, lùi; số trang theo trang người soạn; báo lượt lật', () => {
    const onLat = vi.fn();
    const { container } = render(<DocSach sach={sach} onDong={() => {}} onLat={onLat} />);
    expect(screen.getByText('Bìa sách')).toBeInTheDocument();
    const hien = () => [...container.querySelectorAll<HTMLElement>('.ls-trang')].filter((e) => !e.hidden);
    expect(hien()).toHaveLength(1);
    fireEvent.click(screen.getByLabelText('Trang sau'));
    expect(screen.getByText('Trang 1 / 3')).toBeInTheDocument();
    expect(hien()[0]).toHaveTextContent('Cài ứng dụng');
    expect(onLat).toHaveBeenLastCalledWith(1);
    fireEvent.click(screen.getByLabelText('Trang sau'));
    expect(hien()[0]).toHaveTextContent('Màn hình đăng nhập');
    fireEvent.click(screen.getByLabelText('Trang trước'));
    expect(screen.getByText('Trang 1 / 3')).toBeInTheDocument();
    // Tổng mặt chẵn: bìa + 3 trang + 1 trang trắng + bìa sau.
    expect(container.querySelectorAll('.ls-trang')).toHaveLength(6);
  });

  it('chế độ 2 trang mở đôi, đổi được sang 1 trang mà giữ trang đang đọc', () => {
    const { container } = render(<DocSach sach={sach} haiTrang choDoiKieu trangDau={2} onDong={() => {}} />);
    expect(screen.getByText('Trang 1–2 / 3')).toBeInTheDocument();
    expect([...container.querySelectorAll<HTMLElement>('.ls-trang')].filter((e) => !e.hidden)).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: /Xem 1 trang/ }));
    expect(screen.getByText('Trang 1 / 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xem 2 trang/ })).toBeInTheDocument();
  });

  it('mở thẳng trang từ mã QR "đọc tiếp"', () => {
    render(<DocSach sach={sach} trangDau={3} onDong={() => {}} />);
    expect(screen.getByText('Trang 3 / 3')).toBeInTheDocument();
  });

  it('nghe đọc: đọc trang đang mở, đọc xong tự lật, hết sách thì dừng', () => {
    vi.useFakeTimers();
    const da: string[] = [];
    let xong: () => void = () => {};
    const giong: GiongDoc = { coThe: () => true, doc: (v, x) => { da.push(v); xong = x; return true; }, dung: vi.fn() };
    const onNghe = vi.fn();
    render(<DocSach sach={sach} trangDau={1} giong={giong} onDong={() => {}} onNghe={onNghe} />);
    fireEvent.click(screen.getByRole('button', { name: /Nghe đọc/ }));
    expect(onNghe).toHaveBeenCalledOnce();
    expect(da[0]).toBe('Cài ứng dụng. Mở kho ứng dụng. Tìm VNeID.');
    act(() => { xong(); vi.advanceTimersByTime(600); });
    expect(da[1]).toBe('Đăng nhập. Nhập số định danh.');
    expect(screen.getByText('Trang 2 / 3')).toBeInTheDocument();
    act(() => { xong(); vi.advanceTimersByTime(600); });
    act(() => { xong(); vi.advanceTimersByTime(600); });
    act(() => { vi.advanceTimersByTime(600); });
    act(() => { vi.advanceTimersByTime(600); });
    expect(screen.getByRole('button', { name: /Nghe đọc/ })).toHaveAttribute('aria-pressed', 'false');
  });

  it('máy không có giọng thì báo, không treo nút', () => {
    const giong: GiongDoc = { coThe: () => true, doc: () => false, dung: vi.fn() };
    render(<DocSach sach={sach} giong={giong} onDong={() => {}} loiGiong="Chưa có giọng đọc" />);
    fireEvent.click(screen.getByRole('button', { name: /Nghe đọc/ }));
    expect(screen.getByRole('status')).toHaveTextContent('Chưa có giọng đọc');
  });

  it('không ai chạm 90 giây thì gấp sách; chế độ họp ẩn nút tiếng lật', () => {
    vi.useFakeTimers();
    const onDong = vi.fn();
    render(<DocSach sach={sach} manHinh tatTieng tuDongDongGiay={90} onDong={onDong} />);
    expect(screen.queryByRole('button', { name: /Tiếng lật/ })).toBeNull();
    act(() => { vi.advanceTimersByTime(60_000); });
    fireEvent.pointerDown(document.body);
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(onDong).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(40_000); });
    expect(onDong).toHaveBeenCalled();
  });

  it('sách ảnh trang (từ PDF): mỗi mặt là một ảnh, không có nút Chữ to', () => {
    const anh = { ...sach, kieu_sach: 'anh' as const, trang: sach.trang.map((t) => ({ ...t, anh: `/api/v1/tep/t${t.so_trang}.webp` })) };
    const { container } = render(<DocSach sach={anh} onDong={() => {}} />);
    expect(container.querySelectorAll('.ls-trang-anh img')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: /Chữ to/ })).toBeNull();
  });
});

describe('Kệ sách', () => {
  const ke = [{ id: 1, ten: 'Kỹ năng số', thu_tu: 1 }, { id: 2, ten: 'Thiếu nhi', thu_tu: 2 }];
  const ds = [
    { id: 1, tieu_de: 'Sổ tay người dân số', tac_gia: 'Tổ công nghệ', ke_id: 1, anh_bia: null, ngay_duyet: '2020-01-01' },
    { id: 2, tieu_de: 'Ca dao miền sông nước', tac_gia: 'Sưu tầm', ke_id: 2, anh_bia: null, ngay_duyet: '2020-01-01' },
  ];
  it('hiện các kệ, lọc theo kệ, tìm không dấu có tô đậm, chạm sách thì mở', () => {
    const onMo = vi.fn();
    const { container } = render(<KeSach ke={ke} sach={ds} onMo={onMo} />);
    expect(screen.getByRole('region', { name: 'Kỹ năng số' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thiếu nhi' }));
    expect(screen.queryByRole('region', { name: 'Kỹ năng số' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Tìm sách'), { target: { value: 'song nuoc' } });
    expect(screen.getByText(/Tìm thấy 1 cuốn/)).toBeInTheDocument();
    expect(container.querySelectorAll('mark')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: /Mở sách Ca dao/ }));
    expect(onMo).toHaveBeenCalledWith(ds[1], expect.anything());
    fireEvent.change(screen.getByLabelText('Tìm sách'), { target: { value: 'xyz' } });
    expect(screen.getByText(/Chưa có sách nào khớp/)).toBeInTheDocument();
  });
  it('màn hình tại ấp: bàn phím trên trang để gõ tìm', () => {
    render(<KeSach ke={ke} sach={ds} manHinh onMo={() => {}} />);
    fireEvent.focus(screen.getByLabelText('Tìm sách'));
    for (const c of ['C', 'A']) fireEvent.click(screen.getByRole('button', { name: c }));
    expect(screen.getByLabelText('Tìm sách')).toHaveValue('ca');
    fireEvent.click(screen.getByRole('button', { name: /Xóa$/ }));
    expect(screen.getByLabelText('Tìm sách')).toHaveValue('c');
  });
});
