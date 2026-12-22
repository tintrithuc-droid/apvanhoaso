import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { User } from 'oidc-client-ts';
import {
  GIAO_DIEN, LOAI_DV, PHAN_HE, TEN_TRANG_THAI_DV, maTuTen, tachDsAp, taoApiNsx,
  TEN_VAI_TRO_DV, type ManHinhNsx, type TaiKhoanDv, type VaiTroDonVi,
  type ApiNsx, type CauHinhDonVi, type ChiTietMucNsx, type KieuMuc, type LocNoiDungNsx, type MucNoiDungNsx, type ChiTietDonVi, type DonVi, type DongNhatKyNsx, type ToiNsx, type TrangThaiDonVi,
} from './api-nsx';
import { NutBieuMau, O, useBieuMau } from './BieuMau';
import { BieuTuong } from './BieuTuong';
import { layToken, quanLyDangNhap } from './dang-nhap';
import { den, useTuyen } from './dinh-tuyen';
import { HopThoai } from './HopThoai';
import { TEN_KIEU, TEN_LOAI, TEN_LOAI_DIEM, TEN_TRANG_THAI, ngayGio, truoc, type LoaiDiem, type LoaiNoiDung, type TrangThai } from './kieu';
import { BaoLoi, DangTai, DauTrang, Rong, TheSo, ThongBao } from './ThanhPhan';

const TEN_GOI_CO_SO = ['ấp', 'khu vực', 'khóm', 'thôn', 'tổ dân phố'];
const HANH_DONG_NSX: Record<string, string> = {
  tao_don_vi: 'Tạo đơn vị', sua_don_vi: 'Sửa cấu hình', doi_trang_thai: 'Đổi trạng thái',
  tao_tai_khoan: 'Tạo tài khoản', dat_lai_mat_khau: 'Đặt lại mật khẩu', khoa_tai_khoan: 'Khóa tài khoản', mo_tai_khoan: 'Mở tài khoản',
  them_man_hinh: 'Thêm màn hình', cap_lai_ma_man_hinh: 'Cấp lại mã màn hình',
};

function NhanTrangThaiDv({ tt }: { tt: TrangThaiDonVi }) {
  const lop = { dang_dung: 'tt-nhap', chay_thu: 'tt-cho_duyet', chinh_thuc: 'tt-da_duyet', tam_dung: 'tt-go' }[tt];
  const kh = { dang_dung: '✎', chay_thu: '⏳', chinh_thuc: '✓', tam_dung: '⊘' }[tt];
  return <span className={`nhan-tt ${lop}`}><span aria-hidden="true">{kh}</span> {TEN_TRANG_THAI_DV[tt]}</span>;
}

const diaChi = (ma: string, goc: string) => `https://${ma}.${goc}`;

/** Cổng nhà sản xuất (Superadmin): tạo và cấu hình các xã, phường trên cùng hệ thống. */
export function CongNhaSanXuat() {
  const [nguoi, setNguoi] = useState<User | null | undefined>(undefined);
  const [toi, setToi] = useState<ToiNsx | null>(null);
  const [loi, setLoi] = useState('');
  const tuyen = useTuyen();
  const api = useMemo(() => taoApiNsx(layToken), []);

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
  useEffect(() => { if (nguoi) api.toi().then(setToi).catch((e) => setLoi((e as Error).message)); }, [nguoi, api]);
  useEffect(() => { document.getElementById('noi-dung-chinh')?.focus({ preventScroll: true }); }, [tuyen]);

  if (nguoi === undefined) return <main className="giua"><p className="dang-tai">Đang kiểm tra đăng nhập…</p></main>;
  if (nguoi === null) {
    return (
      <main className="giua">
        <div className="the dang-nhap">
          <span className="logo lon" aria-hidden="true"><BieuTuong ten="ap" co={30} /></span>
          <p className="phu">Ấp văn hóa số – không gian tri thức</p>
          <h1>Cổng nhà sản xuất</h1>
          {loi && <p role="alert" className="bao-loi">{loi}</p>}
          <button type="button" className="nut chinh lon" onClick={() => quanLyDangNhap.signinRedirect()}>Đăng nhập</button>
          <p className="phu nho-chu">Dành cho cán bộ Tri Thức quản lý các xã, phường triển khai; có xác thực hai lớp.</p>
        </div>
      </main>
    );
  }
  if (!toi) return <main className="giua">{loi ? <p role="alert" className="bao-loi">{loi}</p> : <p className="dang-tai">Đang tải…</p>}</main>;

  const [goc, tham] = tuyen.split('/');
  const quanLy = toi.vai_tro.includes('quan_ly_cao_nhat');
  const menu = [
    { duong: '', nhan: 'Các xã, phường', bt: 'ap' as const },
    ...(quanLy ? [{ duong: 'tao', nhan: 'Tạo xã, phường', bt: 'them' as const }] : []),
    { duong: 'man-hinh', nhan: 'Màn hình các xã', bt: 'manHinh' as const },
    { duong: 'noi-dung', nhan: 'Nội dung các xã', bt: 'noiDung' as const },
    { duong: 'nhat-ky', nhan: 'Nhật ký', bt: 'nhatKy' as const },
  ];
  const hienTai = goc === 'don-vi' ? '' : goc ?? '';
  let trang;
  if (goc === 'tao' && quanLy) trang = <TaoDonVi api={api} toi={toi} />;
  else if (goc === 'don-vi' && tham) trang = <ChiTiet key={tham} api={api} toi={toi} ma={tham} />;
  else if (goc === 'nhat-ky') trang = <NhatKyNsx api={api} />;
  else if (goc === 'man-hinh') trang = <ManHinhCacXa api={api} toi={toi} />;
  else if (goc === 'noi-dung') trang = <NoiDungCacXa key={tham ?? ''} api={api} batDau={tham ? [tham] : []} />;
  else if (!goc) trang = <DanhSach api={api} toi={toi} />;
  else trang = <Rong tieuDe="Không tìm thấy trang này." />;

  return (
    <>
      <a href="#noi-dung-chinh" className="bo-qua" onClick={(e) => { e.preventDefault(); document.getElementById('noi-dung-chinh')?.focus(); }}>Bỏ qua tới nội dung chính</a>
      <div className="bo-cuc">
        <header className="thanh-tren">
          <a className="thuong-hieu" href="#/">
            <span className="logo" aria-hidden="true"><BieuTuong ten="ap" co={18} /></span>
            <span><strong>Ấp văn hóa số</strong><span className="phu nho-chu">Cổng nhà sản xuất</span></span>
          </a>
          <span className="pham-vi xa">{quanLy ? 'Quản lý cao nhất' : 'Kỹ thuật'}</span>
          <span className="gian" />
          <div className="tai-khoan">
            <span className="avatar" aria-hidden="true">{toi.ho_ten.trim().split(/\s+/).pop()?.[0] ?? '?'}</span>
            <span className="tai-khoan-chu"><strong>{toi.ho_ten}</strong><span className="phu nho-chu">Tri Thức</span></span>
            <button type="button" className="nut-bt" aria-label="Đăng xuất" title="Đăng xuất" onClick={() => quanLyDangNhap.signoutRedirect()}><BieuTuong ten="dangXuat" /></button>
          </div>
        </header>
        <nav id="menu-ben" className="menu-ben" aria-label="Chức năng">
          <div className="nhom-menu">
            <ul>
              {menu.map((m) => (
                <li key={m.duong}>
                  <a href={`#/${m.duong}`} className="muc-menu" aria-current={hienTai === m.duong ? 'page' : undefined}><BieuTuong ten={m.bt} /> <span>{m.nhan}</span></a>
                </li>
              ))}
            </ul>
          </div>
          <p className="phu nho-chu chan-menu">Nhà sản xuất cấu hình đơn vị, cấp tài khoản và màn hình, xem số liệu và nội dung của các xã, phường; không sửa nội dung của đơn vị.</p>
        </nav>
        <main id="noi-dung-chinh" className="khung" tabIndex={-1}>{trang}</main>
      </div>
    </>
  );
}

function DanhSach({ api, toi }: { api: ApiNsx; toi: ToiNsx }) {
  const [ds, setDs] = useState<DonVi[] | null>(null);
  const [loi, setLoi] = useState('');
  useEffect(() => { api.dsDonVi().then(setDs).catch((e) => setLoi((e as Error).message)); }, [api]);
  const dem = (tt: TrangThaiDonVi) => ds?.filter((d) => d.trang_thai === tt).length ?? 0;
  return (
    <section>
      <DauTrang tieuDe="Các xã, phường" moTa="Mỗi xã, phường là một đơn vị riêng: tên miền, tài khoản, dữ liệu và cấu hình tách biệt.">
        {toi.vai_tro.includes('quan_ly_cao_nhat') && <a className="nut chinh" href="#/tao"><BieuTuong ten="them" /> Tạo xã, phường</a>}
      </DauTrang>
      <BaoLoi loi={loi} />
      {!ds && !loi && <DangTai />}
      {ds && ds.length === 0 && <Rong tieuDe="Chưa có xã, phường nào." moTa="Bấm Tạo xã, phường để bắt đầu triển khai cho đơn vị đầu tiên." />}
      {ds && ds.length > 0 && (
        <>
          <div className="luoi-so">
            <TheSo nhan="Đơn vị" gia={ds.length} bieuTuong="ap" mau="o1" />
            <TheSo nhan="Chính thức" gia={dem('chinh_thuc')} bieuTuong="duyet" mau="o3" />
            <TheSo nhan="Chạy thử, đang dựng" gia={dem('chay_thu') + dem('dang_dung')} bieuTuong="hangCho" mau="o2" />
            <TheSo nhan="Tạm dừng" gia={dem('tam_dung')} bieuTuong="go" mau="o4" />
          </div>
          <div className="the khung-bang" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang được">
            <table className="bang">
              <caption className="an">Danh sách xã, phường</caption>
              <thead>
                <tr>
                  <th scope="col">Đơn vị</th><th scope="col">Trạng thái</th><th scope="col" className="so">Đơn vị cơ sở</th>
                  <th scope="col" className="so">Tài khoản</th><th scope="col" className="so">Đã đăng</th><th scope="col" className="so">Chờ duyệt</th>
                  <th scope="col">Hoạt động cuối</th>
                </tr>
              </thead>
              <tbody>
                {ds.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <a href={`#/don-vi/${d.ma}`}>{d.ten}</a>
                      <p className="phu nho-chu">{d.tinh || '—'} · {d.ma}.{toi.ten_mien_goc}</p>
                    </td>
                    <td><NhanTrangThaiDv tt={d.trang_thai} /></td>
                    <td className="so">{d.so_ap} {d.ten_goi_co_so}</td>
                    <td className="so">{d.so_tai_khoan}</td>
                    <td className="so">{d.noi_dung_da_dang + d.diem_da_dang + d.san_pham_da_dang}</td>
                    <td className="so">{d.cho_duyet}</td>
                    <td className="nho-chu">{d.hoat_dong_cuoi ? truoc(d.hoat_dong_cuoi) : 'Chưa có'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

/** Các ô cấu hình dùng chung cho tạo mới và sửa. */
function OCauHinh({ ch, doi, loiO }: { ch: CauHinhDonVi; doi: (m: Partial<CauHinhDonVi>) => void; loiO: ReturnType<typeof useBieuMau> }) {
  const { aria, baoLoi } = loiO;
  return (
    <>
      <div className="hai-cot">
        <O id="loai" nhan="Loại đơn vị">
          <select id="bm-loai" value={ch.loai} onChange={(e) => doi({ loai: e.target.value })}>
            {Object.entries(LOAI_DV).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </O>
        <O id="tinh" nhan="Tỉnh, thành phố"><input id="bm-tinh" value={ch.tinh} onChange={(e) => doi({ tinh: e.target.value })} /></O>
      </div>
      <O id="cq" nhan="Cơ quan chủ quản, chủ đầu tư" goiY="Ví dụ: UBND xã Châu Thành; hiện ở chân trang công khai.">
        <input id="bm-cq" value={ch.co_quan_chu_quan} onChange={(e) => doi({ co_quan_chu_quan: e.target.value })} />
      </O>
      <div className="hai-cot">
        <O id="tgcs" nhan="Tên gọi đơn vị cơ sở" goiY="Giao diện quản trị, màn hình, điện thoại dùng tên gọi này.">
          <select id="bm-tgcs" value={ch.ten_goi_co_so} onChange={(e) => doi({ ten_goi_co_so: e.target.value })}>
            {TEN_GOI_CO_SO.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </O>
        <O id="gd" nhan="Giao diện mặc định" goiY="Xã có thể đổi theo từng ấp trong quản trị của xã.">
          <select id="bm-gd" value={ch.giao_dien} onChange={(e) => doi({ giao_dien: e.target.value })}>
            {Object.entries(GIAO_DIEN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </O>
      </div>
      <fieldset className="o">
        <legend>Phân hệ được dùng</legend>
        {PHAN_HE.map((p) => (
          <label key={p.ma} className="o-chon">
            <input type="checkbox" checked={ch.phan_he[p.ma] ?? false} onChange={(e) => doi({ phan_he: { ...ch.phan_he, [p.ma]: e.target.checked } })} />
            <span><strong>{p.ten}</strong> <span className="phu nho-chu">{p.moTa}</span></span>
          </label>
        ))}
      </fieldset>
      <div className="hai-cot">
        <O id="dl" nhan="Dung lượng lưu trữ (GB)" baoLoi={baoLoi('dl')}>
          <input id="bm-dl" type="number" min={1} max={10000} value={ch.han_muc.dung_luong_gb} {...aria('dl')}
            onChange={(e) => doi({ han_muc: { ...ch.han_muc, dung_luong_gb: Number(e.target.value) } })} />
        </O>
        <O id="mh" nhan="Số màn hình tối đa" baoLoi={baoLoi('mh')}>
          <input id="bm-mh" type="number" min={0} max={1000} value={ch.han_muc.so_man_hinh} {...aria('mh')}
            onChange={(e) => doi({ han_muc: { ...ch.han_muc, so_man_hinh: Number(e.target.value) } })} />
        </O>
      </div>
      <div className="hai-cot">
        <O id="ai" nhan="Lượt AI hỗ trợ mỗi tháng" goiY="0 = không dùng.">
          <input id="bm-ai" type="number" min={0} value={ch.han_muc.ai_luot_thang}
            onChange={(e) => doi({ han_muc: { ...ch.han_muc, ai_luot_thang: Number(e.target.value) } })} />
        </O>
        <O id="bh" nhan="Hết hạn bảo hành">
          <input id="bm-bh" type="date" value={ch.ngay_het_bao_hanh ?? ''} onChange={(e) => doi({ ngay_het_bao_hanh: e.target.value || null })} />
        </O>
      </div>
      <O id="tmr" nhan="Tên miền riêng của đơn vị (không bắt buộc)" goiY="Mỗi dòng một tên miền, ví dụ vanhoaso.chauthanh.cantho.gov.vn. Đơn vị trỏ CNAME về hệ thống; chứng chỉ tự cấp." baoLoi={baoLoi('tmr')}>
        <textarea id="bm-tmr" rows={2} value={ch.ten_mien_rieng.join('\n')} {...aria('tmr')}
          onChange={(e) => doi({ ten_mien_rieng: e.target.value.split('\n').map((t) => t.trim().toLowerCase()) })} />
      </O>
      <O id="gc" nhan="Ghi chú nội bộ" goiY="Số hợp đồng, đầu mối liên hệ… chỉ nhà sản xuất thấy.">
        <textarea id="bm-gc" rows={2} value={ch.ghi_chu} onChange={(e) => doi({ ghi_chu: e.target.value })} />
      </O>
    </>
  );
}

const TEN_MIEN_RE = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
function kiemCauHinh(ch: CauHinhDonVi, l: Record<string, string>) {
  if (!(ch.han_muc.dung_luong_gb >= 1)) l.dl = 'Dung lượng tối thiểu 1 GB.';
  if (!(ch.han_muc.so_man_hinh >= 0)) l.mh = 'Số màn hình không hợp lệ.';
  const tm = ch.ten_mien_rieng.filter(Boolean);
  if (tm.some((t) => !TEN_MIEN_RE.test(t))) l.tmr = 'Tên miền không hợp lệ (chỉ chữ thường không dấu, số, gạch ngang, dấu chấm).';
}

const CAU_HINH_MOI: CauHinhDonVi = {
  ten: '', loai: 'xa', tinh: '', co_quan_chu_quan: '', ten_goi_co_so: 'ấp', giao_dien: 'A',
  phan_he: { van_hoa_so: true, ban_do_ocop: true, nhan_biet_nguoi_den: true, ai_ho_tro: false },
  han_muc: { dung_luong_gb: 50, so_man_hinh: 20, ai_luot_thang: 0 }, ten_mien_rieng: [], ngay_het_bao_hanh: null, ghi_chu: '',
};

function TaoDonVi({ api, toi }: { api: ApiNsx; toi: ToiNsx }) {
  const bm = useBieuMau();
  const [ch, setCh] = useState<CauHinhDonVi>(CAU_HINH_MOI);
  const [ma, setMa] = useState('');
  const [suaMa, setSuaMa] = useState(false);
  const [dsAp, setDsAp] = useState('');
  const [email, setEmail] = useState('');
  const [hoTen, setHoTen] = useState('');
  const [xong, setXong] = useState<(DonVi & { da_gui_thu_moi: boolean }) | null>(null);
  const maHien = suaMa ? ma : maTuTen(ch.ten);
  const ap = tachDsAp(dsAp);

  async function gui(e: FormEvent) {
    e.preventDefault();
    const l: Record<string, string> = {};
    if (ch.ten.trim().length < 2) l.ten = 'Nhập tên xã, phường.';
    if (!/^[a-z][a-z0-9-]{1,38}[a-z0-9]$/.test(maHien)) l.ma = 'Mã 3–40 ký tự: chữ thường không dấu, số, gạch ngang; bắt đầu bằng chữ.';
    kiemCauHinh(ch, l);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) l.email = 'Nhập thư điện tử của quản trị xã, phường.';
    if (hoTen.trim().length < 2) l.hoTen = 'Nhập họ tên quản trị xã, phường.';
    if (!bm.kiem(l)) return;
    await bm.luu(async () => {
      const kq = await api.tao({
        ...ch, ten: ch.ten.trim(), ma: maHien, ten_mien_rieng: ch.ten_mien_rieng.filter(Boolean),
        ds_ap: ap, quan_tri: { email: email.trim(), ho_ten: hoTen.trim() },
      });
      setXong(kq);
    });
  }

  if (xong) {
    const dc = diaChi(xong.ma, toi.ten_mien_goc);
    return (
      <section>
        <DauTrang tieuDe={`Đã tạo ${xong.ten}`} moTa="Đơn vị ở trạng thái Đang dựng; đổi sang Chạy thử khi đã nạp dữ liệu đầu kỳ." />
        <div className="the">
          <dl className="ds-thong-tin">
            <dt>Trang quản trị</dt><dd><a href={`${dc}/quan-tri/`} target="_blank" rel="noreferrer">{dc}/quan-tri/</a></dd>
            <dt>Trang công khai</dt><dd>{dc}</dd>
            <dt>Vùng đăng nhập</dt><dd>{xong.realm}</dd>
            <dt>Quản trị đầu tiên</dt><dd>{email} – {xong.da_gui_thu_moi ? 'đã gửi thư mời đặt mật khẩu và xác thực hai lớp' : 'chưa gửi được thư mời (máy chủ thư chưa cấu hình); gửi lại trong Keycloak'}</dd>
          </dl>
          <div className="hang-nut">
            <a className="nut phu-nut" href="#/tao" onClick={() => setXong(null)}>Tạo đơn vị khác</a>
            <a className="nut chinh" href={`#/don-vi/${xong.ma}`}>Xem đơn vị</a>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section>
      <DauTrang tieuDe="Tạo xã, phường" moTa="Hệ thống tự tạo vùng đăng nhập riêng, tài khoản quản trị đầu tiên, danh mục đơn vị cơ sở và tên miền con." />
      <form className="the bieu-mau" onSubmit={gui} noValidate>
        <BaoLoi loi={bm.loi.chung ?? ''} />
        <h2>Thông tin đơn vị</h2>
        <O id="ten" nhan="Tên xã, phường" batBuoc goiY="Ghi đủ cả chữ Xã/Phường, ví dụ Xã Châu Thành." baoLoi={bm.baoLoi('ten')}>
          <input id="bm-ten" value={ch.ten} {...bm.aria('ten')} onChange={(e) => setCh({ ...ch, ten: e.target.value })} />
        </O>
        <O id="ma" nhan="Mã đơn vị (tên miền con)" batBuoc goiY={`Địa chỉ sẽ là ${maHien || '…'}.${toi.ten_mien_goc}. Không đổi được sau khi tạo.`} baoLoi={bm.baoLoi('ma')}>
          <input id="bm-ma" value={maHien} {...bm.aria('ma')} onChange={(e) => { setSuaMa(true); setMa(e.target.value.toLowerCase()); }} />
        </O>
        <OCauHinh ch={ch} doi={(m) => setCh({ ...ch, ...m })} loiO={bm} />
        <h2>Danh mục {ch.ten_goi_co_so}</h2>
        <O id="dsap" nhan={`Tên các ${ch.ten_goi_co_so}, mỗi dòng một tên`} goiY={`Ví dụ: ${ch.ten_goi_co_so === 'ấp' ? 'Ấp Ngã Sáu' : `${ch.ten_goi_co_so} 1`}. Quản trị xã bổ sung, sửa được sau.`}>
          <textarea id="bm-dsap" rows={6} value={dsAp} onChange={(e) => setDsAp(e.target.value)} />
        </O>
        {ap.length > 0 && <p className="phu nho-chu">{ap.length} {ch.ten_goi_co_so}: {ap.map((a) => a.ma).join(', ')}</p>}
        <h2>Quản trị đầu tiên của đơn vị</h2>
        <div className="hai-cot">
          <O id="hoTen" nhan="Họ tên" batBuoc baoLoi={bm.baoLoi('hoTen')}>
            <input id="bm-hoTen" value={hoTen} autoComplete="off" {...bm.aria('hoTen')} onChange={(e) => setHoTen(e.target.value)} />
          </O>
          <O id="email" nhan="Thư điện tử" batBuoc goiY="Nhận thư mời đặt mật khẩu, cài xác thực hai lớp." baoLoi={bm.baoLoi('email')}>
            <input id="bm-email" type="email" value={email} autoComplete="off" {...bm.aria('email')} onChange={(e) => setEmail(e.target.value)} />
          </O>
        </div>
        <NutBieuMau dangLuu={bm.dangLuu} onHuy={() => den('')} nhan="Tạo đơn vị" />
      </form>
    </section>
  );
}

function ChiTiet({ api, toi, ma }: { api: ApiNsx; toi: ToiNsx; ma: string }) {
  const [dv, setDv] = useState<ChiTietDonVi | null>(null);
  const [nk, setNk] = useState<DongNhatKyNsx[]>([]);
  const [loi, setLoi] = useState('');
  const [tb, setTb] = useState('');
  const [sua, setSua] = useState(false);
  const [doiTt, setDoiTt] = useState<TrangThaiDonVi | null>(null);
  const quanLy = toi.vai_tro.includes('quan_ly_cao_nhat');
  const tai = () => {
    api.donVi(ma).then(setDv).catch((e) => setLoi((e as Error).message));
    api.nhatKy(ma).then((d) => setNk(d.muc)).catch(() => undefined);
  };
  useEffect(tai, [api, ma]);
  if (loi) return <BaoLoi loi={loi} />;
  if (!dv) return <DangTai />;
  const dc = diaChi(dv.ma, toi.ten_mien_goc);

  return (
    <section>
      <DauTrang tieuDe={dv.ten} moTa={`${LOAI_DV[dv.loai] ?? dv.loai} · ${dv.tinh || 'chưa ghi tỉnh'} · tạo ${ngayGio(dv.ngay_tao)}`}>
        <a className="nut phu-nut" href={`#/noi-dung/${dv.ma}`}><BieuTuong ten="noiDung" /> Xem nội dung</a>
        {quanLy && !sua && <button type="button" className="nut phu-nut" onClick={() => setSua(true)}><BieuTuong ten="sua" /> Sửa cấu hình</button>}
      </DauTrang>
      <ThongBao tb={tb} />
      {sua ? (
        <SuaCauHinh api={api} dv={dv} onHuy={() => setSua(false)} onXong={() => { setSua(false); setTb('Đã lưu cấu hình.'); tai(); }} />
      ) : (
        <div className="hai-cot-lon">
          <div className="the">
            <h2>Cấu hình</h2>
            <dl className="ds-thong-tin">
              <dt>Trạng thái</dt><dd><NhanTrangThaiDv tt={dv.trang_thai} /></dd>
              <dt>Địa chỉ</dt><dd>{dv.nguon.map((n) => <div key={n}><a href={`${n}/quan-tri/`} target="_blank" rel="noreferrer">{n}</a></div>)}</dd>
              <dt>Vùng đăng nhập</dt><dd>{dv.realm}</dd>
              <dt>Cơ quan chủ quản</dt><dd>{dv.co_quan_chu_quan || '—'}</dd>
              <dt>Đơn vị cơ sở</dt><dd>{dv.so_ap} {dv.ten_goi_co_so}</dd>
              <dt>Giao diện</dt><dd>{GIAO_DIEN[dv.giao_dien] ?? dv.giao_dien}</dd>
              <dt>Phân hệ</dt><dd>{PHAN_HE.filter((p) => dv.phan_he[p.ma]).map((p) => p.ten).join(', ') || 'Chưa bật phân hệ nào'}</dd>
              <dt>Hạn mức</dt><dd>{dv.han_muc.dung_luong_gb} GB · {dv.han_muc.so_man_hinh} màn hình · {dv.han_muc.ai_luot_thang} lượt AI/tháng</dd>
              <dt>Bảo hành đến</dt><dd>{dv.ngay_het_bao_hanh ?? '—'}</dd>
              {dv.ghi_chu && <><dt>Ghi chú</dt><dd>{dv.ghi_chu}</dd></>}
            </dl>
            {quanLy && (
              <div className="hang-nut">
                {(['dang_dung', 'chay_thu', 'chinh_thuc', 'tam_dung'] as const).filter((t) => t !== dv.trang_thai).map((t) => (
                  <button key={t} type="button" className={`nut ${t === 'tam_dung' ? 'nguy-hiem-vien' : 'phu-nut'} nho`} onClick={() => setDoiTt(t)}>
                    {t === 'tam_dung' ? 'Tạm dừng' : `Chuyển sang ${TEN_TRANG_THAI_DV[t]}`}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="the">
            <h2>Số liệu</h2>
            <dl className="ds-thong-tin">
              <dt>Tài khoản</dt><dd>{dv.so_tai_khoan}</dd>
              <dt>Bài viết, sách đã đăng</dt><dd>{dv.noi_dung_da_dang}</dd>
              <dt>Điểm bản đồ đã đăng</dt><dd>{dv.diem_da_dang}</dd>
              <dt>Sản phẩm đã đăng</dt><dd>{dv.san_pham_da_dang}</dd>
              <dt>Đang chờ duyệt</dt><dd>{dv.cho_duyet}</dd>
              <dt>Hoạt động cuối</dt><dd>{dv.hoat_dong_cuoi ? ngayGio(dv.hoat_dong_cuoi) : 'Chưa có'}</dd>
            </dl>
            <h2>Danh mục {dv.ten_goi_co_so}</h2>
            {dv.ap.length ? <p>{dv.ap.map((a) => a.ten).join(', ')}</p> : <p className="phu">Chưa có. Quản trị {LOAI_DV[dv.loai]?.toLowerCase()} thêm trong trang quản trị của đơn vị.</p>}
          </div>
        </div>
      )}
      <TaiKhoanCuaDonVi api={api} dv={dv} quanLy={quanLy} onDoi={(t) => { setTb(t); tai(); }} />
      <div className="the khung-bang" tabIndex={0} role="region" aria-label="Bảng nhật ký của đơn vị, cuộn ngang được" style={{ marginTop: 16 }}>
        <div className="the-dau"><h2>Nhật ký của đơn vị này</h2></div>
        <BangNhatKy ds={nk} coDonVi={false} />
      </div>
      <HopDoiTrangThai api={api} dv={dv} den={doiTt} onDong={() => setDoiTt(null)} onXong={() => { setDoiTt(null); setTb('Đã đổi trạng thái.'); tai(); }} />
      <p className="phu nho-chu" style={{ marginTop: 12 }}>Trang công khai: {dc}</p>
    </section>
  );
}

function SuaCauHinh({ api, dv, onHuy, onXong }: { api: ApiNsx; dv: ChiTietDonVi; onHuy: () => void; onXong: () => void }) {
  const bm = useBieuMau();
  const [ch, setCh] = useState<CauHinhDonVi>({
    ten: dv.ten, loai: dv.loai, tinh: dv.tinh, co_quan_chu_quan: dv.co_quan_chu_quan, ten_goi_co_so: dv.ten_goi_co_so,
    giao_dien: dv.giao_dien, phan_he: dv.phan_he, han_muc: dv.han_muc, ten_mien_rieng: dv.ten_mien_rieng,
    ngay_het_bao_hanh: dv.ngay_het_bao_hanh, ghi_chu: dv.ghi_chu,
  });
  async function gui(e: FormEvent) {
    e.preventDefault();
    const l: Record<string, string> = {};
    if (ch.ten.trim().length < 2) l.ten = 'Nhập tên xã, phường.';
    kiemCauHinh(ch, l);
    if (!bm.kiem(l)) return;
    await bm.luu(async () => { await api.sua(dv.ma, { ...ch, ten: ch.ten.trim(), ten_mien_rieng: ch.ten_mien_rieng.filter(Boolean) }); onXong(); });
  }
  return (
    <form className="the bieu-mau" onSubmit={gui} noValidate>
      <BaoLoi loi={bm.loi.chung ?? ''} />
      <O id="ten" nhan="Tên xã, phường" batBuoc baoLoi={bm.baoLoi('ten')}>
        <input id="bm-ten" value={ch.ten} {...bm.aria('ten')} onChange={(e) => setCh({ ...ch, ten: e.target.value })} />
      </O>
      <OCauHinh ch={ch} doi={(m) => setCh({ ...ch, ...m })} loiO={bm} />
      <NutBieuMau dangLuu={bm.dangLuu} onHuy={onHuy} nhan="Lưu cấu hình" />
    </form>
  );
}

function HopDoiTrangThai(p: { api: ApiNsx; dv: DonVi; den: TrangThaiDonVi | null; onDong: () => void; onXong: () => void }) {
  const [lyDo, setLyDo] = useState('');
  const [loi, setLoi] = useState('');
  const [dangLuu, setDangLuu] = useState(false);
  useEffect(() => { setLyDo(''); setLoi(''); }, [p.den]);
  const dung = p.den === 'tam_dung';
  async function gui(e: FormEvent) {
    e.preventDefault();
    if (lyDo.trim().length < 5) { setLoi('Ghi lý do, tối thiểu 5 ký tự.'); return; }
    setDangLuu(true);
    try { await p.api.doiTrangThai(p.dv.ma, p.den!, lyDo.trim()); p.onXong(); } catch (x) { setLoi((x as Error).message); } finally { setDangLuu(false); }
  }
  return (
    <HopThoai mo={!!p.den} tieuDe={dung ? `Tạm dừng ${p.dv.ten}?` : `Chuyển ${p.dv.ten} sang ${p.den ? TEN_TRANG_THAI_DV[p.den] : ''}`} onDong={p.onDong} canhBao={dung}>
      <form onSubmit={gui} noValidate>
        {dung && <p>Trang công khai, trang quản trị và màn hình của đơn vị ngừng phục vụ ngay. Dữ liệu được giữ nguyên, mở lại được.</p>}
        <div className="o">
          <label htmlFor="ly-do-tt">Lý do<span className="bat-buoc" aria-hidden="true"> *</span></label>
          <textarea id="ly-do-tt" rows={3} value={lyDo} onChange={(e) => setLyDo(e.target.value)} aria-invalid={!!loi} aria-describedby={loi ? 'loi-ly-do-tt' : undefined} />
          {loi && <p id="loi-ly-do-tt" className="loi-o" role="alert">{loi}</p>}
        </div>
        <div className="hang-nut">
          <button type="button" className="nut phu-nut" onClick={p.onDong}>Hủy</button>
          <button type="submit" className={`nut ${dung ? 'nguy-hiem' : 'chinh'}`} disabled={dangLuu}>{dangLuu ? 'Đang lưu…' : dung ? 'Tạm dừng' : 'Xác nhận'}</button>
        </div>
      </form>
    </HopThoai>
  );
}

function BangNhatKy({ ds, coDonVi }: { ds: DongNhatKyNsx[]; coDonVi: boolean }) {
  if (!ds.length) return <p className="phu" style={{ padding: '0 20px 16px' }}>Chưa có thao tác nào.</p>;
  return (
    <table className="bang">
      <thead><tr><th scope="col">Thời điểm</th><th scope="col">Người thực hiện</th><th scope="col">Thao tác</th>{coDonVi && <th scope="col">Đơn vị</th>}<th scope="col">Chi tiết</th></tr></thead>
      <tbody>
        {ds.map((k) => (
          <tr key={k.id}>
            <td className="nho-chu">{ngayGio(k.thoi_diem)}</td>
            <td>{k.nguoi_ten}</td>
            <td>{HANH_DONG_NSX[k.hanh_dong] ?? k.hanh_dong}</td>
            {coDonVi && <td>{k.don_vi_ten ? <a href={`#/don-vi/${k.don_vi_ma}`}>{k.don_vi_ten}</a> : '—'}</td>}
            <td className="nho-chu">{k.hanh_dong === 'doi_trang_thai' && k.sau
              ? `${TEN_TRANG_THAI_DV[k.truoc?.trang_thai as TrangThaiDonVi] ?? ''} → ${TEN_TRANG_THAI_DV[k.sau.trang_thai as TrangThaiDonVi] ?? ''}: ${String(k.sau.ly_do ?? '')}`
              : k.hanh_dong === 'tao_don_vi' && k.sau ? `Quản trị đầu tiên ${String(k.sau.quan_tri ?? '')}` : ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function NhatKyNsx({ api }: { api: ApiNsx }) {
  const [ds, setDs] = useState<DongNhatKyNsx[] | null>(null);
  const [loi, setLoi] = useState('');
  useEffect(() => { api.nhatKy().then((d) => setDs(d.muc)).catch((e) => setLoi((e as Error).message)); }, [api]);
  return (
    <section>
      <DauTrang tieuDe="Nhật ký nhà sản xuất" moTa="100 thao tác gần nhất trên cổng nhà sản xuất. Nhật ký chỉ được ghi thêm." />
      <BaoLoi loi={loi} />
      {!ds && !loi && <DangTai />}
      {ds && <div className="the khung-bang" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang được"><BangNhatKy ds={ds} coDonVi /></div>}
    </section>
  );
}

const tenLoaiMuc = (m: { kieu: KieuMuc; loai?: unknown; hang_sao?: unknown }) =>
  m.kieu === 'noi_dung' ? TEN_LOAI[m.loai as LoaiNoiDung] ?? String(m.loai)
    : m.kieu === 'diem' ? TEN_LOAI_DIEM[m.loai as LoaiDiem] ?? String(m.loai)
      : m.loai === 'ocop' || m.hang_sao ? 'Sản phẩm OCOP' : 'Đặc sản';

/** Xem cùng lúc nội dung, điểm bản đồ, sản phẩm của nhiều xã phường (chỉ xem). */
function NoiDungCacXa({ api, batDau }: { api: ApiNsx; batDau: string[] }) {
  const [dsDv, setDsDv] = useState<DonVi[]>([]);
  const [loc, setLoc] = useState<LocNoiDungNsx>({ don_vi: batDau, kieu: '', trang_thai: '', q: '', trang: 1 });
  const [tim, setTim] = useState('');
  const [kq, setKq] = useState<{ tong: number; muc: MucNoiDungNsx[] } | null>(null);
  const [loi, setLoi] = useState('');
  const [xem, setXem] = useState<MucNoiDungNsx | null>(null);
  useEffect(() => { api.dsDonVi().then(setDsDv).catch(() => undefined); }, [api]);
  useEffect(() => {
    setKq(null); setLoi('');
    api.noiDung(loc).then(setKq).catch((e) => setLoi((e as Error).message));
  }, [api, loc]);
  const doi = (m: Partial<LocNoiDungNsx>) => setLoc((l) => ({ ...l, ...m, trang: m.trang ?? 1 }));
  const batTatDv = (ma: string) => doi({ don_vi: loc.don_vi.includes(ma) ? loc.don_vi.filter((x) => x !== ma) : [...loc.don_vi, ma] });
  const soTrang = kq ? Math.max(1, Math.ceil(kq.tong / 30)) : 1;

  return (
    <section>
      <DauTrang tieuDe="Nội dung các xã, phường"
        moTa="Xem cùng lúc tin bài, sách, điểm bản đồ, sản phẩm của nhiều đơn vị để hỗ trợ và theo dõi chất lượng. Chỉ xem, không sửa." />
      <div className="ds-chip" role="group" aria-label="Chọn đơn vị để xem">
        <button type="button" className="chip" aria-pressed={loc.don_vi.length === 0} onClick={() => doi({ don_vi: [] })}>Tất cả đơn vị</button>
        {dsDv.map((d) => (
          <button key={d.ma} type="button" className="chip" aria-pressed={loc.don_vi.includes(d.ma)} onClick={() => batTatDv(d.ma)}>{d.ten}</button>
        ))}
      </div>
      <form className="thanh-loc" role="search" onSubmit={(e) => { e.preventDefault(); doi({ q: tim }); }}>
        <div className="o-loc">
          <label htmlFor="nsx-kieu">Loại</label>
          <select id="nsx-kieu" value={loc.kieu} onChange={(e) => doi({ kieu: e.target.value })}>
            <option value="">Tất cả</option>
            {(Object.keys(TEN_KIEU) as KieuMuc[]).map((k) => <option key={k} value={k}>{TEN_KIEU[k]}</option>)}
          </select>
        </div>
        <div className="o-loc">
          <label htmlFor="nsx-tt">Trạng thái</label>
          <select id="nsx-tt" value={loc.trang_thai} onChange={(e) => doi({ trang_thai: e.target.value })}>
            <option value="">Tất cả</option>
            {(Object.keys(TEN_TRANG_THAI) as TrangThai[]).map((k) => <option key={k} value={k}>{TEN_TRANG_THAI[k]}</option>)}
          </select>
        </div>
        <div className="o-loc rong">
          <label htmlFor="nsx-q">Tìm theo tiêu đề</label>
          <div className="o-tim">
            <input id="nsx-q" type="search" value={tim} maxLength={100} onChange={(e) => setTim(e.target.value)} placeholder="Nhập tiêu đề…" />
            <button type="submit" className="nut phu-nut">Tìm</button>
          </div>
        </div>
      </form>
      <BaoLoi loi={loi} />
      {!kq && !loi && <DangTai />}
      {kq && kq.muc.length === 0 && <Rong tieuDe="Không có mục nào khớp bộ lọc." />}
      {kq && kq.muc.length > 0 && (
        <div className="the khung-bang" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang được">
          <table className="bang">
            <caption className="an">Nội dung các xã, phường: {kq.tong} mục</caption>
            <thead><tr><th scope="col">Tiêu đề</th><th scope="col">Đơn vị</th><th scope="col">Loại</th><th scope="col">Trạng thái</th><th scope="col">Cập nhật</th></tr></thead>
            <tbody>
              {kq.muc.map((m) => (
                <tr key={`${m.don_vi_ma}-${m.kieu}-${m.id}`}>
                  <td>
                    <button type="button" className="nut-lien" onClick={() => setXem(m)}>{m.tieu_de}</button>
                    {m.du_lieu_mau && <span className="nhan mau nho-chu"> Dữ liệu mẫu</span>}
                  </td>
                  <td>{m.don_vi_ten}{m.ap_ten && <p className="phu nho-chu">{m.ap_ten}</p>}</td>
                  <td>{tenLoaiMuc(m)}</td>
                  <td>{TEN_TRANG_THAI[m.trang_thai as TrangThai] ?? m.trang_thai}</td>
                  <td className="nho-chu">{truoc(m.ngay_sua)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="phan-trang">
            <span className="phu nho-chu">{kq.tong} mục · trang {loc.trang}/{soTrang}</span>
            <button type="button" className="nut phu-nut nho" disabled={loc.trang <= 1} onClick={() => doi({ trang: loc.trang - 1 })}>Trang trước</button>
            <button type="button" className="nut phu-nut nho" disabled={loc.trang >= soTrang} onClick={() => doi({ trang: loc.trang + 1 })}>Trang sau</button>
          </div>
        </div>
      )}
      <XemMuc api={api} muc={xem} onDong={() => setXem(null)} />
    </section>
  );
}

function XemMuc({ api, muc, onDong }: { api: ApiNsx; muc: MucNoiDungNsx | null; onDong: () => void }) {
  const [ct, setCt] = useState<ChiTietMucNsx | null>(null);
  const [loi, setLoi] = useState('');
  useEffect(() => {
    setCt(null); setLoi('');
    if (muc) api.chiTietMuc(muc.don_vi_ma, muc.kieu, muc.id).then(setCt).catch((e) => setLoi((e as Error).message));
  }, [api, muc]);
  const chu = (k: string) => (ct?.[k] == null || ct[k] === '' ? null : String(ct[k]));
  return (
    <HopThoai mo={!!muc} rong tieuDe={muc?.tieu_de ?? ''} onDong={onDong}>
      <div>
        <BaoLoi loi={loi} />
        {!ct && !loi && <DangTai />}
        {ct && (
          <>
            <dl className="ds-thong-tin">
              <dt>Đơn vị</dt><dd>{ct.don_vi_ten}{chu('ap_ten') ? ` · ${chu('ap_ten')}` : ''}</dd>
              <dt>Loại</dt><dd>{TEN_KIEU[ct.kieu]} · {tenLoaiMuc(ct)}</dd>
              <dt>Trạng thái</dt><dd>{TEN_TRANG_THAI[ct.trang_thai as TrangThai] ?? ct.trang_thai}{chu('ly_do') ? ` (lý do: ${chu('ly_do')})` : ''}</dd>
              <dt>Người gửi</dt><dd>{chu('nguoi_gui_ten') ?? '—'}</dd>
              <dt>Người duyệt</dt><dd>{chu('nguoi_duyet_ten') ?? '—'}{chu('ngay_duyet') ? `, ${ngayGio(chu('ngay_duyet'))}` : ''}</dd>
              {chu('chu_the') && <><dt>Chủ thể</dt><dd>{chu('chu_the')}</dd></>}
              {ct.hang_sao != null && <><dt>Hạng OCOP</dt><dd>{String(ct.hang_sao)} sao ({chu('nam_cong_nhan')})</dd></>}
              {chu('dia_chi') && <><dt>Địa chỉ</dt><dd>{chu('dia_chi')}</dd></>}
              {ct.vi_do != null && <><dt>Tọa độ</dt><dd>{String(ct.vi_do)}, {String(ct.kinh_do)}</dd></>}
              {chu('nguon') && <><dt>Nguồn</dt><dd>{chu('nguon')}</dd></>}
            </dl>
            {chu('tom_tat') && <p><strong>{chu('tom_tat')}</strong></p>}
            {(chu('than_bai') ?? chu('mo_ta')) && <div className="van-ban-xem">{chu('than_bai') ?? chu('mo_ta')}</div>}
            {ct.trang && ct.trang.length > 0 && (
              <>
                <h3>Các trang sách ({ct.trang.length})</h3>
                <ol className="ds-trang-sach">{ct.trang.map((t) => <li key={t.so_trang}><strong>{t.tieu_de || `Trang ${t.so_trang}`}</strong> {t.noi_dung.slice(0, 200)}</li>)}</ol>
              </>
            )}
          </>
        )}
      </div>
    </HopThoai>
  );
}

/** Hộp hiện một giá trị bí mật đúng một lần (mật khẩu tạm, mã kích hoạt), có nút chép. */
function HopMotLan(p: { mo: boolean; tieuDe: string; nhan: string; giaTri: string; moTa: string; onDong: () => void }) {
  const [daChep, setDaChep] = useState(false);
  useEffect(() => setDaChep(false), [p.giaTri]);
  return (
    <HopThoai mo={p.mo} tieuDe={p.tieuDe} onDong={p.onDong}>
      <div>
        <p>{p.nhan}</p>
        <p className="ma-kich-hoat" aria-label={p.giaTri.split('').join(' ')}>{p.giaTri}</p>
        <p className="phu">{p.moTa}</p>
        <div className="hang-nut">
          <button type="button" className="nut phu-nut" onClick={() => navigator.clipboard?.writeText(p.giaTri).then(() => setDaChep(true), () => undefined)}>
            {daChep ? 'Đã chép' : 'Chép'}
          </button>
          <button type="button" className="nut chinh" onClick={p.onDong}>Đã ghi lại</button>
        </div>
      </div>
    </HopThoai>
  );
}

const TEN_DANG_NHAP_RE = /^[a-z0-9][a-z0-9._-]{2,59}$/;

/** Hỏi lại trước thao tác có hệ quả ngay (đặt lại mật khẩu, khóa tài khoản, cấp lại mã màn hình). */
interface CauHoi { noiDung: string; nut: string; nguyHiem?: boolean; lam: () => Promise<void> }
function HoiXacNhan({ hoi, dangLam, onKhong }: { hoi: CauHoi | null; dangLam: boolean; onKhong: () => void }) {
  if (!hoi) return null;
  return (
    <div className="khung-goi-y" role="alertdialog" aria-label="Xác nhận">
      <p>{hoi.noiDung}</p>
      <div className="hang-nut">
        <button type="button" className="nut phu-nut nho" onClick={onKhong} disabled={dangLam}>Không</button>
        <button type="button" className={`nut ${hoi.nguyHiem ? 'nguy-hiem' : 'chinh'} nho`} disabled={dangLam} onClick={() => { void hoi.lam(); }}>{hoi.nut}</button>
      </div>
    </div>
  );
}

function TaiKhoanCuaDonVi({ api, dv, quanLy, onDoi }: { api: ApiNsx; dv: ChiTietDonVi; quanLy: boolean; onDoi: (tb: string) => void }) {
  const [ds, setDs] = useState<TaiKhoanDv[] | null>(null);
  const [loi, setLoi] = useState('');
  const [them, setThem] = useState(false);
  const [mk, setMk] = useState<{ ten: string; mk: string } | null>(null);
  const [dangLam, setDangLam] = useState('');
  const [hoi, setHoi] = useState<CauHoi | null>(null);
  const tai = () => { api.taiKhoan(dv.ma).then(setDs).catch((e) => setLoi((e as Error).message)); };
  useEffect(tai, [api, dv.ma]);
  const tenAp = (ma: string | null) => (ma ? dv.ap.find((a) => a.ma === ma)?.ten ?? ma : '');
  async function lam(id: string, viec: () => Promise<void>) {
    setDangLam(id); setLoi('');
    try { await viec(); } catch (e) { setLoi((e as Error).message); } finally { setDangLam(''); setHoi(null); }
  }
  return (
    <div className="the khung-bang" tabIndex={0} role="region" aria-label="Bảng tài khoản của đơn vị, cuộn ngang được" style={{ marginTop: 16 }}>
      <div className="the-dau">
        <h2>Tài khoản của đơn vị</h2>
        {quanLy && <button type="button" className="nut chinh nho" onClick={() => setThem(true)}><BieuTuong ten="them" /> Tạo tài khoản</button>}
      </div>
      <BaoLoi loi={loi} />
      <HoiXacNhan hoi={hoi} dangLam={!!dangLam} onKhong={() => setHoi(null)} />
      {!ds && !loi && <DangTai />}
      {ds && ds.length === 0 && <Rong tieuDe="Chưa có tài khoản." moTa="Bấm Tạo tài khoản để cấp tài khoản đầu tiên cho đơn vị." />}
      {ds && ds.length > 0 && (
        <table className="bang">
          <caption className="an">Tài khoản của {dv.ten}</caption>
          <thead><tr><th scope="col">Họ tên</th><th scope="col">Tên đăng nhập</th><th scope="col">Vai trò</th><th scope="col">Tình trạng</th>{quanLy && <th scope="col"><span className="an">Thao tác</span></th>}</tr></thead>
          <tbody>
            {ds.map((t) => (
              <tr key={t.id}>
                <td>{t.ho_ten}{t.email && <p className="phu nho-chu">{t.email}</p>}</td>
                <td>{t.ten_dang_nhap}</td>
                <td>{t.vai_tro.map((v) => TEN_VAI_TRO_DV[v]).join(', ') || '—'}{t.ap_ma && <p className="phu nho-chu">{tenAp(t.ap_ma)}</p>}</td>
                <td>
                  {t.bat ? <span className="nhan-tt tt-da_duyet">Đang dùng</span> : <span className="nhan-tt tt-go">Đã khóa</span>}
                  {t.viec_can_lam.length > 0 && <p className="phu nho-chu">Chưa đăng nhập lần đầu</p>}
                </td>
                {quanLy && (
                  <td className="hang-nut nho">
                    <button type="button" className="nut phu-nut nho" disabled={dangLam === t.id}
                      onClick={() => setHoi({ noiDung: `Đặt mật khẩu tạm mới cho ${t.ten_dang_nhap}? Mật khẩu cũ hết hiệu lực ngay.`, nut: 'Đặt lại', lam: () => lam(t.id, async () => { const r = await api.datLaiMatKhau(dv.ma, t.id); setMk({ ten: t.ten_dang_nhap, mk: r.mat_khau_tam }); onDoi(`Đã đặt lại mật khẩu cho ${t.ten_dang_nhap}.`); }) })}>
                      Đặt lại mật khẩu
                    </button>
                    <button type="button" className={`nut nho ${t.bat ? 'nguy-hiem-vien' : 'phu-nut'}`} disabled={dangLam === t.id}
                      onClick={() => setHoi({ noiDung: t.bat ? `Khóa tài khoản ${t.ten_dang_nhap}? Người này bị đăng xuất và không đăng nhập được cho tới khi mở khóa.` : `Mở khóa tài khoản ${t.ten_dang_nhap}?`, nut: t.bat ? 'Khóa' : 'Mở khóa', nguyHiem: t.bat, lam: () => lam(t.id, async () => { await api.batTatTaiKhoan(dv.ma, t.id, !t.bat); onDoi(t.bat ? `Đã khóa ${t.ten_dang_nhap}.` : `Đã mở ${t.ten_dang_nhap}.`); tai(); }) })}>
                      {t.bat ? 'Khóa' : 'Mở khóa'}
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <HopTaoTaiKhoan api={api} dv={dv} mo={them} onDong={() => setThem(false)}
        onXong={(ten, matKhau) => { setThem(false); setMk({ ten, mk: matKhau }); onDoi(`Đã tạo tài khoản ${ten}.`); tai(); }} />
      <HopMotLan mo={!!mk} tieuDe="Mật khẩu tạm" nhan={`Tài khoản ${mk?.ten ?? ''} đăng nhập tại ${dv.nguon[0] ?? ''}/quan-tri/ bằng mật khẩu tạm:`}
        giaTri={mk?.mk ?? ''} moTa="Mật khẩu chỉ hiện lúc này. Lần đăng nhập đầu, người dùng phải đổi mật khẩu và cài xác thực hai lớp. Gửi mật khẩu cho đúng người qua kênh riêng."
        onDong={() => setMk(null)} />
    </div>
  );
}

function HopTaoTaiKhoan(p: { api: ApiNsx; dv: ChiTietDonVi; mo: boolean; onDong: () => void; onXong: (ten: string, matKhau: string) => void }) {
  const bm = useBieuMau();
  const [hoTen, setHoTen] = useState('');
  const [ten, setTen] = useState('');
  const [email, setEmail] = useState('');
  const [vaiTro, setVaiTro] = useState<VaiTroDonVi[]>(['quan_tri_xa']);
  const [apMa, setApMa] = useState('');
  useEffect(() => { if (p.mo) { setHoTen(''); setTen(''); setEmail(''); setVaiTro(['quan_tri_xa']); setApMa(''); bm.kiem({}); } }, [p.mo]);
  const canAp = vaiTro.includes('can_bo_ap');
  async function gui(e: FormEvent) {
    e.preventDefault();
    const l: Record<string, string> = {};
    if (hoTen.trim().length < 2) l.tkHoTen = 'Nhập họ tên.';
    if (!TEN_DANG_NHAP_RE.test(ten)) l.tkTen = 'Từ 3 đến 60 ký tự: chữ thường không dấu, số, dấu chấm, gạch ngang, gạch dưới.';
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) l.tkEmail = 'Thư điện tử không hợp lệ.';
    if (vaiTro.length === 0) l.tkVaiTro = 'Chọn ít nhất một vai trò.';
    if (canAp && !apMa) l.tkAp = `Cán bộ ${p.dv.ten_goi_co_so} phải gắn với một ${p.dv.ten_goi_co_so}.`;
    if (!bm.kiem(l)) return;
    await bm.luu(async () => {
      const r = await p.api.taoTaiKhoan(p.dv.ma, { ten_dang_nhap: ten, ho_ten: hoTen.trim(), ...(email ? { email } : {}), vai_tro: vaiTro, ap_ma: apMa || null });
      p.onXong(r.ten_dang_nhap, r.mat_khau_tam);
    });
  }
  return (
    <HopThoai mo={p.mo} tieuDe={`Tạo tài khoản – ${p.dv.ten}`} onDong={p.onDong}>
      <form className="bieu-mau" onSubmit={gui} noValidate>
        <BaoLoi loi={bm.loi.chung ?? ''} />
        <O id="tkHoTen" nhan="Họ tên" batBuoc baoLoi={bm.baoLoi('tkHoTen')}>
          <input id="bm-tkHoTen" value={hoTen} autoComplete="off" {...bm.aria('tkHoTen')}
            onChange={(e) => { setHoTen(e.target.value); if (!ten || ten === maTuTen(hoTen, []).replace(/-/g, '.')) setTen(maTuTen(e.target.value, []).replace(/-/g, '.')); }} />
        </O>
        <div className="hai-cot">
          <O id="tkTen" nhan="Tên đăng nhập" batBuoc goiY="Ví dụ nguyen.van.an" baoLoi={bm.baoLoi('tkTen')}>
            <input id="bm-tkTen" value={ten} autoComplete="off" {...bm.aria('tkTen')} onChange={(e) => setTen(e.target.value.toLowerCase().trim())} />
          </O>
          <O id="tkEmail" nhan="Thư điện tử (không bắt buộc)" baoLoi={bm.baoLoi('tkEmail')}>
            <input id="bm-tkEmail" type="email" value={email} autoComplete="off" {...bm.aria('tkEmail')} onChange={(e) => setEmail(e.target.value.trim())} />
          </O>
        </div>
        <fieldset className="o" aria-describedby={bm.loi.tkVaiTro ? 'loi-tkVaiTro' : undefined}>
          <legend>Vai trò<span className="bat-buoc" aria-hidden="true"> *</span></legend>
          <div className="hang-chip">
            {(Object.keys(TEN_VAI_TRO_DV) as VaiTroDonVi[]).map((v) => (
              <label key={v} className="chip">
                <input type="checkbox" checked={vaiTro.includes(v)} onChange={(e) => setVaiTro(e.target.checked ? [...vaiTro, v] : vaiTro.filter((x) => x !== v))} />
                {v === 'can_bo_ap' ? `Cán bộ ${p.dv.ten_goi_co_so}` : TEN_VAI_TRO_DV[v]}
              </label>
            ))}
          </div>
          {bm.loi.tkVaiTro && <p id="loi-tkVaiTro" className="loi-o" role="alert">{bm.loi.tkVaiTro}</p>}
        </fieldset>
        {(canAp || vaiTro.includes('ky_thuat')) && (
          <O id="tkAp" nhan={`${p.dv.ten_goi_co_so[0]!.toUpperCase()}${p.dv.ten_goi_co_so.slice(1)} phụ trách`} batBuoc={canAp} baoLoi={bm.baoLoi('tkAp')}>
            <select id="bm-tkAp" value={apMa} {...bm.aria('tkAp')} onChange={(e) => setApMa(e.target.value)}>
              <option value="">{canAp ? `Chọn ${p.dv.ten_goi_co_so}` : 'Cấp xã (không gắn)'}</option>
              {p.dv.ap.map((a) => <option key={a.ma} value={a.ma}>{a.ten}</option>)}
            </select>
          </O>
        )}
        <NutBieuMau dangLuu={bm.dangLuu} onHuy={p.onDong} nhan="Tạo tài khoản" />
      </form>
    </HopThoai>
  );
}

const TEN_TT_MH: Record<ManHinhNsx['trang_thai'], [string, string]> = {
  cho_kich_hoat: ['Chờ kích hoạt', 'tt-cho_duyet'], hoat_dong: ['Đang hoạt động', 'tt-da_duyet'],
  mat_ket_noi: ['Mất kết nối', 'tt-tra_lai'], vo_hieu: ['Đã vô hiệu', 'tt-go'],
};

function ManHinhCacXa({ api, toi }: { api: ApiNsx; toi: ToiNsx }) {
  const [ds, setDs] = useState<ManHinhNsx[] | null>(null);
  const [dsDv, setDsDv] = useState<DonVi[]>([]);
  const [loc, setLoc] = useState('');
  const [loi, setLoi] = useState('');
  const [tb, setTb] = useState('');
  const [them, setThem] = useState(false);
  const [ma, setMa] = useState<{ ten: string; ma: string; diaChi: string } | null>(null);
  const tai = () => { api.manHinh(loc || undefined).then(setDs).catch((e) => setLoi((e as Error).message)); };
  useEffect(() => { api.dsDonVi().then(setDsDv).catch(() => undefined); }, [api]);
  useEffect(tai, [api, loc]);
  useEffect(() => { const t = window.setInterval(tai, 30_000); return () => window.clearInterval(t); }, [api, loc]);
  const [hoi, setHoi] = useState<CauHoi | null>(null);
  const [dangLam, setDangLam] = useState(false);
  // Tên miền của xã: ưu tiên tên miền riêng, nếu không thì <mã>.<tên miền gốc>.
  const goc = (maDv: string) => dsDv.find((d) => d.ma === maDv)?.ten_mien_rieng?.[0] ?? `${maDv}.${toi.ten_mien_goc}`;
  const dem = (t: ManHinhNsx['trang_thai']) => ds?.filter((m) => m.trang_thai === t).length ?? 0;
  return (
    <section>
      <DauTrang tieuDe="Màn hình các xã" moTa="Màn hình tại ấp của mọi xã, phường: tình trạng, lần báo gần nhất; thêm màn hình và lấy mã kích hoạt.">
        <button type="button" className="nut chinh" onClick={() => setThem(true)}><BieuTuong ten="them" /> Thêm màn hình</button>
      </DauTrang>
      <ThongBao tb={tb} />
      <BaoLoi loi={loi} />
      <HoiXacNhan hoi={hoi} dangLam={dangLam} onKhong={() => setHoi(null)} />
      <div className="luoi-so">
        <TheSo nhan="Đang hoạt động" gia={dem('hoat_dong')} bieuTuong="manHinh" mau="o3" />
        <TheSo nhan="Mất kết nối" gia={dem('mat_ket_noi')} bieuTuong="canhBao" mau="o4" />
        <TheSo nhan="Chờ kích hoạt" gia={dem('cho_kich_hoat')} bieuTuong="hangCho" mau="o2" />
      </div>
      <div className="the khung-bang" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang được">
        <div className="the-dau">
          <label htmlFor="loc-dv-mh" className="an">Lọc theo đơn vị</label>
          <select id="loc-dv-mh" value={loc} onChange={(e) => setLoc(e.target.value)}>
            <option value="">Tất cả xã, phường</option>
            {dsDv.map((d) => <option key={d.ma} value={d.ma}>{d.ten}</option>)}
          </select>
        </div>
        {!ds && !loi && <DangTai />}
        {ds && ds.length === 0 && <Rong tieuDe="Chưa có màn hình." moTa="Bấm Thêm màn hình, chọn xã và ấp để lấy mã kích hoạt." />}
        {ds && ds.length > 0 && (
          <table className="bang">
            <caption className="an">Danh sách màn hình</caption>
            <thead><tr><th scope="col">Màn hình</th><th scope="col">Đơn vị</th><th scope="col">Tình trạng</th><th scope="col">Thiết bị</th><th scope="col">Báo gần nhất</th><th scope="col"><span className="an">Thao tác</span></th></tr></thead>
            <tbody>
              {ds.map((m) => (
                <tr key={`${m.don_vi_ma}-${m.id}`}>
                  <td>{m.ten}</td>
                  <td>{m.don_vi_ten}{m.ap_ten && <p className="phu nho-chu">{m.ap_ten}</p>}</td>
                  <td><span className={`nhan-tt ${TEN_TT_MH[m.trang_thai][1]}`}>{TEN_TT_MH[m.trang_thai][0]}</span></td>
                  <td className="nho-chu">{m.model ?? '—'}{m.phien_ban && <p className="phu">{m.phien_ban}</p>}</td>
                  <td className="nho-chu">{m.lan_bao_cuoi ? truoc(m.lan_bao_cuoi) : 'Chưa báo'}</td>
                  <td>
                    {m.trang_thai !== 'vo_hieu' && (
                      <button type="button" className="nut phu-nut nho" disabled={dangLam} onClick={() => setHoi({
                        noiDung: `Cấp mã mới cho ${m.ten}? Nếu màn hình đang chạy, khóa của máy hết hiệu lực ngay và phải kích hoạt lại.`, nut: 'Cấp mã mới',
                        lam: async () => {
                          setDangLam(true); setLoi('');
                          try { const r = await api.capLaiMa(m.don_vi_ma, Number(m.id)); setMa({ ten: m.ten, ma: r.ma_kich_hoat, diaChi: goc(m.don_vi_ma) }); setTb(`Đã cấp lại mã cho ${m.ten}.`); tai(); }
                          catch (e) { setLoi((e as Error).message); }
                          finally { setDangLam(false); setHoi(null); }
                        },
                      })}>Cấp lại mã</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <HopThemManHinhNsx api={api} dsDv={dsDv} mo={them} macDinh={loc} onDong={() => setThem(false)}
        onXong={(ten, m, maDv) => { setThem(false); setMa({ ten, ma: m, diaChi: goc(maDv) }); setTb(`Đã thêm ${ten}.`); tai(); }} />
      <HopMotLan mo={!!ma} tieuDe="Mã kích hoạt màn hình" giaTri={ma?.ma ?? ''}
        nhan={`Trên màn hình ${ma?.ten ?? ''}: cài ứng dụng, nhập tên miền ${ma?.diaChi ?? ''}, rồi nhập mã:`}
        moTa="Mã dùng một lần, hết hạn sau 7 ngày. Mã chỉ hiện lúc này; nếu quên, bấm Cấp lại mã."
        onDong={() => setMa(null)} />
    </section>
  );
}

function HopThemManHinhNsx(p: { api: ApiNsx; dsDv: DonVi[]; mo: boolean; macDinh: string; onDong: () => void; onXong: (ten: string, ma: string, maDv: string) => void }) {
  const bm = useBieuMau();
  const [maDv, setMaDv] = useState('');
  const [dv, setDv] = useState<ChiTietDonVi | null>(null);
  const [apMa, setApMa] = useState('');
  const [ten, setTen] = useState('');
  const [suaTen, setSuaTen] = useState(false);
  useEffect(() => { if (p.mo) { setMaDv(p.macDinh); setApMa(''); setTen(''); setSuaTen(false); bm.kiem({}); } }, [p.mo]);
  useEffect(() => { setDv(null); if (maDv) p.api.donVi(maDv).then(setDv).catch(() => undefined); }, [maDv, p.api]);
  const ap = dv?.ap.find((a) => a.ma === apMa);
  const tenGoiY = ap ? `Màn hình Nhà văn hóa ${ap.ten.toLocaleLowerCase('vi').startsWith(dv!.ten_goi_co_so) ? ap.ten : `${dv!.ten_goi_co_so} ${ap.ten}`}` : '';
  const tenDung = suaTen ? ten : tenGoiY;
  async function gui(e: FormEvent) {
    e.preventDefault();
    const l: Record<string, string> = {};
    if (!maDv) l.mhDv = 'Chọn xã, phường.';
    if (tenDung.trim().length < 2) l.mhTen = 'Nhập tên màn hình.';
    if (!bm.kiem(l)) return;
    await bm.luu(async () => { const r = await p.api.themManHinh(maDv, tenDung.trim(), apMa || null); p.onXong(r.ten, r.ma_kich_hoat, maDv); });
  }
  return (
    <HopThoai mo={p.mo} tieuDe="Thêm màn hình" onDong={p.onDong}>
      <form className="bieu-mau" onSubmit={gui} noValidate>
        <BaoLoi loi={bm.loi.chung ?? ''} />
        <O id="mhDv" nhan="Xã, phường" batBuoc baoLoi={bm.baoLoi('mhDv')}>
          <select id="bm-mhDv" value={maDv} {...bm.aria('mhDv')} onChange={(e) => { setMaDv(e.target.value); setApMa(''); }}>
            <option value="">Chọn xã, phường</option>
            {p.dsDv.map((d) => <option key={d.ma} value={d.ma}>{d.ten}</option>)}
          </select>
        </O>
        <O id="mhAp" nhan={`Đặt tại ${dv?.ten_goi_co_so ?? 'ấp'}`} goiY="Màn hình phát nội dung chung của xã và nội dung riêng của nơi đặt.">
          <select id="bm-mhAp" value={apMa} disabled={!dv} onChange={(e) => setApMa(e.target.value)}>
            <option value="">Trụ sở xã (không gắn {dv?.ten_goi_co_so ?? 'ấp'})</option>
            {dv?.ap.map((a) => <option key={a.ma} value={a.ma}>{a.ten}</option>)}
          </select>
        </O>
        <O id="mhTen" nhan="Tên màn hình" batBuoc baoLoi={bm.baoLoi('mhTen')}>
          <input id="bm-mhTen" value={tenDung} {...bm.aria('mhTen')} onChange={(e) => { setSuaTen(true); setTen(e.target.value); }} />
        </O>
        <NutBieuMau dangLuu={bm.dangLuu} onHuy={p.onDong} nhan="Thêm và lấy mã kích hoạt" />
      </form>
    </HopThoai>
  );
}
