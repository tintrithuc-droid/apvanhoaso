import { useEffect, useState } from 'react';
import { ghiSuKien } from '../api';
import { khop, Lien, useDuongDan } from '../dinh-tuyen';
import type { DonVi } from '../kieu';
import { useNgonNgu } from '../ngon-ngu';
import { BieuTuong, type TenBieuTuong } from '../thanh-phan';
import {
  ChiTietDiem, ChiTietNoiDung, ChiTietSanPham, DanhSachNoiDung, DanhSachSanPham, KhongTimThay, TimKiem, TrangAp, TrangBanDo, TrangChu, TrangTuyen,
} from './CacTrang';
import { TrangChiDuong } from './ChiDuong';
import { TrangHuongDanDan } from './HuongDan';
import { TrangMangVe } from './MangVe';
import { TrangHoiDap } from '../hoi-dap/HoiDap';

const TUYEN: [string, (ts: Record<string, string>, tim: URLSearchParams, dv: DonVi) => React.ReactElement][] = [
  ['/', (_, __, dv) => <TrangChu dv={dv} />],
  ['/ap/:ma', (ts) => <TrangAp ma={ts.ma!} />],
  ['/tin', (_, tim) => <DanhSachNoiDung loai={tim.get('loai')} ap={tim.get('ap')} />],
  ['/noi-dung/:id', (ts) => <ChiTietNoiDung id={Number(ts.id)} />],
  ['/ban-do', (_, tim) => <TrangBanDo ap={tim.get('ap')} diemChon={Number(tim.get('diem')) || null} />],
  ['/tuyen/:id', (ts) => <TrangTuyen id={Number(ts.id)} />],
  ['/diem/:id', (ts) => <ChiTietDiem id={Number(ts.id)} />],
  ['/chi-duong/:id', (ts, tim) => <TrangChiDuong id={Number(ts.id)} tuAp={tim.get('tu')?.match(/^[a-z0-9-]{2,40}$/) ? tim.get('tu') : null} />],
  ['/san-pham', (_, tim) => <DanhSachSanPham ap={tim.get('ap')} />],
  ['/san-pham/:id', (ts) => <ChiTietSanPham id={Number(ts.id)} />],
  ['/tim', (_, tim) => <TimKiem q={tim.get('q') ?? ''} />],
  ['/huong-dan', () => <TrangHuongDanDan />],
  ['/hoi', (_, tim) => <TrangHoiDap q={tim.get('q') ?? ''} />],
  ['/mang-ve', (_, tim) => <TrangMangVe ds={tim.get('ds') ?? ''} />],
];

const DIEU_HUONG: { duong: string; khoa: 'trangChu' | 'banDo' | 'ocop' | 'tinTuc'; bt: TenBieuTuong }[] = [
  { duong: '/', khoa: 'trangChu', bt: 'nha' },
  { duong: '/ban-do', khoa: 'banDo', bt: 'banDo' },
  { duong: '/san-pham', khoa: 'ocop', bt: 'sao' },
  { duong: '/tin', khoa: 'tinTuc', bt: 'tin' },
];

export function KhungDienThoai({ dv }: { dv: DonVi }) {
  const { duong, tim } = useDuongDan();
  const { t } = useNgonNgu();
  const [ngoaiTuyen, setNgoaiTuyen] = useState(!navigator.onLine);
  useEffect(() => {
    const on = () => setNgoaiTuyen(false); const off = () => setNgoaiTuyen(true);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  useEffect(() => { ghiSuKien('mo_trang'); }, []);

  let trang: React.ReactElement = <KhongTimThay />;
  for (const [mau, ve] of TUYEN) {
    const ts = khop(mau, duong);
    if (ts) { trang = ve(ts, tim, dv); break; }
  }
  // Đưa tiêu điểm về nội dung chính khi đổi trang để người dùng trình đọc màn hình biết trang đã đổi.
  useEffect(() => { document.getElementById('noi-dung-chinh')?.focus({ preventScroll: true }); }, [duong]);

  const dangO = (d: string) => (d === '/' ? duong === '/' : duong.startsWith(d) || (d === '/tin' && duong.startsWith('/noi-dung')) || (d === '/ban-do' && /^\/(diem|chi-duong|tuyen)\//.test(duong)));
  return (
    <div className="dt-khung">
      <a href="#noi-dung-chinh" className="bo-qua">Bỏ qua, tới nội dung</a>
      {ngoaiTuyen && <p className="bao-ngoai-tuyen" role="status">{t('ngoaiTuyen')}</p>}
      <main id="noi-dung-chinh" tabIndex={-1} className="dt-noi-dung">{trang}</main>
      <nav className="dt-dieu-huong" aria-label={t('dieuHuongChinh')}>
        {DIEU_HUONG.map((m) => (
          <Lien key={m.duong} href={m.duong} className={dangO(m.duong) ? 'dang-o' : ''} aria-current={dangO(m.duong) ? 'page' : undefined}>
            <span className="o-bt"><BieuTuong ten={m.bt} co={22} /></span>{t(m.khoa)}
          </Lien>
        ))}
      </nav>
    </div>
  );
}
