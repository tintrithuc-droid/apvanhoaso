import { useEffect, useMemo, useState } from 'react';
import type { User } from 'oidc-client-ts';
import { ApiContext } from './ApContext';
import { taoApi } from './api';
import { layToken, quanLyDangNhap } from './dang-nhap';
import { DanhSach } from './DanhSach';
import { HangCho } from './HangCho';
import { laNguoiDuyet, type Toi } from './kieu';

type Trang = 'hang-cho' | 'noi-dung';

export function App() {
  const [nguoi, setNguoi] = useState<User | null | undefined>(undefined);
  const [toi, setToi] = useState<Toi | null>(null);
  const [loi, setLoi] = useState('');
  const [trang, setTrang] = useState<Trang>('noi-dung');
  const api = useMemo(() => taoApi(layToken), []);

  useEffect(() => {
    (async () => {
      try {
        const p = new URLSearchParams(window.location.search);
        if (p.has('code') && p.has('state')) {
          await quanLyDangNhap.signinRedirectCallback();
          window.history.replaceState({}, '', window.location.pathname);
        }
        const u = await quanLyDangNhap.getUser();
        setNguoi(u && !u.expired ? u : null);
      } catch (e) { setLoi((e as Error).message); setNguoi(null); }
    })();
  }, []);

  useEffect(() => {
    if (!nguoi) return;
    api.toi().then((t) => { setToi(t); if (laNguoiDuyet(t)) setTrang('hang-cho'); }).catch((e) => setLoi((e as Error).message));
  }, [nguoi, api]);

  if (nguoi === undefined) return <main className="giua"><p className="dang-tai">Đang kiểm tra đăng nhập…</p></main>;
  if (nguoi === null) {
    return (
      <main className="giua">
        <div className="the dang-nhap">
          <p className="phu">Đầu tư mô hình Ấp văn hóa số – không gian tri thức</p>
          <h1>Quản trị nội dung</h1>
          {loi && <p role="alert" className="bao-loi">{loi}</p>}
          <button type="button" className="nut chinh lon" onClick={() => quanLyDangNhap.signinRedirect()}>Đăng nhập</button>
          <p className="phu">Tài khoản do quản trị xã cấp; có xác thực hai lớp.</p>
        </div>
      </main>
    );
  }
  if (!toi) return <main className="giua">{loi ? <p role="alert" className="bao-loi">{loi}</p> : <p className="dang-tai">Đang tải…</p>}</main>;

  const duyet = laNguoiDuyet(toi);
  const choPhep = duyet || toi.vai_tro.includes('can_bo_ap');
  return (
    <ApiContext.Provider value={{ api, toi }}>
      <a href="#noi-dung-chinh" className="bo-qua">Bỏ qua tới nội dung chính</a>
      <header className="dau-trang">
        <div className="thuong-hieu"><span className="logo" aria-hidden="true" /> Ấp văn hóa số · Quản trị</div>
        <nav aria-label="Chức năng">
          {duyet && <button type="button" className={`tab ${trang === 'hang-cho' ? 'chon' : ''}`} aria-current={trang === 'hang-cho' ? 'page' : undefined} onClick={() => setTrang('hang-cho')}>Hàng chờ duyệt</button>}
          {choPhep && <button type="button" className={`tab ${trang === 'noi-dung' ? 'chon' : ''}`} aria-current={trang === 'noi-dung' ? 'page' : undefined} onClick={() => setTrang('noi-dung')}>Nội dung</button>}
        </nav>
        <div className="tai-khoan">
          <span>{toi.ho_ten}</span>
          <button type="button" className="nut phu-nut nho" onClick={() => quanLyDangNhap.signoutRedirect()}>Đăng xuất</button>
        </div>
      </header>
      <main id="noi-dung-chinh" className="khung">
        {!choPhep && <p className="trong">Tài khoản chưa được phân quyền quản lý nội dung. Liên hệ quản trị xã.</p>}
        {choPhep && (trang === 'hang-cho' && duyet ? <HangCho /> : <DanhSach />)}
      </main>
    </ApiContext.Provider>
  );
}
