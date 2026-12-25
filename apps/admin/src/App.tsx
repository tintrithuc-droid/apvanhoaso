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
import { TrangHuongDan } from './HuongDan';
import { DanhMucAp, HoSoMotAp } from './HoSoAp';
import { NhatKy } from './NhatKy';
import { Rong } from './ThanhPhan';
import { ApCuaToi, TongQuanXa } from './TongQuan';
import { TrangCuaToi, TrangDeNghi, TrangGiaoDien, TrangLichPhat, TrangManHinh, TrangThongKe, TrangTuyen } from './VanHanh';
import { laNguoiDuyet, TEN_VAI_TRO, type Toi } from './kieu';
import { mucChoTrang } from '@apvhs/huong-dan';

interface MucMenu { duong: string; nhan: string; bt: TenBieuTuong; dem?: number }
interface NhomMenu { ten: string; muc: MucMenu[] }

/** Menu theo vai trò: cấp xã điều hành và duyệt; cấp ấp soạn và theo dõi việc của ấp mình. */
export function menuTheoVaiTro(toi: Toi, choDuyet = 0, tg: TenGoi = TG, deNghi = 0): NhomMenu[] {
  const duyet = laNguoiDuyet(toi);
  const v = (x: Toi['vai_tro'][number]) => toi.vai_tro.includes(x);
  const soan: MucMenu[] = [
    { duong: 'noi-dung', nhan: 'Bài viết', bt: 'noiDung' },
    { duong: 'sach', nhan: 'Sách điện tử', bt: 'sach' },
  ];
  const banDo: MucMenu[] = [
    { duong: 'diem', nhan: 'Điểm trên bản đồ', bt: 'diem' },
    { duong: 'san-pham', nhan: 'Sản phẩm, OCOP', bt: 'sanPham' },
  ];
  const manHinh = (coLich: boolean): MucMenu[] => [
    // Danh sách màn hình chỉ dành cho quản trị xã, kỹ thuật viên, cán bộ ấp (API từ chối người chỉ có vai trò duyệt).
    ...(v('quan_tri_xa') || v('ky_thuat') || v('can_bo_ap') ? [{ duong: 'man-hinh', nhan: 'Màn hình', bt: 'manHinh' as const }] : []),
    ...(coLich ? [{ duong: 'lich-phat', nhan: 'Lịch phát', bt: 'lich' as const }] : []),
    ...(v('quan_tri_xa') ? [{ duong: 'giao-dien', nhan: 'Giao diện', bt: 'giaoDien' as const }] : []),
    { duong: 'thong-ke', nhan: 'Thống kê', bt: 'thongKe' },
  ];
  if (duyet) {
    return [
      { ten: 'Điều hành', muc: [
        { duong: 'tong-quan', nhan: `Tổng quan toàn ${tg.capTren}`, bt: 'tongQuan' },
        { duong: 'hang-cho', nhan: 'Hàng chờ duyệt', bt: 'hangCho', dem: choDuyet },
        { duong: 'de-nghi', nhan: 'Đề nghị của chủ thể', bt: 'deNghi', dem: deNghi },
      ] },
      { ten: 'Nội dung', muc: soan },
      { ten: 'Bản đồ số', muc: [...banDo, { duong: 'tuyen', nhan: 'Tuyến tham quan', bt: 'tuyen' }] },
      { ten: `Màn hình ${tg.coSo}`, muc: manHinh(true) },
      { ten: 'Danh mục', muc: [
        { duong: 'ap', nhan: `Hồ sơ các ${tg.coSo}`, bt: 'ap' },
        { duong: 'nhat-ky', nhan: 'Nhật ký thao tác', bt: 'nhatKy' },
      ] },
    ];
  }
  const nhom: NhomMenu[] = [];
  if (v('can_bo_ap')) {
    nhom.push(
      { ten: `${tg.CoSo} của tôi`, muc: [{ duong: 'ap-cua-toi', nhan: `Trang của ${tg.coSo}`, bt: 'ap' }] },
      { ten: 'Nội dung', muc: soan },
      { ten: 'Bản đồ số', muc: banDo },
    );
  }
  if (v('ky_thuat')) nhom.push({ ten: 'Kỹ thuật', muc: manHinh(true) });
  else if (v('can_bo_ap')) nhom.push({ ten: `Màn hình ${tg.coSo}`, muc: manHinh(false) });
  if (v('chu_the_ocop')) nhom.push({ ten: 'Chủ thể OCOP', muc: [{ duong: 'cua-toi', nhan: 'Cơ sở, sản phẩm của tôi', bt: 'sanPham' }] });
  return nhom;
}

export function trangMacDinh(toi: Toi): string {
  if (laNguoiDuyet(toi)) return 'tong-quan';
  if (toi.vai_tro.includes('can_bo_ap')) return 'ap-cua-toi';
  if (toi.vai_tro.includes('ky_thuat')) return 'man-hinh';
  if (toi.vai_tro.includes('chu_the_ocop')) return 'cua-toi';
  return '';
}

function NoiDungTrang({ tuyen, toi }: { tuyen: string; toi: Toi }): ReactNode {
  const duyet = laNguoiDuyet(toi);
  const coVaiTro = (t: Toi, ...ds: Toi['vai_tro']) => ds.some((x) => t.vai_tro.includes(x));
  const [goc, thamSo, ...conLai] = tuyen.split('/');
  switch (goc) {
    case 'huong-dan': return <TrangHuongDan toi={toi} thamSo={[thamSo ?? '', ...conLai]} />;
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
    case 'man-hinh': return coVaiTro(toi, 'quan_tri_xa', 'ky_thuat', 'can_bo_ap') ? <TrangManHinh /> : null;
    case 'lich-phat': return duyet || coVaiTro(toi, 'ky_thuat') ? <TrangLichPhat /> : null;
    case 'giao-dien': return coVaiTro(toi, 'quan_tri_xa') ? <TrangGiaoDien /> : null;
    case 'thong-ke': return <TrangThongKe />;
    case 'tuyen': return duyet ? <TrangTuyen /> : null;
    case 'de-nghi': return duyet ? <TrangDeNghi /> : null;
    case 'cua-toi': return coVaiTro(toi, 'chu_the_ocop') ? <TrangCuaToi /> : null;
    default: return null;
  }
}

export function App() {
  const [nguoi, setNguoi] = useState<User | null | undefined>(undefined);
  const [toi, setToi] = useState<Toi | null>(null);
  const [loi, setLoi] = useState('');
  const [choDuyet, setChoDuyet] = useState(0);
  const [deNghi, setDeNghi] = useState(0);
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
    api.deNghi('cho_duyet').then((d) => setDeNghi(d.length)).catch(() => undefined);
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
          {loi && <BaoLoiThuLai loi={loi} />}
          <button type="button" className="nut chinh lon" onClick={() => quanLyDangNhap.signinRedirect()}>Đăng nhập</button>
          {tg.donVi && <p><strong>{tg.donVi}</strong></p>}
          <p className="phu nho-chu">Tài khoản do quản trị {tg.capTren} cấp; có xác thực hai lớp.</p>
        </div>
      </main>
    );
  }
  if (!toi) return <main className="giua">{loi ? <BaoLoiThuLai loi={loi} /> : <p className="dang-tai">Đang tải…</p>}</main>;

  const menuVaiTro = menuTheoVaiTro(toi, choDuyet, tg, deNghi);
  // Mục Hướng dẫn luôn ở cuối menu, mỗi vai trò thấy hướng dẫn của mình.
  const menu: NhomMenu[] = menuVaiTro.length ? [...menuVaiTro, { ten: 'Trợ giúp', muc: [{ duong: 'huong-dan', nhan: 'Hướng dẫn', bt: 'hoiDap' }] }] : [];
  const macDinh = trangMacDinh(toi);
  const hienTai = tuyen || macDinh;
  const goc = hienTai.split('/')[0];
  const capXa = laNguoiDuyet(toi);
  // Kỹ thuật viên, chủ thể OCOP không gắn ấp làm việc ở phạm vi xã.
  const phamVi = capXa ? `Cấp ${tg.capTren}` : toi.ap_ten ? `Cấp ${tg.coSo} · ${toi.ap_ten}` : toi.vai_tro.includes('can_bo_ap') ? `Cấp ${tg.coSo}` : `Cấp ${tg.capTren}`;
  const vaiTro = toi.vai_tro.map((v) => TEN_VAI_TRO[v]).filter(Boolean).join(', ');
  const trang = menu.length || goc === 'huong-dan' ? NoiDungTrang({ tuyen: hienTai, toi }) : null;
  // Nút Hướng dẫn trên thanh trên mở đúng phần hướng dẫn của trang đang xem.
  const hd = mucChoTrang(goc ?? '', toi.vai_tro);
  const lienHd = `#/huong-dan/${hd.cuon}${hd.muc ? `/${hd.muc}` : ''}`;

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
          <a className="nut-bt nut-hd" href={lienHd} aria-label="Hướng dẫn cho trang này" title="Hướng dẫn cho trang này"><BieuTuong ten="hoiDap" /><span className="nhan-nut-hd">Hướng dẫn</span></a>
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
          {menu.length === 0 && goc !== 'huong-dan' && (
            <Rong tieuDe="Tài khoản chưa được phân quyền quản lý nội dung." moTa={`Liên hệ quản trị ${tg.capTren} để được cấp vai trò phù hợp.`}>
              <a className="nut phu-nut" href="#/huong-dan">Xem hướng dẫn bắt đầu</a>
            </Rong>
          )}
          {menu.length === 0 && goc === 'huong-dan' && trang}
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

/** Báo lỗi tải trang kèm nút Thử lại (mất mạng ở ấp là chuyện thường gặp). */
function BaoLoiThuLai({ loi }: { loi: string }) {
  const thongBao = /failed to fetch|networkerror|load failed/i.test(loi) ? 'Không kết nối được máy chủ. Anh/chị kiểm tra mạng rồi bấm Thử lại.' : loi;
  return (
    <div role="alert" className="bao-loi">
      <p>{thongBao}</p>
      <button type="button" className="nut chinh" onClick={() => window.location.reload()}>Thử lại</button>
    </div>
  );
}
