import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { xoaBoNho } from '../api';
import { datLaiViTri } from '../vi-tri';
import { KhungDienThoai } from './Khung';

// Bản đồ thật cần WebGL: thay bằng khung ghi lại dữ liệu được truyền vào.
vi.mock('../BanDo', () => ({
  BanDo: (p: { diem: unknown[]; viTri?: [number, number] | null; duongDi?: [number, number][] | null; duongThang?: boolean; nhanViTri?: string }) => (
    <div data-testid="ban-do" data-so-diem={p.diem.length} data-vi-tri={p.viTri ? p.viTri.join(',') : ''}
      data-duong={p.duongDi ? p.duongDi.length : 0} data-thang={p.duongThang ? 1 : 0} data-nhan={p.nhanViTri ?? ''} />
  ),
}));

const DIEM_NVH = {
  id: 5, loai: 'nha_van_hoa', ten: 'Nhà văn hóa ấp Ngã Sáu', mo_ta: 'Nơi sinh hoạt cộng đồng.', ap_id: 1, ap_ma: 'nga-sau', ap_ten: 'Ấp Ngã Sáu',
  dia_chi: 'Ấp Ngã Sáu', vi_do: 9.93, kinh_do: 105.86, gio_mo_cua: '', anh_bia: '/api/v1/anh-mau/a.svg', lien_he: null,
  ds_anh: [{ anh: '/api/v1/anh-mau/b.svg', chu_thich: 'Sân lễ hội' }], noi_bat: 'Sân rộng\nCó thư viện', phi_tham_quan: 'Miễn phí',
  gui_xe: 'Có chỗ để xe', loi_xe_lan: 'co', gio_theo_ngay: null, duong_vao: 'Rẽ vào hẻm cạnh trường tiểu học.', ngay_cap_nhat: '2026-12-20T00:00:00Z', nguon: 'UBND xã',
};
const DIEM_VUON = { ...DIEM_NVH, id: 6, loai: 'du_lich', ten: 'Vườn trái cây', vi_do: 9.94, kinh_do: 105.87, ds_anh: [], noi_bat: '', duong_vao: '', anh_bia: null };
const KQ = {
  nguon: 'osrm', kieu: 'xe_may', quang_duong_m: 2300, thoi_gian_giay: 360, doan_cuoi_m: 0,
  toa_do: [[105.85, 9.92], [105.86, 9.93]], tu: [105.85, 9.92], den: { id: 5, ten: DIEM_NVH.ten, vi_do: 9.93, kinh_do: 105.86 },
  buoc: [{ loai: 'xuat_phat', chi_dan: 'Đi về hướng bắc trên Lộ Ngã Sáu', quang_duong_m: 800 }, { loai: 're_phai', chi_dan: 'Rẽ phải vào Đường số 3', quang_duong_m: 1500 }, { loai: 'den_noi', chi_dan: 'Đến nơi', quang_duong_m: 0 }],
};
const goiChiDuong: unknown[] = [];

const DU: Record<string, unknown> = {
  '/api/v1/ap': [{ id: 1, ma: 'nga-sau', ten: 'Ấp Ngã Sáu', thu_tu: 1 }],
  '/api/v1/noi-dung?loai=tin&so_luong=6': [{ id: 7, loai: 'tin', tieu_de: 'Tin họp dân', tom_tat: '', than_bai: 'Nội dung', ngay_duyet: '2026-12-19T00:00:00Z', anh_bia: null }],
  '/api/v1/san-pham': [{ id: 3, ten: 'Bưởi Năm Roi', chu_the: 'HTX', ap_id: 1, ap_ten: 'Ấp Ngã Sáu', diem_id: null, hang_sao: 4, nam_cong_nhan: 2025, mua_vu: '', mo_ta: '', gia_tham_khao: '', anh_bia: null, lien_he: null }],
  '/api/v1/diem': { features: [DIEM_NVH, DIEM_VUON].map(({ vi_do, kinh_do, ...p }) => ({ properties: p, geometry: { coordinates: [kinh_do, vi_do] } })) },
  '/api/v1/diem/5': DIEM_NVH,
  '/api/v1/san-pham/3': { id: 3, ten: 'Bưởi Năm Roi', chu_the: 'HTX', ap_id: 1, ap_ten: 'Ấp Ngã Sáu', diem_id: null, hang_sao: 4, nam_cong_nhan: 2025, mua_vu: 'Quanh năm', mo_ta: 'Ngon', gia_tham_khao: '', anh_bia: null, lien_he: '0909 123 456' },
};
const SACH = { id: 9, loai: 'sach', tieu_de: 'Sổ tay người dân số', tom_tat: '', than_bai: '', ngay_duyet: '2026-01-02T00:00:00Z', anh_bia: null, ke_id: 2, tac_gia: 'Tổ công nghệ số', kieu_sach: 'soan', so_trang: 2 };
DU['/api/v1/ke-sach'] = {
  ke: [{ id: 1, ten: 'Quê hương – Lịch sử', thu_tu: 1 }, { id: 2, ten: 'Kỹ năng số', thu_tu: 2 }],
  sach: [SACH, { ...SACH, id: 10, tieu_de: 'Ngã Sáu – nơi sáu dòng kênh gặp nhau', ke_id: 1, tac_gia: 'Tri Thức' }],
};
DU['/api/v1/noi-dung/9'] = SACH;
DU['/api/v1/noi-dung/9/trang'] = [
  { so_trang: 1, tieu_de: 'Cài VNeID', noi_dung: 'Mở kho ứng dụng.', anh: null, chu_thich: '' },
  { so_trang: 2, tieu_de: 'Đăng nhập', noi_dung: 'Nhập số định danh.', anh: null, chu_thich: '' },
];
const dv = { ma: 'chau-thanh', ten: 'Xã Châu Thành', loai: 'xa' as const, ten_goi_co_so: 'ấp', giao_dien: 'A' as const, logo: null };

beforeEach(() => {
  xoaBoNho();
  window.history.replaceState(null, '', '/');
  datLaiViTri(); goiChiDuong.length = 0; localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('thong-ke')) return new Response(null, { status: 204 });
    if (url === '/api/v1/chi-duong') {
      const b = JSON.parse(String(init?.body)); goiChiDuong.push(b);
      if (b.tu?.vi_do === 21) return new Response(JSON.stringify({ loi: 'qua_xa', thong_bao: 'xa' }), { status: 400 });
      return new Response(JSON.stringify({ ...KQ, kieu: b.kieu }), { status: 200 });
    }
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

function datViTri(vi_do: number, kinh_do: number) {
  const vt = {
    getCurrentPosition: vi.fn((ok: PositionCallback) => ok({ coords: { latitude: vi_do, longitude: kinh_do, accuracy: 12 } } as GeolocationPosition)),
    watchPosition: vi.fn(() => 1), clearWatch: vi.fn(),
  };
  Object.defineProperty(navigator, 'geolocation', { value: vt, configurable: true });
  return vt;
}

describe('chỉ đường và giới thiệu điểm', () => {
  it('trang điểm: nhiều ảnh, thông tin nhanh, nổi bật, đường vào, nguồn; nút chỉ đường mở trang trong ứng dụng', async () => {
    window.history.replaceState(null, '', '/diem/5');
    render(<KhungDienThoai dv={dv} />);
    expect(await screen.findByRole('heading', { name: 'Nhà văn hóa ấp Ngã Sáu', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('1/2')).toBeInTheDocument();
    expect(screen.getByText('Sân lễ hội')).toBeInTheDocument();
    expect(screen.getByText('Miễn phí')).toBeInTheDocument();
    expect(screen.getByText('Có lối đi cho xe lăn')).toBeInTheDocument();
    expect(screen.getByText('Có thư viện')).toBeInTheDocument();
    expect(screen.getByText('Rẽ vào hẻm cạnh trường tiểu học.')).toBeInTheDocument();
    expect(screen.getByText(/Nguồn: UBND xã · Cập nhật/)).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Vườn trái cây/ })).toHaveAttribute('href', '/diem/6');
    expect(screen.getByRole('link', { name: /Chỉ đường/ })).toHaveAttribute('href', '/chi-duong/5');
  });

  it('chỉ hỏi vị trí khi người dùng bấm; vẽ đường, các bước, đổi cách đi, mở Google Maps', async () => {
    const vt = datViTri(9.92, 105.85);
    window.history.replaceState(null, '', '/chi-duong/5');
    render(<KhungDienThoai dv={dv} />);
    await userEvent.click(await screen.findByRole('button', { name: /Dùng vị trí của tôi/ }));
    expect(vt.getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('6 phút')).toBeInTheDocument();
    expect(screen.getByText('Rẽ phải vào Đường số 3')).toBeInTheDocument();
    expect(screen.getByTestId('ban-do')).toHaveAttribute('data-duong', '2');
    expect(goiChiDuong[0]).toEqual({ den_diem: 5, kieu: 'xe_may', tu: { vi_do: 9.92, kinh_do: 105.85 } });
    await userEvent.click(screen.getByRole('radio', { name: /Đi bộ/ }));
    expect(goiChiDuong.at(-1)).toMatchObject({ kieu: 'di_bo' });
    expect(screen.getByRole('link', { name: /Mở Google Maps/ }).getAttribute('href')).toContain('travelmode=walking');
    expect(screen.getByText('Rẽ vào hẻm cạnh trường tiểu học.')).toBeInTheDocument();
  });

  it('mở từ mã QR trên màn hình tại ấp: đi từ nhà văn hóa, không hỏi vị trí', async () => {
    const vt = datViTri(9.92, 105.85);
    window.history.replaceState(null, '', '/chi-duong/5?tu=nga-sau&qr=1');
    render(<KhungDienThoai dv={dv} />);
    expect(await screen.findByText('6 phút')).toBeInTheDocument();
    expect(goiChiDuong[0]).toEqual({ den_diem: 5, kieu: 'xe_may', tu_ap: 'nga-sau' });
    expect(vt.getCurrentPosition).not.toHaveBeenCalled();
    expect(screen.getByTestId('ban-do')).toHaveAttribute('data-nhan', 'Từ nhà văn hóa');
    expect(await screen.findByText(/Từ nhà văn hóa Ấp Ngã Sáu/)).toBeInTheDocument();
  });

  it('ở quá xa thì báo và vẫn có nút Google Maps', async () => {
    datViTri(21, 105.8);
    window.history.replaceState(null, '', '/chi-duong/5');
    render(<KhungDienThoai dv={dv} />);
    await userEvent.click(await screen.findByRole('button', { name: /Dùng vị trí của tôi/ }));
    expect(await screen.findByText(/quá xa/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Mở Google Maps/ })).toBeInTheDocument();
  });

  it('từ chối quyền vị trí thì hướng dẫn cách bật', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: (_: PositionCallback, loi: PositionErrorCallback) => loi({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError) },
      configurable: true,
    });
    window.history.replaceState(null, '', '/chi-duong/5');
    render(<KhungDienThoai dv={dv} />);
    await userEvent.click(await screen.findByRole('button', { name: /Dùng vị trí của tôi/ }));
    expect(await screen.findByText(/Chưa được phép dùng vị trí/)).toBeInTheDocument();
  });

  it('bản đồ: bấm Vị trí của tôi thì xếp điểm gần nhất lên đầu, có khoảng cách', async () => {
    datViTri(9.9401, 105.8701);
    window.history.replaceState(null, '', '/ban-do');
    render(<KhungDienThoai dv={dv} />);
    expect(await screen.findByRole('heading', { name: 'Danh sách' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Vị trí của tôi' }));
    expect(await screen.findByRole('heading', { name: 'Gần bạn nhất' })).toBeInTheDocument();
    const nut = screen.getAllByRole('button', { pressed: false }).filter((b) => b.classList.contains('the-dong'));
    expect(nut[0]).toHaveTextContent('Vườn trái cây');
    expect(nut[0]).toHaveTextContent(/\d+ m/);
  });
});

describe('tủ sách trên điện thoại', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 380, height: 560, left: 0, top: 0, right: 380, bottom: 560, x: 0, y: 0, toJSON: () => ({}) });
    window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as typeof window.matchMedia;
    vi.stubGlobal('innerWidth', 390); vi.stubGlobal('innerHeight', 844);
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  it('mở kệ sách, tìm không dấu, chạm sách thì mở đọc, lật trang, về kệ', async () => {
    window.history.replaceState(null, '', '/tin?loai=sach');
    render(<KhungDienThoai dv={dv} />);
    expect(await screen.findByRole('region', { name: 'Kỹ năng số' })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Tìm sách'), 'nga sau');
    expect(screen.getByText(/Tìm thấy 1 cuốn/)).toBeInTheDocument();
    expect(window.location.search).toContain('tim=nga');
    await userEvent.clear(screen.getByLabelText('Tìm sách'));
    await userEvent.click(screen.getAllByRole('button', { name: /Mở sách Sổ tay người dân số/ })[0]!);
    expect(await screen.findByRole('region', { name: 'Đọc sách Sổ tay người dân số' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/noi-dung/9');
    expect(screen.getByText('Bìa sách')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(screen.getByText('Trang 1 / 2')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Về kệ sách/ }));
    await vi.waitFor(() => expect(window.location.pathname).toBe('/tin'));
  });
  it('điện thoại xoay ngang, màn hình rộng: mở đôi 2 trang', async () => {
    vi.stubGlobal('innerWidth', 1024); vi.stubGlobal('innerHeight', 700);
    window.history.replaceState(null, '', '/noi-dung/9?trang=1');
    render(<KhungDienThoai dv={dv} />);
    expect(await screen.findByText('Trang 1–2 / 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xem 1 trang/ })).toBeInTheDocument();
  });
  it('mã QR "đọc tiếp" mở đúng trang', async () => {
    window.history.replaceState(null, '', '/noi-dung/9?trang=2&qr=1');
    render(<KhungDienThoai dv={dv} />);
    expect(await screen.findByText('Trang 2 / 2')).toBeInTheDocument();
  });
});
