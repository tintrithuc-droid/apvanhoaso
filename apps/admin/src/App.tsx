import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User } from 'oidc-client-ts';
import { ApiContext } from './ApContext';
import { TG, type TenGoi } from './CauHinhContext';
import { taoApi } from './api';
import { BieuTuong, type TenBieuTuong } from './BieuTuong';
import { TrangDiem, TrangNoiDung, TrangSachDienTu, TrangSanPham } from './CacTrang';
import { layToken, quanLyDangNhap } from './dang-nhap';
import { den, useTuyen } from './dinh-tuyen';
import { HangCho } from './HangCho';
import { DanhMucAp, HoSoMotAp } from './HoSoAp';
import { NhatKy } from './NhatKy';
import { Rong } from './ThanhPhan';
import { ApCuaToi, TongQuanXa } from './TongQuan';
import { laNguoiDuyet, TEN_VAI_TRO, type Toi } from './kieu';

interface MucMenu { duong: string; nhan: string; bt: TenBieuTuong; dem?: number }
interface NhomMenu { ten: string; muc: MucMenu[] }

/** Menu theo vai trò: cấp xã điều hành và duyệt; cấp ấp soạn và theo dõi việc của ấp mình. */
export function menuTheoVaiTro(toi: Toi, choDuyet = 0, tg: TenGoi = TG): NhomMenu[] {
  const duyet = laNguoiDuyet(toi);
  const soan: MucMenu[] = [
    { duong: 'noi-dung', nhan: 'Bài viết', bt: 'noiDung' },
    { duong: 'sach', nhan: 'Sách điện tử', bt: 'sach' },
  ];
  const banDo: MucMenu[] = [
    { duong: 'diem', nhan: 'Điểm trên bản đồ', bt: 'diem' },
    { duong: 'san-pham', nhan: 'Sản phẩm, OCOP', bt: 'sanPham' },
  ];
  if (duyet) {
    return [
      { ten: 'Điều hành', muc: [
        { duong: 'tong-quan', nhan: `Tổng quan toàn ${tg.capTren}`, bt: 'tongQuan' },
        { duong: 'hang-cho', nhan: 'Hàng chờ duyệt', bt: 'hangCho', dem: choDuyet },
      ] },
      { ten: 'Nội dung', muc: soan },
      { ten: 'Bản đồ số', muc: banDo },
      { ten: 'Danh mục', muc: [
        { duong: 'ap', nhan: `Hồ sơ các ${tg.coSo}`, bt: 'ap' },
        { duong: 'nhat-ky', nhan: 'Nhật ký thao tác', bt: 'nhatKy' },
      ] },
    ];
  }
  if (toi.vai_tro.includes('can_bo_ap')) {
    return [
      { ten: `${tg.CoSo} của tôi`, muc: [{ duong: 'ap-cua-toi', nhan: `Trang của ${tg.coSo}`, bt: 'ap' }] },
      { ten: 'Nội dung', muc: soan },
      { ten: 'Bản đồ số', muc: banDo },
    ];
  }
  return [];
}

export function trangMacDinh(toi: Toi): string {
  if (laNguoiDuyet(toi)) return 'tong-quan';
  if (toi.vai_tro.includes('can_bo_ap')) return 'ap-cua-toi';
  return '';
}

function NoiDungTrang({ tuyen, toi }: { tuyen: string; toi: Toi }): ReactNode {
  const duyet = laNguoiDuyet(toi);
  const [goc, thamSo] = tuyen.split('/');
  switch (goc) {
    case 'tong-quan': return duyet ? <TongQuanXa /> : null;
    case 'hang-cho': return duyet ? <HangCho /> : null;
    case 'ap': {
      if (!duyet) return null;
      const id = Number(thamSo);
      return thamSo && Number.isInteger(id) && id > 0 ? <HoSoMotAp id={id} /> : <DanhMucAp />;
    }
    case 'nhat-ky': return duyet ? <NhatKy /> : null;
    case 'ap-cua-toi': return toi.vai_tro.includes('can_bo_ap') ? <ApCuaToi /> : null;
    case 'noi-dung': return <TrangNoiDung />;
    case 'sach': return <TrangSachDienTu />;
    case 'diem': return <TrangDiem />;
    case 'san-pham': return <TrangSanPham />;
    default: return null;
  }
}

export function App() {
  const [nguoi, setNguoi] = useState<User | null | undefined>(undefined);
  const [toi, setToi] = useState<Toi | null>(null);
  const [loi, setLoi] = useState('');
  const [choDuyet, setChoDuyet] = useState(0);
  const [moMenu, setMoMenu] = useState(false);
  const tuyen = useTuyen();
  const tg = TG;
  const api = useMemo(() => taoApi(layToken), []);

  useEffect(() => {
    (async () => {
      try {
        const p = new URLSearchParams(window.location.search);
        if (p.has('code') && p.has('state')) {
          await quanLyDangNhap.signinRedirectCallback();
          window.history.replaceState({}, '', window.location.pathname + window.location.hash);
        }
        const u = await quanLyDangNhap.getUser();
        setNguoi(u && !u.expired ? u : null);
      } catch (e) { setLoi((e as Error).message); setNguoi(null); }
    })();
  }, []);

  useEffect(() => {
    if (!nguoi) return;
    api.toi().then(setToi).catch((e) => setLoi((e as Error).message));
  }, [nguoi, api]);

  // Số mục chờ duyệt trên menu, làm mới mỗi khi đổi trang.
  useEffect(() => {
    if (!toi || !laNguoiDuyet(toi)) return;
    api.hangCho().then((d) => setChoDuyet(d.length)).catch(() => undefined);
    setMoMenu(false);
  }, [toi, api, tuyen]);

  // Đưa tiêu điểm về đầu nội dung khi chuyển trang, để người dùng bàn phím và trình đọc màn hình biết đã sang trang mới.
  useEffect(() => { document.getElementById('noi-dung-chinh')?.focus({ preventScroll: true }); window.scrollTo?.(0, 0); }, [tuyen]);

  if (nguoi === undefined) return <main className="giua"><p className="dang-tai">Đang kiểm tra đăng nhập…</p></main>;
  if (nguoi === null) {
    return (
      <main className="giua">
        <div className="the dang-nhap">
          <span className="logo lon" aria-hidden="true"><BieuTuong ten="ap" co={30} /></span>
          <p className="phu">Ấp văn hóa số – không gian tri thức</p>
          <h1>Quản trị nội dung</h1>
          {loi && <p role="alert" className="bao-loi">{loi}</p>}
          <button type="button" className="nut chinh lon" onClick={() => quanLyDangNhap.signinRedirect()}>Đăng nhập</button>
          {tg.donVi && <p><strong>{tg.donVi}</strong></p>}
          <p className="phu nho-chu">Tài khoản do quản trị {tg.capTren} cấp; có xác thực hai lớp.</p>
        </div>
      </main>
    );
  }
  if (!toi) return <main className="giua">{loi ? <p role="alert" className="bao-loi">{loi}</p> : <p className="dang-tai">Đang tải…</p>}</main>;

  const menu = menuTheoVaiTro(toi, choDuyet, tg);
  const macDinh = trangMacDinh(toi);
  const hienTai = tuyen || macDinh;
  const goc = hienTai.split('/')[0];
  const capXa = laNguoiDuyet(toi);
  const phamVi = capXa ? `Cấp ${tg.capTren}` : toi.ap_ten ? `Cấp ${tg.coSo} · ${toi.ap_ten}` : `Cấp ${tg.coSo}`;
  const vaiTro = toi.vai_tro.map((v) => TEN_VAI_TRO[v]).filter(Boolean).join(', ');
  const trang = menu.length ? NoiDungTrang({ tuyen: hienTai, toi }) : null;

  return (
    <ApiContext.Provider value={{ api, toi }}>
      <a href="#noi-dung-chinh" className="bo-qua" onClick={(e) => { e.preventDefault(); document.getElementById('noi-dung-chinh')?.focus(); }}>Bỏ qua tới nội dung chính</a>
      <div className={`bo-cuc${moMenu ? ' mo-menu' : ''}`}>
        <header className="thanh-tren">
          <button type="button" className="nut-bt nut-menu" aria-label={moMenu ? 'Đóng menu' : 'Mở menu'} aria-expanded={moMenu} aria-controls="menu-ben" onClick={() => setMoMenu(!moMenu)}>
            <BieuTuong ten={moMenu ? 'dong' : 'menu'} />
          </button>
          <a className="thuong-hieu" href={`#/${macDinh}`}>
            <span className="logo" aria-hidden="true"><BieuTuong ten="ap" co={18} /></span>
            <span><strong>Ấp văn hóa số</strong><span className="phu nho-chu">{tg.donVi} · Quản trị</span></span>
          </a>
          <span className={`pham-vi ${capXa ? 'xa' : 'ap'}`}>{phamVi}</span>
          <span className="gian" />
          <div className="tai-khoan">
            <span className="avatar" aria-hidden="true">{toi.ho_ten.trim().split(/\s+/).pop()?.[0] ?? '?'}</span>
            <span className="tai-khoan-chu"><strong>{toi.ho_ten}</strong><span className="phu nho-chu">{vaiTro || 'Chưa phân quyền'}</span></span>
            <button type="button" className="nut-bt" aria-label="Đăng xuất" title="Đăng xuất" onClick={() => quanLyDangNhap.signoutRedirect()}><BieuTuong ten="dangXuat" /></button>
          </div>
        </header>
        {menu.length > 0 && (
          <nav id="menu-ben" className="menu-ben" aria-label="Chức năng">
            {menu.map((n) => (
              <div key={n.ten} className="nhom-menu">
                <p className="ten-nhom">{n.ten}</p>
                <ul>
                  {n.muc.map((m) => (
                    <li key={m.duong}>
                      <a href={`#/${m.duong}`} aria-current={goc === m.duong ? 'page' : undefined} className="muc-menu">
                        <BieuTuong ten={m.bt} /> <span>{m.nhan}</span>
                        {!!m.dem && <span className="dem-nho cam" aria-label={`${m.dem} mục`}>{m.dem}</span>}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <p className="phu nho-chu chan-menu">Mọi nội dung đều qua bước duyệt của {tg.capTren} trước khi hiển thị trên màn hình {tg.coSo} và điện thoại.</p>
          </nav>
        )}
        <main id="noi-dung-chinh" className="khung" tabIndex={-1}>
          {menu.length === 0 && <Rong tieuDe="Tài khoản chưa được phân quyền quản lý nội dung." moTa={`Liên hệ quản trị ${tg.capTren} để được cấp vai trò phù hợp.`} />}
          {menu.length > 0 && (trang ?? (
            <Rong tieuDe="Không tìm thấy trang này hoặc tài khoản không có quyền xem." moTa="Chọn một mục trên menu bên trái.">
              <button type="button" className="nut chinh" onClick={() => den(macDinh)}>Về trang chính</button>
            </Rong>
          ))}
        </main>
      </div>
    </ApiContext.Provider>
  );
}
