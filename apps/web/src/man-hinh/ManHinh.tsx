import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { TEN_LOAI_DIEM, type Diem, type KetQuaChiDuong, type KieuDi, type LoaiNoiDung, type NoiDung, type SanPham } from '../kieu';
import { LatSach } from '../LatSach';
import { MaQr } from '../MaQr';
import { Anh, BieuTuong, BT_BUOC, NhanSao, type TenBieuTuong } from '../thanh-phan';
import {
  bangGio, chuChimBay, chuKhoangCach, chuMoCua, chuThoiGian, coTheDoc, docTo, doanVan, dongNoiBat, dsAnhDiem, dungDoc, gioVN, khoangCachM, ngayVN, thuVN, timVideo, trangThaiMoCua,
} from '../tien-ich';
import { duongTuNhaVanHoa } from './duong-di';
import { cauNoi, ngheCamBien } from './cau-noi';
import { kho } from './kho';
import { dangHien, dsPhatCho, kichHoat, trongGioBat, type DuLieuMay } from './may-tram';
import { baoGiaLap, useVanHanh, useVanHanhGiaLap, type TrangThaiVanHanh } from './van-hanh';

const BanDo = lazy(() => import('../BanDo').then((m) => ({ default: m.BanDo })));

const goc = () => window.location.origin;
/** Đường dẫn mã QR: /d/<mã> (đếm lượt quét). Màn hình giả lập (trang thử radar) dẫn thẳng tới trang, không tính lượt quét thật. */
const TRANG_QR: Record<string, string> = { a: '/ap/', n: '/noi-dung/', s: '/san-pham/', d: '/diem/', c: '/chi-duong/' };
function qrUrl(ma: string) {
  if (new URLSearchParams(window.location.search).has('gia-lap')) {
    // c<id>-<mã ấp>: đường đi từ nhà văn hóa ấp đến điểm.
    const [id, ap] = ma.slice(1).split(/-(.+)/);
    if (ma[0] === 'c') return `${goc()}/chi-duong/${id}${ap ? `?tu=${ap}` : ''}`;
    return `${goc()}${TRANG_QR[ma[0]!] ?? '/'}${ma.slice(1)}`;
  }
  return `${goc()}/d/${ma}`;
}
const TEN_LOAI: Record<LoaiNoiDung, string> = { tin: 'Tin tức', lich_su: 'Lịch sử, truyền thống', sach: 'Sách điện tử', anh: 'Ảnh và video', video: 'Ảnh và video' };

// ======================= Gốc: kích hoạt hoặc vận hành =======================
export function ManHinhTaiAp() {
  // Môi trường thử radar nhúng /man-hinh?gia-lap=1: không kích hoạt, không lưu, không gửi gì lên máy chủ.
  const giaLap = useMemo(() => new URLSearchParams(window.location.search), []);
  if (giaLap.has('gia-lap')) return <VanHanhGiaLap apId={Number(giaLap.get('ap_id')) || null} />;
  return <ManHinhThat />;
}

function VanHanhGiaLap({ apId }: { apId: number | null }) {
  const vh = useVanHanhGiaLap(apId);
  return <ManVanHanh vh={vh} giaLap />;
}

function VanHanhThat({ khoa, onMatKhoa }: { khoa: string; onMatKhoa: () => void }) {
  const vh = useVanHanh(khoa, onMatKhoa);
  return <ManVanHanh vh={vh} />;
}

function ManHinhThat() {
  const [khoa, setKhoa] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    (async () => setKhoa(cauNoi.docKhoa() ?? (await kho.doc<string>('khoa')) ?? null))();
  }, []);
  const matKhoa = useCallback(async () => {
    await kho.xoaHet(); cauNoi.luuKhoa('');
    setKhoa(null);
  }, []);
  if (khoa === undefined) return <div className="mh-goc mh-giua"><p className="mh-chu-lon">Đang khởi động…</p></div>;
  if (!khoa) return <KichHoat onXong={async (k) => { await kho.ghi('khoa', k); cauNoi.luuKhoa(k); setKhoa(k); }} />;
  return <VanHanhThat khoa={khoa} onMatKhoa={matKhoa} />;
}

function KichHoat({ onXong }: { onXong: (khoa: string) => void }) {
  const [ma, setMa] = useState('');
  const [loi, setLoi] = useState('');
  const [dang, setDang] = useState(false);
  async function gui(e: FormEvent) {
    e.preventDefault();
    setLoi(''); setDang(true);
    try {
      const tb = cauNoi.thongTinMay();
      const thietBi = Object.fromEntries(Object.entries(tb).filter(([k]) => ['model', 'android', 'phien_ban_ung_dung', 'ma_may'].includes(k)).map(([k, v]) => [k, String(v).slice(0, k === 'android' ? 20 : k === 'phien_ban_ung_dung' ? 30 : 100)]));
      const kq = await kichHoat(ma.trim(), thietBi);
      onXong(kq.khoa);
    } catch (e) { setLoi((e as Error).message); } finally { setDang(false); }
  }
  return (
    <main className="mh-goc mh-giua mh-kich-hoat">
      <div className="mh-the">
        <h1>Kích hoạt màn hình</h1>
        <p>Nhập mã kích hoạt 8 ký tự do quản trị cấp trong mục <strong>Màn hình tại ấp</strong> của trang quản trị.</p>
        <form onSubmit={gui}>
          <label htmlFor="ma-kh" className="an">Mã kích hoạt</label>
          <input id="ma-kh" value={ma} onChange={(e) => setMa(e.target.value.toUpperCase())} placeholder="XXXX-XXXX" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={12} autoFocus />
          {loi && <p className="mh-loi" role="alert">{loi}</p>}
          <button type="submit" className="mh-nut mh-nut-chinh" disabled={dang || ma.replace(/[^A-Za-z0-9]/g, '').length < 8}>{dang ? 'Đang kích hoạt…' : 'Kích hoạt'}</button>
        </form>
      </div>
    </main>
  );
}

// ======================= Vận hành =======================
type Man =
  | { kieu: 'chu' } | { kieu: 'ds'; loai: LoaiNoiDung[]; tieuDe: string } | { kieu: 'nd'; id: number }
  | { kieu: 'ban_do'; diem?: number } | { kieu: 'sp' } | { kieu: 'sp_ct'; id: number } | { kieu: 'diem'; id: number } | { kieu: 'ap' };

function ManVanHanh({ vh, giaLap = false }: { vh: TrangThaiVanHanh; giaLap?: boolean }) {
  const { du, cauHinh } = vh;
  const [che, setChe] = useState<'cho' | 'dung' | 'tat'>('cho');
  const [chao, setChao] = useState(false);
  const [ngan, setNgan] = useState<Man[]>([{ kieu: 'chu' }]);
  const lanCuoi = useRef(Date.now());
  /** Lần chạm gần nhất: radar thấy người mà không ai chạm thì chỉ giữ trang thêm một khoảng, tránh kẹt khi radar thấy người/vật đứng yên. */
  const lanCham = useRef(Date.now());
  const coNguoi = useRef(false);
  const cheRef = useRef(che);
  cheRef.current = che;
  const ap = du?.ap.find((a) => a.id === du.man_hinh.ap_id);

  // Giao diện: cấu hình màn hình → ấp → xã (máy chủ đã tính sẵn).
  useEffect(() => { document.documentElement.dataset.giaoDien = cauHinh.giao_dien ?? du?.giao_dien ?? 'A'; }, [cauHinh.giao_dien, du?.giao_dien]);

  const veCho = useCallback(() => { dungDoc(); setNgan([{ kieu: 'chu' }]); setChe('cho'); }, []);
  const thucDay = useCallback(() => {
    lanCuoi.current = Date.now();
    lanCham.current = Date.now();
    setChe((c) => {
      if (c !== 'dung') { vh.dem('luot_cham'); cauNoi.datManHinh(true); }
      return 'dung';
    });
  }, [vh]);

  // Cảm biến: có người đến → hiện lời chào trên màn hình chờ, bật màn hình nếu đang trong giờ.
  useEffect(() => ngheCamBien((co) => {
    const truoc = coNguoi.current;
    coNguoi.current = co;
    if (co) lanCuoi.current = Date.now();
    if (co && !truoc) {
      vh.dem('co_nguoi_den');
      // Đang tắt (ngoài giờ hoặc bị tắt từ xa): chỉ đếm lượt, không bật đèn, không chào, không đọc to lúc đêm khuya.
      if (cheRef.current === 'tat') {
        if (vh.buocTat || !trongGioBat(cauHinh)) return;
        cauNoi.datManHinh(true); setChe('cho');
      }
      setChao(true);
      if (cauHinh.doc_tu_dong) docTo('Xin chào bà con. Mời bà con chạm vào màn hình để xem thông tin.', cauHinh.am_luong / 100);
      setTimeout(() => setChao(false), 8000);
    }
  }), [vh, cauHinh]);

  // Hết thời gian không có ai và không chạm → về màn hình chờ; ngoài giờ hoặc bị tắt từ xa → tắt.
  useEffect(() => {
    const t = setInterval(() => {
      const bayGio = Date.now();
      // Về chờ khi: không có ai và quá thời gian chờ; hoặc có người đứng gần nhưng không chạm quá gấp đôi thời gian chờ.
      const ranh = (bayGio - lanCuoi.current > cauHinh.cho_sau_giay * 1000 && !coNguoi.current)
        || bayGio - lanCham.current > cauHinh.cho_sau_giay * 2000;
      const tat = vh.buocTat || !trongGioBat(cauHinh);
      setChe((c) => {
        if (c === 'dung' && ranh) { dungDoc(); setNgan([{ kieu: 'chu' }]); return tat ? 'tat' : 'cho'; }
        if (c === 'cho' && tat && ranh) { cauNoi.datManHinh(false); return 'tat'; }
        if (c === 'tat' && !tat) { cauNoi.datManHinh(true); return 'cho'; }
        return c;
      });
    }, 5000);
    return () => clearInterval(t);
  }, [cauHinh, vh.buocTat]);

  const den = (m: Man) => { lanCuoi.current = Date.now(); dungDoc(); setNgan((n) => [...n, m]); };
  const lui = () => { dungDoc(); setNgan((n) => (n.length > 1 ? n.slice(0, -1) : n)); };
  const veChu = () => { dungDoc(); setNgan([{ kieu: 'chu' }]); };

  if (!du) {
    return (
      <div className="mh-goc mh-giua">
        <p className="mh-chu-lon">{vh.loiKetNoi ? 'Chưa tải được nội dung lần đầu' : 'Đang tải nội dung…'}</p>
        {vh.loiKetNoi && <p className="mh-chu-vua">{vh.loiKetNoi}. Màn hình sẽ tự thử lại.</p>}
      </div>
    );
  }
  const man = ngan[ngan.length - 1]!;
  return (
    <>
    {giaLap && <BaoTrangThai che={che} chao={chao} man={man.kieu} />}
    <div className="mh-goc" onPointerDownCapture={thucDay} onKeyDownCapture={thucDay}>
      {che === 'tat' && <div className="mh-tat" aria-hidden="true" />}
      {che === 'cho' && <ManCho du={du} chao={chao} tenAp={ap?.ten} onCham={thucDay} />}
      {che === 'dung' && (
        <div className="mh-khung">
          {man.kieu === 'chu' && <TrangChuMh du={du} den={den} />}
          {man.kieu === 'ds' && <DanhSachMh du={du} loai={man.loai} tieuDe={man.tieuDe} den={den} />}
          {man.kieu === 'nd' && <NoiDungMh du={du} id={man.id} vh={vh} />}
          {man.kieu === 'sp' && <SanPhamMh du={du} den={den} />}
          {man.kieu === 'sp_ct' && <SanPhamCtMh du={du} id={man.id} vh={vh} den={den} />}
          {man.kieu === 'diem' && <DiemMh du={du} id={man.id} vh={vh} den={den} />}
          {man.kieu === 'ban_do' && <BanDoMh du={du} diemChon={man.diem} den={den} />}
          {man.kieu === 'ap' && <ApMh du={du} />}
          {man.kieu !== 'chu' && (
            <nav className="mh-thanh-duoi" aria-label="Điều hướng">
              <button type="button" className="mh-nut mh-nut-phu" onClick={lui}><BieuTuong ten="trai" co={40} /> Quay lại</button>
              <button type="button" className="mh-nut mh-nut-chinh" onClick={veChu}><BieuTuong ten="nha" co={40} /> Trang chính</button>
            </nav>
          )}
        </div>
      )}
      <ChanTrangThai vh={vh} onAnChuoi={veCho} />
    </div>
    </>
  );
}

/** Màn hình giả lập báo trạng thái hiển thị cho trang thử radar mỗi khi đổi. */
function BaoTrangThai({ che, chao, man }: { che: 'cho' | 'dung' | 'tat'; chao: boolean; man: string }) {
  useEffect(() => { baoGiaLap({ loai: 'trang_thai', che, chao, man }); }, [che, chao, man]);
  return null;
}

/** Góc dưới: dấu hiệu mất mạng (để cán bộ biết), nhấn giữ 5 giây để về màn hình chờ. */
function ChanTrangThai({ vh, onAnChuoi }: { vh: TrangThaiVanHanh; onAnChuoi: () => void }) {
  const giu = useRef<number | undefined>(undefined);
  return (
    <div className="mh-trang-thai" onPointerDown={() => { giu.current = window.setTimeout(onAnChuoi, 5000); }} onPointerUp={() => clearTimeout(giu.current)}>
      {vh.loiKetNoi && <span title={vh.loiKetNoi}>● Ngoại tuyến – đang dùng dữ liệu đã lưu</span>}
    </div>
  );
}

function DongHo() {
  const [bay, setBay] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setBay(new Date()), 15_000); return () => clearInterval(t); }, []);
  return (
    <div className="mh-dong-ho">
      <strong>{gioVN(bay)}</strong>
      <span>{ngayVN(bay.toISOString(), 'dai')}</span>
    </div>
  );
}

function DauMh({ du }: { du: DuLieuMay }) {
  const ap = du.ap.find((a) => a.id === du.man_hinh.ap_id);
  return (
    <header className="mh-dau">
      <div className="mh-dau-trai">
        {du.don_vi.logo ? <img src={du.don_vi.logo} alt="" className="mh-logo" /> : <span className="mh-logo mh-logo-trong" aria-hidden="true"><BieuTuong ten="nha" co={44} /></span>}
        <div><div className="mh-dau-phu">{du.don_vi.ten}</div><div className="mh-dau-ten">{ap?.ten ?? du.man_hinh.ten}</div></div>
      </div>
      <DongHo />
    </header>
  );
}

// ======================= Màn hình chờ =======================
function ManCho({ du, chao, tenAp, onCham }: { du: DuLieuMay; chao: boolean; tenAp?: string; onCham: () => void }) {
  const ds = useMemo(() => dsPhatCho(du), [du]);
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => x + 1), 10_000); return () => clearInterval(t); }, []);
  const nd = ds.length ? ds[i % ds.length] : undefined;
  const apMa = du.ap.find((a) => a.id === du.man_hinh.ap_id)?.ma;
  return (
    <button type="button" className="mh-cho" onClick={onCham} aria-label="Chạm để bắt đầu">
      <DauMh du={du} />
      {nd ? (
        <div className="mh-cho-trinh-chieu" key={nd.id}>
          {nd.anh_bia ? <Anh src={nd.anh_bia} alt="" className="mh-cho-anh" /> : (
            // Tin không có ảnh: nền họa tiết theo giao diện, không để khung xám trống.
            <div className="mh-cho-anh mh-cho-anh-thay" aria-hidden="true"><BieuTuong ten="nha" co={280} /><span>{tenAp ?? du.don_vi.ten}</span></div>
          )}
          <div className="mh-cho-chu">
            <span className="mh-nhan mh-nhan-cam">{TEN_LOAI[nd.loai]}</span>
            <strong>{nd.tieu_de}</strong>
            {nd.tom_tat && <span>{nd.tom_tat}</span>}
          </div>
        </div>
      ) : <div className="mh-cho-trinh-chieu mh-giua"><p className="mh-chu-lon">{tenAp ?? du.don_vi.ten}</p></div>}
      <div className={`mh-chao${chao ? ' hien' : ''}`} aria-live="polite">{chao ? 'Xin chào bà con! Mời chạm vào màn hình để xem thông tin.' : ''}</div>
      <div className="mh-cho-chan">
        <span className="mh-cham"><span className="mh-gon" aria-hidden="true" />Chạm vào màn hình để bắt đầu</span>
        {apMa && <span className="mh-qr-nho"><MaQr url={qrUrl(`a${apMa}`)} co={150} moTa="Mã QR mở trang của ấp trên điện thoại" /><span>Quét để xem<br />trên điện thoại</span></span>}
      </div>
    </button>
  );
}

// ======================= Trang chính =======================
/** Biểu tượng thay ảnh khi nội dung không có ảnh đại diện (không để khung trống). */
const BT_LOAI: Record<LoaiNoiDung, TenBieuTuong> = { tin: 'tin', lich_su: 'lichSu', sach: 'sach', anh: 'anh', video: 'video' };
const O_CHU: { tieuDe: string; phu: string; bt: TenBieuTuong; o: number; man: Man }[] = [
  { tieuDe: 'Tin chính sách', phu: 'Thông báo mới', bt: 'tin', o: 1, man: { kieu: 'ds', loai: ['tin'], tieuDe: 'Tin chính sách, thông báo' } },
  { tieuDe: 'Lịch sử ấp', phu: 'Di tích, truyền thống', bt: 'lichSu', o: 2, man: { kieu: 'ap' } },
  { tieuDe: 'Thư viện sách', phu: 'Sách điện tử', bt: 'sach', o: 3, man: { kieu: 'ds', loai: ['sach'], tieuDe: 'Thư viện sách' } },
  { tieuDe: 'Ảnh và video', phu: 'Hoạt động bà con', bt: 'video', o: 4, man: { kieu: 'ds', loai: ['anh', 'video'], tieuDe: 'Ảnh và video' } },
  { tieuDe: 'Bản đồ ấp', phu: 'Điểm đến, đường đi', bt: 'banDo', o: 5, man: { kieu: 'ban_do' } },
  { tieuDe: 'Sản phẩm OCOP', phu: 'Đặc sản các ấp', bt: 'sao', o: 6, man: { kieu: 'sp' } },
];

function TrangChuMh({ du, den }: { du: DuLieuMay; den: (m: Man) => void }) {
  const tin = useMemo(() => du.noi_dung.filter((n) => n.loai === 'tin' && dangHien(n))
    .sort((a, b) => (b.ngay_duyet ?? '').localeCompare(a.ngay_duyet ?? '')), [du]);
  const noiBat = tin.filter((n) => n.anh_bia).slice(0, 5);
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => x + 1), 8000); return () => clearInterval(t); }, []);
  const nb = noiBat.length ? noiBat[i % noiBat.length]! : tin[0];
  const sap = tin[0];
  return (
    <main className="mh-trang mh-chu">
      <DauMh du={du} />
      {nb && (
        <button type="button" className="mh-noi-bat" onClick={() => den({ kieu: 'nd', id: nb.id })}>
          <Anh src={nb.anh_bia} alt="" className="mh-noi-bat-anh" />
          <span className="mh-noi-bat-the">
            <span className="mh-nhan mh-nhan-cam">Tin nổi bật</span>
            <strong>{nb.tieu_de}</strong>
            {noiBat.length > 1 && <span className="mh-cham-trang" aria-hidden="true">{noiBat.map((x, k) => <span key={x.id} className={k === i % noiBat.length ? 'dang' : ''} />)}</span>}
          </span>
        </button>
      )}
      <h1 className="mh-hoi">Bà con muốn xem gì hôm nay?</h1>
      <div className="mh-luoi-o">
        {O_CHU.map((o) => (
          <button key={o.tieuDe} type="button" className="mh-o" style={{ background: `var(--o${o.o}-nen)`, color: `var(--o${o.o}-chu)` }} onClick={() => den(o.man)}>
            <span className="mh-o-bt"><BieuTuong ten={o.bt} co={46} /></span>
            <span><span className="mh-o-ten">{o.tieuDe}</span><span className="mh-o-phu">{o.phu}</span></span>
          </button>
        ))}
      </div>
      {sap && (
        <button type="button" className="mh-bang-tin" onClick={() => den({ kieu: 'nd', id: sap.id })}>
          <span className="mh-nhan mh-nhan-vang">{ngayVN(sap.ngay_duyet).slice(0, 5) || 'Mới'}</span>{sap.tieu_de}
        </button>
      )}
    </main>
  );
}

function TieuDeMh({ tieuDe, phu, qr }: { tieuDe: string; phu?: string; qr?: { url: string; moTa: string } }) {
  return (
    <header className="mh-tieu-de">
      <div>{phu && <div className="mh-dau-phu">{phu}</div>}<h1>{tieuDe}</h1></div>
      {qr && <div className="mh-qr-nho"><MaQr url={qr.url} co={140} moTa={qr.moTa} /><span>Xem trên<br />điện thoại</span></div>}
    </header>
  );
}

function DanhSachMh({ du, loai, tieuDe, den }: { du: DuLieuMay; loai: LoaiNoiDung[]; tieuDe: string; den: (m: Man) => void }) {
  const ds = du.noi_dung.filter((n) => loai.includes(n.loai) && dangHien(n)).sort((a, b) => (b.ngay_duyet ?? '').localeCompare(a.ngay_duyet ?? ''));
  return (
    <main className="mh-trang">
      <TieuDeMh tieuDe={tieuDe} phu={du.don_vi.ten} />
      {ds.length === 0 ? <p className="mh-chu-vua">Chưa có nội dung.</p> : (
        <ul className={loai.includes('sach') ? 'mh-luoi-sach' : 'mh-ds'}>
          {ds.map((n) => (
            <li key={n.id}>
              <button type="button" className={loai.includes('sach') ? 'mh-sach' : 'mh-dong'} onClick={() => den({ kieu: 'nd', id: n.id })}>
                <Anh src={n.anh_bia} alt="" className={loai.includes('sach') ? 'mh-bia-sach' : 'mh-dong-anh'} nenChu={loai.includes('sach') ? n.tieu_de : undefined} thay={loai.includes('sach') ? undefined : BT_LOAI[n.loai]} />
                <span className="mh-dong-chu"><strong>{n.tieu_de}</strong>
                  <span>{n.loai === 'sach' ? `${du.trang_sach.filter((t) => t.noi_dung_id === n.id).length} trang` : ngayVN(n.ngay_duyet)}</span></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function NutDoc({ vanBan, vh, id }: { vanBan: string; vh: TrangThaiVanHanh; id: number }) {
  const [dang, setDang] = useState(false);
  useEffect(() => () => dungDoc(), []);
  if (!coTheDoc()) return null;
  return (
    <button type="button" className={`mh-nut ${dang ? 'mh-nut-phu' : 'mh-nut-chinh'}`} aria-pressed={dang} onClick={() => {
      if (dang) { dungDoc(); setDang(false); return; }
      if (docTo(vanBan, vh.cauHinh.am_luong / 100, () => setDang(false))) { setDang(true); vh.dem('nghe_doc', id); }
    }}><BieuTuong ten={dang ? 'dung' : 'loa'} co={40} /> {dang ? 'Dừng đọc' : 'Nghe đọc'}</button>
  );
}

function NoiDungMh({ du, id, vh }: { du: DuLieuMay; id: number; vh: TrangThaiVanHanh }) {
  const n = du.noi_dung.find((x) => x.id === id);
  useEffect(() => { if (n) vh.dem('xem_noi_dung', id); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!n) return <main className="mh-trang"><p className="mh-chu-vua">Nội dung đã được gỡ.</p></main>;
  const qr = { url: qrUrl(`n${n.id}`), moTa: 'Mã QR mở bài này trên điện thoại' };
  if (n.loai === 'sach') {
    const trang = du.trang_sach.filter((t) => t.noi_dung_id === n.id).sort((a, b) => a.so_trang - b.so_trang);
    return <main className="mh-trang mh-doc-sach"><TieuDeMh tieuDe={n.tieu_de} phu="Sách điện tử" qr={qr} /><LatSach ten={n.tieu_de} trang={trang} /></main>;
  }
  const video = n.loai === 'video' ? timVideo(n.than_bai) : {};
  return (
    <main className="mh-trang mh-bai">
      <TieuDeMh tieuDe={n.tieu_de} phu={`${TEN_LOAI[n.loai]} · ${ngayVN(n.ngay_duyet)}`} qr={qr} />
      {video.tep ? <video src={video.tep} controls autoPlay className="mh-video" /> : n.anh_bia && <Anh src={n.anh_bia} alt="" className="mh-anh-bai" />}
      <div className="mh-hang-nut"><NutDoc vanBan={[n.tieu_de, n.tom_tat, n.than_bai].filter(Boolean).join('. ')} vh={vh} id={n.id} /></div>
      <div className="mh-van-ban">
        {n.tom_tat && <p className="mh-tom-tat">{n.tom_tat}</p>}
        {doanVan(n.than_bai).map((p, k) => <p key={k}>{p}</p>)}
      </div>
    </main>
  );
}

function ApMh({ du }: { du: DuLieuMay }) {
  const ap = du.ap.find((a) => a.id === du.man_hinh.ap_id);
  const ls = du.noi_dung.filter((n) => n.loai === 'lich_su' && dangHien(n) && (n.ap_id == null || n.ap_id === ap?.id));
  const [chon, setChon] = useState<NoiDung | null>(null);
  if (chon) {
    return (
      <main className="mh-trang mh-bai">
        <TieuDeMh tieuDe={chon.tieu_de} phu="Lịch sử, truyền thống" qr={{ url: qrUrl(`n${chon.id}`), moTa: 'Mã QR mở bài này trên điện thoại' }} />
        {chon.anh_bia && <Anh src={chon.anh_bia} alt="" className="mh-anh-bai" />}
        <div className="mh-van-ban">{doanVan(chon.than_bai).map((p, k) => <p key={k}>{p}</p>)}</div>
        <button type="button" className="mh-nut mh-nut-phu" onClick={() => setChon(null)}>Về giới thiệu {ap?.ten}</button>
      </main>
    );
  }
  return (
    <main className="mh-trang mh-bai">
      <TieuDeMh tieuDe={ap ? ap.ten : du.don_vi.ten} phu="Giới thiệu, lịch sử" qr={ap ? { url: qrUrl(`a${ap.ma}`), moTa: 'Mã QR mở trang ấp trên điện thoại' } : undefined} />
      {ap?.anh_bia && <Anh src={ap.anh_bia} alt="" className="mh-anh-bai" />}
      {ap && (ap.so_ho || ap.so_dan) ? <p className="mh-hang-so">{ap.so_ho ? <span><strong>{ap.so_ho.toLocaleString('vi-VN')}</strong> hộ</span> : null}{ap.so_dan ? <span><strong>{ap.so_dan.toLocaleString('vi-VN')}</strong> nhân khẩu</span> : null}</p> : null}
      <div className="mh-van-ban">{doanVan(ap?.gioi_thieu ?? '').map((p, k) => <p key={k}>{p}</p>)}</div>
      {ls.length > 0 && <>
        <h2 className="mh-h2">Bài viết lịch sử, truyền thống</h2>
        <ul className="mh-ds">{ls.map((n) => <li key={n.id}><button type="button" className="mh-dong" onClick={() => setChon(n)}><Anh src={n.anh_bia} alt="" className="mh-dong-anh" thay={BT_LOAI[n.loai]} /><span className="mh-dong-chu"><strong>{n.tieu_de}</strong></span></button></li>)}</ul>
      </>}
    </main>
  );
}

function SanPhamMh({ du, den }: { du: DuLieuMay; den: (m: Man) => void }) {
  const [loc, setLoc] = useState<'tat' | 'ap'>('tat');
  const ds = [...du.san_pham].filter((s) => loc === 'tat' || s.ap_id === du.man_hinh.ap_id)
    .sort((a, b) => (b.hang_sao ?? 0) - (a.hang_sao ?? 0) || a.ten.localeCompare(b.ten, 'vi'));
  return (
    <main className="mh-trang">
      <TieuDeMh tieuDe="Sản phẩm OCOP, đặc sản" phu={du.don_vi.ten} />
      <div className="mh-chip-hang" role="group" aria-label="Lọc sản phẩm">
        <button type="button" className={`mh-chip${loc === 'tat' ? ' chon' : ''}`} aria-pressed={loc === 'tat'} onClick={() => setLoc('tat')}>Cả {du.don_vi.loai === 'phuong' ? 'phường' : 'xã'}</button>
        <button type="button" className={`mh-chip${loc === 'ap' ? ' chon' : ''}`} aria-pressed={loc === 'ap'} onClick={() => setLoc('ap')}>Của ấp mình</button>
      </div>
      <ul className="mh-luoi-sp">
        {ds.map((s) => (
          <li key={s.id}><button type="button" className="mh-the-sp" onClick={() => den({ kieu: 'sp_ct', id: s.id })}>
            <Anh src={s.anh_bia} alt="" className="mh-anh-sp" />
            <span className="mh-the-sp-chu"><strong>{s.ten}</strong><NhanSao n={s.hang_sao} /><span>{du.ap.find((a) => a.id === s.ap_id)?.ten ?? ''}</span></span>
          </button></li>
        ))}
      </ul>
    </main>
  );
}

function ThongTinO({ nhan, giaTri }: { nhan: string; giaTri: ReactNode }) {
  return giaTri ? <div className="mh-o-tt"><span>{nhan}</span><strong>{giaTri}</strong></div> : null;
}

function SanPhamCtMh({ du, id, vh, den }: { du: DuLieuMay; id: number; vh: TrangThaiVanHanh; den: (m: Man) => void }) {
  const s: SanPham | undefined = du.san_pham.find((x) => x.id === id);
  useEffect(() => { if (s) vh.dem('xem_san_pham', id); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return <main className="mh-trang"><p className="mh-chu-vua">Sản phẩm đã được gỡ.</p></main>;
  const noi = s.diem_id ? du.diem.find((d) => d.id === s.diem_id) : undefined;
  return (
    <main className="mh-trang mh-bai">
      <TieuDeMh tieuDe={s.ten} phu={s.chu_the} qr={{ url: qrUrl(`s${s.id}`), moTa: 'Mã QR mở sản phẩm trên điện thoại' }} />
      <Anh src={s.anh_bia} alt={s.ten} className="mh-anh-bai" />
      <div className="mh-hang-nut"><NhanSao n={s.hang_sao} /><NutDoc vanBan={`${s.ten}. ${s.mo_ta}`} vh={vh} id={s.id} /></div>
      <div className="mh-luoi-tt">
        <ThongTinO nhan="Mùa vụ" giaTri={s.mua_vu} />
        <ThongTinO nhan="Giá tham khảo" giaTri={s.gia_tham_khao} />
        <ThongTinO nhan="Năm công nhận" giaTri={s.nam_cong_nhan} />
        <ThongTinO nhan="Liên hệ" giaTri={s.lien_he} />
      </div>
      <div className="mh-van-ban">{doanVan(s.mo_ta).map((p, k) => <p key={k}>{p}</p>)}</div>
      {noi && <button type="button" className="mh-nut mh-nut-chinh" onClick={() => den({ kieu: 'ban_do', diem: noi.id })}><BieuTuong ten="dinhVi" co={40} /> Nơi sản xuất: {noi.ten}</button>}
    </main>
  );
}

/** Vị trí nhà văn hóa của ấp đặt màn hình (tọa độ trong hồ sơ ấp): "Bạn đang ở đây" và điểm xuất phát chỉ đường. */
function nhaVanHoa(du: DuLieuMay): { ma: string; ten: string; toa: [number, number] } | null {
  const ap = du.ap.find((a) => a.id === du.man_hinh.ap_id);
  return ap && ap.vi_do != null && ap.kinh_do != null ? { ma: ap.ma, ten: ap.ten, toa: [ap.kinh_do, ap.vi_do] } : null;
}
const TEN_XE_LAN_MH = { co: 'Có lối đi cho xe lăn', mot_phan: 'Một phần, cần người hỗ trợ', khong: 'Chưa có lối xe lăn' } as const;

function DiemMh({ du, id, vh, den }: { du: DuLieuMay; id: number; vh: TrangThaiVanHanh; den: (m: Man) => void }) {
  const d: Diem | undefined = du.diem.find((x) => x.id === id);
  useEffect(() => { if (d) vh.dem('xem_diem', id); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <main className="mh-trang"><p className="mh-chu-vua">Điểm đã được gỡ.</p></main>;
  const sp = du.san_pham.filter((s) => s.diem_id === d.id);
  const anh = dsAnhDiem(d);
  const nvh = nhaVanHoa(du);
  const cach = nvh ? khoangCachM(nvh.toa, [d.kinh_do, d.vi_do]) : null;
  const tt = trangThaiMoCua(d.gio_theo_ngay);
  const gioHomNay = bangGio(d.gio_theo_ngay).find((g) => g.thu === thuVN(new Date()))?.gio;
  const noiBat = dongNoiBat(d.noi_bat);
  return (
    <main className="mh-trang mh-bai">
      <TieuDeMh tieuDe={d.ten} phu={TEN_LOAI_DIEM[d.loai].vi} qr={{ url: qrUrl(`d${d.id}`), moTa: 'Mã QR mở điểm này và chỉ đường trên điện thoại' }} />
      {anh.length > 1 ? (
        <ul className="mh-bo-anh" aria-label={`Ảnh của ${d.ten}`}>
          {anh.map((a, k) => (
            <li key={a.anh}><figure>
              <Anh src={a.anh} alt={a.chu_thich || `${d.ten} – ảnh ${k + 1}`} className="mh-anh-bai" />
              <figcaption><b>{k + 1}/{anh.length}</b>{a.chu_thich ? ` ${a.chu_thich}` : ''}{a.tac_gia ? ` · ${a.tac_gia}` : ''}</figcaption>
            </figure></li>
          ))}
        </ul>
      ) : <Anh src={anh[0]?.anh ?? null} alt={d.ten} className="mh-anh-bai" />}
      <div className="mh-hang-nut">
        {tt && <span className={`mo-cua mo-cua-${chuMoCua(tt).mau} mh-mo-cua`}>{chuMoCua(tt).chu}</span>}
        <NutDoc vanBan={[d.ten, noiBat.join('. '), d.mo_ta].filter(Boolean).join('. ')} vh={vh} id={d.id} />
        <button type="button" className="mh-nut mh-nut-chinh" onClick={() => den({ kieu: 'ban_do', diem: d.id })}><BieuTuong ten="dieuHuong" co={36} /> Chỉ đường từ đây</button>
      </div>
      <div className="mh-luoi-tt">
        <ThongTinO nhan="Cách nhà văn hóa" giaTri={cach != null ? chuChimBay(cach) : ''} />
        <ThongTinO nhan="Mở cửa hôm nay" giaTri={gioHomNay ?? d.gio_mo_cua} />
        <ThongTinO nhan="Phí tham quan" giaTri={d.phi_tham_quan} />
        <ThongTinO nhan="Gửi xe" giaTri={d.gui_xe} />
        <ThongTinO nhan="Lối xe lăn" giaTri={d.loi_xe_lan && d.loi_xe_lan !== 'chua_ro' ? TEN_XE_LAN_MH[d.loi_xe_lan] : ''} />
        <ThongTinO nhan="Địa chỉ" giaTri={d.dia_chi} />
        <ThongTinO nhan="Liên hệ" giaTri={d.lien_he} />
      </div>
      {noiBat.length > 0 && <>
        <h2 className="mh-h2">Điểm nổi bật</h2>
        <ul className="ds-noi-bat mh-ds-noi-bat">{noiBat.map((x, k) => <li key={k}>{x}</li>)}</ul>
      </>}
      <div className="mh-van-ban">{doanVan(d.mo_ta).map((p, k) => <p key={k}>{p}</p>)}</div>
      {d.duong_vao && <div className="the-duong-vao mh-duong-vao"><h2><BieuTuong ten="co" co={36} /> Đường vào</h2>{doanVan(d.duong_vao).map((p, k) => <p key={k}>{p}</p>)}</div>}
      {sp.length > 0 && <>
        <h2 className="mh-h2">Sản phẩm tại đây</h2>
        <ul className="mh-ds">{sp.map((s) => <li key={s.id}><button type="button" className="mh-dong" onClick={() => den({ kieu: 'sp_ct', id: s.id })}><Anh src={s.anh_bia} alt="" className="mh-dong-anh" thay="la" /><span className="mh-dong-chu"><strong>{s.ten}</strong><NhanSao n={s.hang_sao} /></span></button></li>)}</ul>
      </>}
      {(d.nguon || d.ngay_cap_nhat) && <p className="mh-nguon">{d.nguon ? `Nguồn: ${d.nguon}` : ''}{d.nguon && d.ngay_cap_nhat ? ' · ' : ''}{d.ngay_cap_nhat ? `Cập nhật ${ngayVN(d.ngay_cap_nhat)}` : ''}</p>}
    </main>
  );
}

function BanDoMh({ du, diemChon, den }: { du: DuLieuMay; diemChon?: number; den: (m: Man) => void }) {
  const [chon, setChon] = useState<number | null>(diemChon ?? null);
  const [chiAp, setChiAp] = useState(true);
  const nvh = useMemo(() => nhaVanHoa(du), [du]);
  const cach = useMemo(() => new Map(nvh ? du.diem.map((d) => [d.id, khoangCachM(nvh.toa, [d.kinh_do, d.vi_do])] as const) : []), [du.diem, nvh]);
  const ds = useMemo(() => {
    const loc = du.diem.filter((d) => !chiAp || d.ap_id === du.man_hinh.ap_id || d.ap_id == null);
    return cach.size ? [...loc].sort((a, b) => cach.get(a.id)! - cach.get(b.id)!) : loc;
  }, [du.diem, du.man_hinh.ap_id, chiAp, cach]);
  const dang = ds.find((d) => d.id === chon) ?? du.diem.find((d) => d.id === chon);
  const [kieu, setKieu] = useState<KieuDi>('xe_may');
  const [duong, setDuong] = useState<{ id: number; kieu: KieuDi; kq: KetQuaChiDuong } | null>(null);
  useEffect(() => {
    if (!dang || !nvh) { setDuong(null); return; }
    let huy = false;
    void duongTuNhaVanHoa(nvh.ma, nvh.toa, dang, kieu).then((kq) => { if (!huy) setDuong({ id: dang.id, kieu, kq }); });
    return () => { huy = true; };
  }, [dang, nvh, kieu]);
  const kq = duong && dang && duong.id === dang.id && duong.kieu === kieu ? duong.kq : null;
  return (
    <main className="mh-trang mh-trang-ban-do">
      <TieuDeMh tieuDe="Bản đồ số" phu={du.don_vi.ten} />
      <div className="mh-chip-hang" role="group" aria-label="Phạm vi bản đồ">
        <button type="button" className={`mh-chip${chiAp ? ' chon' : ''}`} aria-pressed={chiAp} onClick={() => setChiAp(true)}>Ấp mình</button>
        <button type="button" className={`mh-chip${!chiAp ? ' chon' : ''}`} aria-pressed={!chiAp} onClick={() => setChiAp(false)}>Cả {du.don_vi.loai === 'phuong' ? 'phường' : 'xã'}</button>
      </div>
      <Suspense fallback={<div className="ban-do-khung mh-ban-do"><p className="mh-chu-vua">Đang tải bản đồ…</p></div>}>
        <div className="mh-ban-do"><BanDo diem={ds} chon={chon} onChon={setChon} coLon nhan="Bản đồ số"
          viTri={nvh?.toa ?? null} nhanViTri="Bạn đang ở đây" duongDi={kq?.toa_do ?? null} duongThang={kq?.nguon === 'duong_thang'} /></div>
      </Suspense>
      {dang && (
        <section className="mh-the-duong" aria-label={`Đường đến ${dang.ten}`}>
          <div className="mh-the-diem">
            <Anh src={dang.anh_bia} alt="" className="mh-dong-anh" />
            <div className="mh-dong-chu">
              <strong>{dang.ten}</strong>
              <span>{TEN_LOAI_DIEM[dang.loai].vi}{dang.dia_chi ? ` · ${dang.dia_chi}` : ''}</span>
              {kq && <span className="mh-tom-tat-duong"><b>≈ {chuThoiGian(kq.thoi_gian_giay)}</b> {kieu === 'di_bo' ? 'đi bộ' : 'xe máy'} · {chuKhoangCach(kq.quang_duong_m)} {kq.nguon === 'duong_thang' ? 'chim bay' : 'đường đi'}</span>}
              <span className="mh-chip-hang mh-kieu-di" role="group" aria-label="Cách đi">
                {(['xe_may', 'di_bo'] as const).map((k) => (
                  <button key={k} type="button" className={`mh-chip${kieu === k ? ' chon' : ''}`} aria-pressed={kieu === k} onClick={() => setKieu(k)}>
                    <BieuTuong ten={k === 'di_bo' ? 'diBo' : 'xeMay'} co={28} /> {k === 'di_bo' ? 'Đi bộ' : 'Xe máy'}
                  </button>
                ))}
              </span>
            </div>
            <button type="button" className="mh-nut mh-nut-chinh" onClick={() => den({ kieu: 'diem', id: dang.id })}>Xem chi tiết</button>
          </div>
          <div className="mh-duong-than">
            <div className="mh-duong-chu">
              {kq?.nguon === 'duong_thang' && <p className="bao bao-vang mh-bao">Hướng đi theo đường chim bay. Quét mã để xem đường chi tiết trên điện thoại.</p>}
              {kq && kq.buoc.length > 0 && (
                <ol className="ds-buoc mh-ds-buoc">
                  {kq.buoc.slice(0, 6).map((b, k) => (
                    <li key={k}><span className="buoc-bt" aria-hidden="true"><BieuTuong ten={BT_BUOC[b.loai] ?? 'diThang'} co={32} /></span>
                      <span className="buoc-chu">{b.chi_dan}</span>{b.quang_duong_m > 0 && b.loai !== 'den_noi' && <span className="buoc-m">{chuKhoangCach(b.quang_duong_m)}</span>}</li>
                  ))}
                  {kq.buoc.length > 6 && <li className="mh-buoc-them">Còn {kq.buoc.length - 6} bước, quét mã để xem tiếp trên điện thoại</li>}
                </ol>
              )}
              {dang.duong_vao && <div className="the-duong-vao mh-duong-vao"><h2><BieuTuong ten="co" co={32} /> Đường vào</h2>{doanVan(dang.duong_vao).map((p, k) => <p key={k}>{p}</p>)}</div>}
            </div>
            <div className="mh-qr-duong">
              <MaQr url={qrUrl(nvh ? `c${dang.id}-${nvh.ma}` : `c${dang.id}`)} co={220} moTa="Mã QR mang đường đi theo trên điện thoại" />
              <span>Quét để mang<br />đường đi theo</span>
            </div>
          </div>
        </section>
      )}
      <ul className="mh-ds mh-ds-diem">
        {ds.map((d) => (
          <li key={d.id}><button type="button" className={`mh-dong${chon === d.id ? ' chon' : ''}`} aria-pressed={chon === d.id} onClick={() => setChon(d.id)}>
            <span className="mh-cham-mau" style={{ background: TEN_LOAI_DIEM[d.loai].mau }} aria-hidden="true" />
            <span className="mh-dong-chu"><strong>{d.ten}</strong><span>{TEN_LOAI_DIEM[d.loai].vi}{cach.has(d.id) ? ` · ${chuChimBay(cach.get(d.id)!)}` : ''}</span></span>
          </button></li>
        ))}
      </ul>
    </main>
  );
}
