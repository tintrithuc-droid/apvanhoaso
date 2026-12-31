import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { TEN_LOAI_DIEM, type Diem, type KetQuaChiDuong, type KieuDi, type LoaiNoiDung, type NoiDung, type SanPham } from '../kieu';
import { DocSach, KeSach } from '@apvhs/sach';
import { MaQr } from '../MaQr';
import { ghiBiaVuaChon, giongSach, layBiaVuaChon } from '../sach';
import { Anh, BieuTuong, BT_BUOC, NhanSao, useDangDoc, type TenBieuTuong } from '../thanh-phan';
import {
  bangGio, chuChimBay, chuGioSuKien, chuKhoangCach, chuMoCua, chuNgaySuKien, chuThoiGian, coTheDoc, docTo, doanVan, dongNoiBat, dsAnhDiem, dsSuKienSapToi, dungDoc, giuKhoaDoc, khoaDangDoc, trangThaiGiongDoc,
  gioVN, khoangCachM, ngayGioVN, ngayVN, suKienCon, suKienDangDien, thuVN, timVideo, trangThaiMoCua,
} from '../tien-ich';
import { duongTuNhaVanHoa } from './duong-di';
import { cauNoi, ngheCamBien } from './cau-noi';
import { kho } from './kho';
import { dangHien, dangKhungHop, dsPhatCho, kichHoat, lichDangPhat, trongGioBat, tuongTacCua, type DuLieuMay } from './may-tram';
import { BoTuongTac, kieuChoTheoNgay, SO_TANG, type KieuCho, type SuKienNhatKy, type Tang, type ViecTuongTac } from './tuong-tac';
import { datTenGoi, TG } from '../ten-goi';
import { baoGiaLap, useVanHanh, useVanHanhGiaLap, type TrangThaiVanHanh } from './van-hanh';

const BanDo = lazy(() => import('../BanDo').then((m) => ({ default: m.BanDo })));

const goc = () => window.location.origin;
/** Đường dẫn mã QR: /d/<mã> (đếm lượt quét). Màn hình giả lập (trang thử radar) dẫn thẳng tới trang, không tính lượt quét thật. */
const TRANG_QR: Record<string, string> = { a: '/ap/', n: '/noi-dung/', s: '/san-pham/', d: '/diem/', c: '/chi-duong/', t: '/mang-ve?ds=' };
function qrUrl(ma: string) {
  if (new URLSearchParams(window.location.search).has('gia-lap')) {
    // c<id>-<mã ấp>: đường đi từ nhà văn hóa ấp đến điểm.
    const [id, ap] = ma.slice(1).split(/-(.+)/);
    if (ma[0] === 'c') return `${goc()}/chi-duong/${id}${ap ? `?tu=${ap}` : ''}`;
    if (ma[0] === 't') return `${goc()}/mang-ve?ds=${ma.slice(1).split('_')[0]}`;
    // n<id>p<trang>: đọc tiếp sách đúng trang.
    const sp = /^n(\d+)p(\d+)$/.exec(ma);
    if (sp) return `${goc()}/noi-dung/${sp[1]}?trang=${sp[2]}`;
    return `${goc()}${TRANG_QR[ma[0]!] ?? '/'}${ma.slice(1)}`;
  }
  return `${goc()}/d/${ma}`;
}
const TEN_LOAI: Record<LoaiNoiDung, string> = { tin: 'Tin tức', lich_su: 'Lịch sử, truyền thống', sach: 'Sách điện tử', anh: 'Ảnh và video', video: 'Ảnh và video', su_kien: 'Lịch sắp tới' };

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
  | { kieu: 'ban_do'; diem?: number } | { kieu: 'sp' } | { kieu: 'sp_ct'; id: number } | { kieu: 'diem'; id: number } | { kieu: 'ap' }
  | { kieu: 'su_kien' } | { kieu: 'tui' };

/** Mục bà con lưu để mang về điện thoại: n<id> bài viết, sự kiện; s<id> sản phẩm; d<id> điểm. */
type MaMuc = `${'n' | 's' | 'd'}${number}`;
const TOI_DA_TUI = 12;
interface TuongTacMh {
  tui: MaMuc[]; luu: (m: MaMuc) => void; bo: (m: MaMuc) => void; xem: (m: MaMuc) => void;
  chuTo: boolean; doiChuTo: () => void; apMa: string | undefined;
}
const TtCtx = createContext<TuongTacMh>({ tui: [], luu: () => undefined, bo: () => undefined, xem: () => undefined, chuTo: false, doiChuTo: () => undefined, apMa: undefined });
const useTt = () => useContext(TtCtx);
/** Mã QR "Mang về điện thoại": một mã cho mọi mục đã lưu, kèm mã ấp để tính lượt quét cho ấp đặt màn hình. */
const maTui = (tui: MaMuc[], apMa?: string) => `t${tui.join('.')}${apMa ? `_${apMa}` : ''}`;

/** Đọc to lời chào chỉ trong giờ hành chính (thứ Hai – thứ Sáu, 7:00 – 17:00). */
function gioHanhChinh(bay = new Date()) {
  const { gio } = ngayGioVN(bay);
  return thuVN(bay) <= 5 && gio >= '07:00' && gio < '17:00';
}

function ManVanHanh({ vh, giaLap = false }: { vh: TrangThaiVanHanh; giaLap?: boolean }) {
  const { du, cauHinh } = vh;
  const tt = useMemo(() => tuongTacCua(cauHinh), [cauHinh]);
  const bo = useRef<BoTuongTac | null>(null);
  bo.current ??= new BoTuongTac(tt);
  bo.current.ch = tt;
  const [tang, setTang] = useState<Tang>(bo.current.tang);
  const [dongNguoi, setDongNguoi] = useState(false);
  const [chao, setChao] = useState(false);
  const [tat, setTat] = useState(() => vh.buocTat || !trongGioBat(cauHinh));
  const [ngan, setNgan] = useState<Man[]>([{ kieu: 'chu' }]);
  const [chuTo, setChuTo] = useState(false);
  const [tui, setTui] = useState<MaMuc[]>([]);
  const [thongBao, setThongBao] = useState<string | null>(null);
  const xemCuoi = useRef<MaMuc | null>(null);
  const vhRef = useRef(vh); vhRef.current = vh;
  const chRef = useRef(cauHinh); chRef.current = cauHinh;
  const duRef = useRef(du); duRef.current = du;
  const tatRef = useRef(tat); tatRef.current = tat;
  const henChao = useRef<number | undefined>(undefined);
  const henBao = useRef<number | undefined>(undefined);
  const nhatKy = useRef<SuKienNhatKy[]>([]);
  const lanGhiDoc = useRef(0);
  const coTruoc = useRef(false);
  const ap = du?.ap.find((a) => a.id === du.man_hinh.ap_id);
  if (du) datTenGoi(du.don_vi);

  // Giao diện: cấu hình màn hình → ấp → xã (máy chủ đã tính sẵn).
  useEffect(() => { document.documentElement.dataset.giaoDien = cauHinh.giao_dien ?? du?.giao_dien ?? 'A'; }, [cauHinh.giao_dien, du?.giao_dien]);

  const hienThongBao = useCallback((s: string) => {
    setThongBao(s); clearTimeout(henBao.current);
    henBao.current = window.setTimeout(() => setThongBao(null), 4000);
  }, []);

  /** Nhật ký chế độ thử nghiệm: thời điểm, sự kiện, tầng, khoảng cách; giả lập luôn báo ra trang thử. */
  const ghiNk = useCallback((suKien: string, kc: number | null = bo.current!.khoangCach) => {
    if (!giaLap && !tt.nhat_ky_thu) return;
    nhatKy.current.push({ luc: new Date().toISOString(), su_kien: suKien, tang: SO_TANG[bo.current!.tang], khoang_cach_m: kc == null ? null : Math.round(kc * 100) / 100 });
    if (nhatKy.current.length > 900) nhatKy.current.splice(0, nhatKy.current.length - 900);
  }, [giaLap, tt.nhat_ky_thu]);
  useEffect(() => {
    const t = setInterval(() => {
      if (!nhatKy.current.length) return;
      const ds = nhatKy.current; nhatKy.current = [];
      vhRef.current.guiNhatKy(ds);
    }, giaLap ? 500 : 2000);
    return () => clearInterval(t);
  }, [giaLap]);

  const xuLy = useCallback((viec: ViecTuongTac[]) => {
    for (const v of viec) {
      if (v.loai === 'dem') vhRef.current.dem(v.dem);
      else if (v.loai === 'doi_tang') {
        setTang(v.tang);
        ghiNk('doi_tang');
        if (v.tang === 'tam_biet') dungDoc();
        // Hết lượt (không phải người đó chạm lại lúc đang cảm ơn): xóa lịch sử xem, danh sách mang về, chữ to.
        if (v.truoc === 'tam_biet' && v.tang !== 'dung') {
          setNgan([{ kieu: 'chu' }]); setChuTo(false); setTui([]); xemCuoi.current = null;
        }
      } else if (v.loai === 'chao') {
        if (tatRef.current) continue;   // ngoài giờ, bị tắt từ xa: chỉ đếm, không chào, không đọc to lúc đêm khuya
        ghiNk('chao');
        setChao(true); clearTimeout(henChao.current);
        henChao.current = window.setTimeout(() => setChao(false), 8000);
        if (chRef.current.doc_tu_dong && gioHanhChinh()) docTo('Xin chào bà con. Mời bà con chạm vào màn hình để xem thông tin.', Math.min(40, chRef.current.am_luong) / 100);
      } else if (v.loai === 'dong_nguoi') {
        setDongNguoi(v.bat);
        ghiNk(v.bat ? 'dong_nguoi_bat' : 'dong_nguoi_tat');
        if (v.bat) { dungDoc(); setChao(false); }
        if (v.ly_do === 'tay') hienThongBao(v.bat ? 'Đã bật chế độ họp: không chào, không phát âm thanh' : 'Đã tắt chế độ họp');
      }
    }
  }, [ghiNk, hienThongBao]);

  // Có thao tác chạm: vào tầng Đang dùng (bật màn hình nếu đang tắt).
  const thucDay = useCallback(() => {
    const truoc = bo.current!.tang;
    const viec = bo.current!.cham(Date.now());
    if (truoc !== 'dung' && truoc !== 'tam_biet') { vhRef.current.dem('luot_cham'); ghiNk('cham'); }
    xuLy(viec);
  }, [xuLy, ghiNk]);

  // Cảm biến: mỗi lần radar báo (ứng dụng 1.3.0 báo khoảng cách liên tục khi có người).
  useEffect(() => ngheCamBien((b) => {
    const bay = Date.now();
    const doiCo = b.coNguoi !== coTruoc.current;
    coTruoc.current = b.coNguoi;
    if (bay - lanGhiDoc.current >= 1000 || doiCo) { lanGhiDoc.current = bay; ghiNk(b.coNguoi ? 'doc' : 'vang', b.khoangCachM); }
    xuLy(bo.current!.nhan({ coNguoi: b.coNguoi, khoangCachM: b.khoangCachM }, bay, b.luong));
  }), [xuLy, ghiNk]);

  // Nhịp mỗi giây: giờ bật tắt, khung giờ họp, chuyển tầng theo thời gian.
  useEffect(() => {
    const t = setInterval(() => {
      const bay = new Date();
      setTat(vhRef.current.buocTat || !trongGioBat(chRef.current, bay));
      if (duRef.current) bo.current!.datLichHop(dangKhungHop(duRef.current.lich_phat, bay));
      // Đang đọc thành tiếng: bà con đang nghe nên chưa tính là bỏ đi (radar thấy người rời đi thì vẫn kết thúc lượt).
      if (khoaDangDoc() != null) bo.current!.giuKhiDoc(bay.getTime());
      xuLy(bo.current!.nhip(bay.getTime()));
    }, 1000);
    return () => clearInterval(t);
  }, [xuLy]);
  useEffect(() => { setTat(vh.buocTat || !trongGioBat(cauHinh)); }, [vh.buocTat, cauHinh]);

  // Đèn nền: ngoài giờ (hoặc tắt từ xa) chỉ sáng khi có người chạm; tầng Nghỉ trong giờ thì giảm sáng.
  const dangDung = tang === 'dung' || tang === 'tam_biet';
  const sang = !tat || dangDung;
  const diu = sang && !dangDung && tang === 'nghi' && tt.giam_sang;
  useEffect(() => { cauNoi.datManHinh(sang); }, [sang]);
  useEffect(() => { cauNoi.datDoSang(diu ? 20 : -1); }, [diu]);

  const ctx = useMemo<TuongTacMh>(() => ({
    tui, apMa: ap?.ma, chuTo,
    luu: (m) => setTui((t) => {
      if (t.includes(m) || t.length >= TOI_DA_TUI) return t;
      vhRef.current.dem('luu_mang_ve', Number(m.slice(1)));
      return [...t, m];
    }),
    bo: (m) => setTui((t) => t.filter((x) => x !== m)),
    xem: (m) => { xemCuoi.current = m; },
    doiChuTo: () => setChuTo((c) => !c),
  }), [tui, ap?.ma, chuTo]);

  const den = (m: Man) => { dungDoc(); setNgan((n) => [...n, m]); };
  const lui = () => { dungDoc(); setNgan((n) => (n.length > 1 ? n.slice(0, -1) : n)); };
  const veChu = () => { dungDoc(); setNgan([{ kieu: 'chu' }]); };
  // Giữ góc dưới 5 giây: cán bộ bật hoặc tắt chế độ họp (đông người), màn hình về chờ.
  const giuGoc = () => {
    dungDoc(); setNgan([{ kieu: 'chu' }]); setTui([]); setChuTo(false);
    xuLy([...bo.current!.datDongNguoiTay(!bo.current!.dongNguoi, Date.now()), ...bo.current!.veCho(Date.now())]);
  };

  if (!du) {
    return (
      <div className="mh-goc mh-giua">
        <p className="mh-chu-lon">{vh.loiKetNoi ? 'Chưa tải được nội dung lần đầu' : 'Đang tải nội dung…'}</p>
        {vh.loiKetNoi && <p className="mh-chu-vua">{vh.loiKetNoi}. Màn hình sẽ tự thử lại.</p>}
      </div>
    );
  }
  const man = ngan[ngan.length - 1]!;
  const che: 'cho' | 'dung' | 'tat' = !sang ? 'tat' : dangDung ? 'dung' : 'cho';
  const kieuCho = tt.luan_phien_cho ? kieuChoTheoNgay(ngayGioVN(new Date()).ngay) : null;
  return (
    <TtCtx.Provider value={ctx}>
    {giaLap && <BaoTrangThai che={che} chao={chao} man={man.kieu} tang={tang} dongNguoi={dongNguoi} />}
    <div className={`mh-goc${chuTo ? ' mh-chu-to' : ''}`} onPointerDownCapture={thucDay} onKeyDownCapture={thucDay}>
      {che === 'tat' && <div className="mh-tat" aria-hidden="true" />}
      {che === 'cho' && <ManCho du={du} tang={tang} chao={chao} dongNguoi={dongNguoi} tenAp={ap?.ten} kieu={kieuCho} onCham={thucDay} />}
      {che === 'dung' && (
        <div className="mh-khung">
          {man.kieu === 'chu' && <TrangChuMh du={du} den={den} />}
          {man.kieu === 'ds' && <DanhSachMh du={du} loai={man.loai} tieuDe={man.tieuDe} den={den} vh={vh} />}
          {man.kieu === 'nd' && <NoiDungMh du={du} id={man.id} vh={vh} lui={lui} dongNguoi={dongNguoi} tenAp={ap?.ten} />}
          {man.kieu === 'sp' && <SanPhamMh du={du} den={den} />}
          {man.kieu === 'sp_ct' && <SanPhamCtMh du={du} id={man.id} vh={vh} den={den} />}
          {man.kieu === 'diem' && <DiemMh du={du} id={man.id} vh={vh} den={den} />}
          {man.kieu === 'ban_do' && <BanDoMh du={du} diemChon={man.diem} den={den} />}
          {man.kieu === 'ap' && <ApMh du={du} />}
          {man.kieu === 'su_kien' && <SuKienMh du={du} den={den} vh={vh} />}
          {man.kieu === 'tui' && <TuiMh du={du} den={den} />}
          {man.kieu !== 'chu' && (
            <nav className="mh-thanh-duoi" aria-label="Điều hướng">
              <button type="button" className="mh-nut mh-nut-phu" onClick={lui}><BieuTuong ten="trai" co={40} /> Quay lại</button>
              <button type="button" className="mh-nut mh-nut-chinh" onClick={veChu}><BieuTuong ten="nha" co={40} /> Trang chính</button>
              <NutChuTo />
              {tui.length > 0 && man.kieu !== 'tui' && <NutTui onMo={() => den({ kieu: 'tui' })} />}
            </nav>
          )}
          {tang === 'tam_biet' && <ManTamBiet du={du} tui={tui} xemCuoi={xemCuoi.current} />}
        </div>
      )}
      {thongBao && <div className="mh-thong-bao" role="status">{thongBao}</div>}
      {dongNguoi && che !== 'tat' && <div className="mh-dang-hop" aria-hidden="true"><BieuTuong ten="nguoi" co={28} /> Đang họp – màn hình không phát âm thanh</div>}
      <ChanTrangThai vh={vh} onAnChuoi={giuGoc} />
    </div>
    </TtCtx.Provider>
  );
}

/** Màn hình giả lập báo trạng thái hiển thị cho trang thử radar mỗi khi đổi. */
function BaoTrangThai({ che, chao, man, tang, dongNguoi }: { che: 'cho' | 'dung' | 'tat'; chao: boolean; man: string; tang: Tang; dongNguoi: boolean }) {
  useEffect(() => { baoGiaLap({ loai: 'trang_thai', che, chao, man, tang, dong_nguoi: dongNguoi }); }, [che, chao, man, tang, dongNguoi]);
  return null;
}

/** Góc dưới: dấu hiệu mất mạng (để cán bộ biết); nhấn giữ 5 giây để bật/tắt chế độ họp và về màn hình chờ. */
function ChanTrangThai({ vh, onAnChuoi }: { vh: TrangThaiVanHanh; onAnChuoi: () => void }) {
  const giu = useRef<number | undefined>(undefined);
  return (
    <div className="mh-trang-thai" onPointerDown={() => { giu.current = window.setTimeout(onAnChuoi, 5000); }} onPointerUp={() => clearTimeout(giu.current)} onPointerLeave={() => clearTimeout(giu.current)}>
      {vh.loiKetNoi && <span title={vh.loiKetNoi}>● Ngoại tuyến – đang dùng dữ liệu đã lưu</span>}
    </div>
  );
}

function NutChuTo() {
  const { chuTo, doiChuTo } = useTt();
  return (
    <button type="button" className={`mh-nut ${chuTo ? 'mh-nut-chinh' : 'mh-nut-phu'} mh-nut-chu-to`} aria-pressed={chuTo} onClick={doiChuTo}
      aria-label={chuTo ? 'Chữ cỡ thường' : 'Phóng to chữ'}><BieuTuong ten="chuTo" co={44} /><span>{chuTo ? 'Chữ thường' : 'Chữ to'}</span></button>
  );
}

function NutTui({ onMo }: { onMo: () => void }) {
  const { tui } = useTt();
  return <button type="button" className="mh-nut mh-nut-tui" onClick={onMo}><BieuTuong ten="dienThoai" co={40} /> Mang về <b>{tui.length}</b></button>;
}

/** Nút "Lưu mang về": gom nhiều mục, cuối lượt quét một mã là mang hết về điện thoại. */
function NutLuu({ ma }: { ma: MaMuc }) {
  const { tui, luu, bo, xem } = useTt();
  useEffect(() => { xem(ma); }, [ma]); // eslint-disable-line react-hooks/exhaustive-deps
  const da = tui.includes(ma);
  const day = !da && tui.length >= TOI_DA_TUI;
  return (
    <button type="button" className={`mh-nut ${da ? 'mh-nut-da-luu' : 'mh-nut-phu'}`} aria-pressed={da} disabled={day} onClick={() => (da ? bo(ma) : luu(ma))}>
      <BieuTuong ten={da ? 'daLuu' : 'luu'} co={40} /> {da ? 'Đã lưu mang về' : day ? `Đã đủ ${TOI_DA_TUI} mục` : 'Lưu mang về'}
    </button>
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

// ======================= Màn hình chờ (tầng Nghỉ, Thu hút, Mời) =======================
interface TrinhChieu {
  k: string; nhan: string; mauNhan: 'cam' | 'vang' | 'ngoc'; tieuDe: string; phu?: string; anh: string | null; bt: TenBieuTuong;
  qr?: { ma: string; moTa: string; chu: string }; lich?: { ngay: string; gio: string; noi?: string; dang: boolean };
}
const tuNoiDung = (n: NoiDung, bay: Date): TrinhChieu => (n.loai === 'su_kien' && n.bat_dau
  ? { k: `n${n.id}`, nhan: suKienDangDien(n, bay) ? 'Đang diễn ra' : `Tuần này ở ${TG.coSo}`, mauNhan: 'vang', tieuDe: n.tieu_de, phu: n.tom_tat, anh: n.anh_bia, bt: 'lich',
    qr: { ma: `n${n.id}`, moTa: 'Mã QR mở lịch này trên điện thoại', chu: 'Quét để lưu lịch' },
    lich: { ngay: chuNgaySuKien(n.bat_dau, bay), gio: chuGioSuKien(n), noi: n.dia_diem, dang: suKienDangDien(n, bay) } }
  : { k: `n${n.id}`, nhan: TEN_LOAI[n.loai], mauNhan: 'cam', tieuDe: n.tieu_de, phu: n.tom_tat, anh: n.anh_bia, bt: BT_LOAI[n.loai] });

/**
 * Nội dung trình chiếu. Có lịch phát thì theo lịch; luân phiên theo ngày thì theo kiểu A/B/C (mục V.2 kịch bản thử nghiệm);
 * còn lại: sự kiện tuần này trước, rồi tin mới.
 */
function dsTrinhChieu(du: DuLieuMay, kieu: KieuCho | null, bay = new Date()): TrinhChieu[] {
  const macDinh = dsPhatCho(du, bay).map((n) => tuNoiDung(n, bay));
  if (!kieu || lichDangPhat(du.lich_phat, bay)) return macDinh;
  const hien = du.noi_dung.filter((n) => dangHien(n, bay));
  const tinMoi = hien.filter((n) => n.loai === 'tin').sort((a, b) => (b.ngay_duyet ?? '').localeCompare(a.ngay_duyet ?? ''));
  let ds: TrinhChieu[] = [];
  if (kieu === 'A') ds = [...dsSuKienSapToi(hien, bay), ...tinMoi.slice(0, 5)].map((n) => tuNoiDung(n, bay));
  if (kieu === 'B') {
    const sp = [...du.san_pham].sort((a, b) => (b.hang_sao ?? 0) - (a.hang_sao ?? 0)).slice(0, 6).map<TrinhChieu>((s) => ({
      k: `s${s.id}`, nhan: s.hang_sao ? `Sản phẩm OCOP ${s.hang_sao} sao` : `Đặc sản của ${TG.coSo}`, mauNhan: 'cam', tieuDe: s.ten, phu: s.chu_the, anh: s.anh_bia, bt: 'sao',
      qr: { ma: `s${s.id}`, moTa: 'Mã QR mở sản phẩm trên điện thoại', chu: 'Quét để xem, liên hệ' } }));
    const diem = du.diem.filter((d) => ['di_tich', 'du_lich', 'diem_van_hoa'].includes(d.loai) && d.anh_bia).slice(0, 4).map<TrinhChieu>((d) => ({
      k: `d${d.id}`, nhan: TEN_LOAI_DIEM[d.loai].vi, mauNhan: 'ngoc', tieuDe: d.ten, phu: d.dia_chi, anh: d.anh_bia, bt: 'dinhVi',
      qr: { ma: `d${d.id}`, moTa: 'Mã QR mở điểm và chỉ đường trên điện thoại', chu: 'Quét để chỉ đường' } }));
    ds = sp.flatMap((x, i) => (diem[i] ? [x, diem[i]!] : [x]));
    if (diem.length > sp.length) ds.push(...diem.slice(sp.length));
  }
  if (kieu === 'C') {
    const nvh = nhaVanHoa(du);
    const coQuan = du.diem.filter((d) => d.loai === 'co_quan' || d.loai === 'cho_dich_vu').slice(0, 4).map<TrinhChieu>((d) => {
      const gio = bangGio(d.gio_theo_ngay).find((g) => g.thu === thuVN(bay))?.gio ?? d.gio_mo_cua;
      return {
        k: `d${d.id}`, nhan: 'Làm thủ tục, việc cần làm', mauNhan: 'ngoc', tieuDe: d.ten, anh: d.anh_bia, bt: 'co',
        phu: [gio ? `Hôm nay: ${gio}` : '', d.dia_chi].filter(Boolean).join(' · '),
        qr: { ma: nvh ? `c${d.id}-${nvh.ma}` : `d${d.id}`, moTa: 'Mã QR mang đường đi theo trên điện thoại', chu: 'Quét để chỉ đường' },
      };
    });
    ds = [...coQuan, ...tinMoi.slice(0, 3).map((n) => tuNoiDung(n, bay))];
  }
  return ds.length ? ds : macDinh;
}

function ManCho({ du, tang, chao, dongNguoi, tenAp, kieu, onCham }: {
  du: DuLieuMay; tang: Tang; chao: boolean; dongNguoi: boolean; tenAp?: string; kieu: KieuCho | null; onCham: () => void;
}) {
  const ds = useMemo(() => dsTrinhChieu(du, kieu), [du, kieu]);
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => x + 1), 10_000); return () => clearInterval(t); }, []);
  const tc = ds.length ? ds[i % ds.length] : undefined;
  const apMa = du.ap.find((a) => a.id === du.man_hinh.ap_id)?.ma;
  const moi = tang === 'moi';
  const qr = tc?.qr ?? (apMa ? { ma: `a${apMa}`, moTa: 'Mã QR mở trang của ấp trên điện thoại', chu: 'Quét để xem trên điện thoại' } : undefined);
  return (
    <button type="button" className={`mh-cho mh-tang-${tang}`} onClick={onCham} aria-label="Chạm để bắt đầu">
      <DauMh du={du} />
      {tc ? (
        <div className="mh-cho-trinh-chieu" key={tc.k}>
          {tc.anh ? <Anh src={tc.anh} alt="" className="mh-cho-anh" /> : (
            // Không có ảnh: nền họa tiết theo giao diện, không để khung xám trống.
            <div className="mh-cho-anh mh-cho-anh-thay" aria-hidden="true"><BieuTuong ten={tc.bt} co={280} /><span>{tenAp ?? du.don_vi.ten}</span></div>
          )}
          <div className="mh-cho-chu">
            <span className={`mh-nhan mh-nhan-${tc.mauNhan}`}>{tc.nhan}</span>
            {tc.lich && <span className={`mh-lich-lon${tc.lich.dang ? ' dang' : ''}`}><b>{tc.lich.ngay}</b> {tc.lich.gio}{tc.lich.noi ? <em> · {tc.lich.noi}</em> : null}</span>}
            <strong>{tc.tieuDe}</strong>
            {tc.phu && <span>{tc.phu}</span>}
          </div>
        </div>
      ) : <div className="mh-cho-trinh-chieu mh-giua"><p className="mh-chu-lon">{tenAp ?? du.don_vi.ten}</p></div>}
      <div className={`mh-chao${chao ? ' hien' : ''}`} aria-live="polite">{chao ? 'Xin chào bà con! Mời chạm vào màn hình để xem thông tin.' : ''}</div>
      <div className="mh-cho-chan">
        <span className={`mh-cham${moi ? ' mh-cham-moi' : ''}`}><span className="mh-gon" aria-hidden="true" />{moi ? 'Chạm để xem' : 'Chạm vào màn hình để bắt đầu'}</span>
        {qr && !dongNguoi && <span className="mh-qr-nho"><MaQr url={qrUrl(qr.ma)} co={150} moTa={qr.moTa} /><span>{qr.chu.split(' ').slice(0, 2).join(' ')}<br />{qr.chu.split(' ').slice(2).join(' ')}</span></span>}
      </div>
      {tang === 'nghi' && <div className="mh-diu" aria-hidden="true" />}
    </button>
  );
}

/** Tầng Tạm biệt: lời cảm ơn kèm mã QR của các mục đã lưu (hoặc mục vừa xem) trong vài giây, rồi xóa lịch sử xem. */
function ManTamBiet({ du, tui, xemCuoi }: { du: DuLieuMay; tui: MaMuc[]; xemCuoi: MaMuc | null }) {
  const apMa = du.ap.find((a) => a.id === du.man_hinh.ap_id)?.ma;
  const ma = tui.length ? maTui(tui, apMa) : xemCuoi ?? (apMa ? `a${apMa}` : null);
  return (
    <div className="mh-tam-biet" role="status">
      <strong>Cảm ơn bà con đã xem!</strong>
      {ma && <>
        <MaQr url={qrUrl(ma)} co={360} moTa="Mã QR mang thông tin vừa xem về điện thoại" />
        <span>{tui.length ? `Quét để mang ${tui.length} mục đã lưu về điện thoại` : 'Quét để xem lại trên điện thoại'}</span>
      </>}
      <em>Chạm vào màn hình nếu bà con muốn xem tiếp</em>
    </div>
  );
}

// ======================= Trang chính =======================
/** Biểu tượng thay ảnh khi nội dung không có ảnh đại diện (không để khung trống). */
const BT_LOAI: Record<LoaiNoiDung, TenBieuTuong> = { tin: 'tin', lich_su: 'lichSu', sach: 'sach', anh: 'anh', video: 'video', su_kien: 'lich' };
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
  const suKien = useMemo(() => dsSuKienSapToi(du.noi_dung.filter((n) => dangHien(n))), [du]);
  const { tui } = useTt();
  return (
    <main className={`mh-trang mh-chu${suKien.length ? ' mh-chu-co-lich' : ''}`}>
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
      <div className="mh-hang-hoi">
        <h1 className="mh-hoi">Bà con muốn xem gì hôm nay?</h1>
        <NutChuTo />
        {tui.length > 0 && <NutTui onMo={() => den({ kieu: 'tui' })} />}
      </div>
      <div className="mh-luoi-o">
        {O_CHU.map((o) => (
          <button key={o.tieuDe} type="button" className="mh-o" style={{ background: `var(--o${o.o}-nen)`, color: `var(--o${o.o}-chu)` }} onClick={() => den(o.man)}>
            <span className="mh-o-bt"><BieuTuong ten={o.bt} co={46} /></span>
            <span><span className="mh-o-ten">{o.tieuDe}</span><span className="mh-o-phu">{o.phu}</span></span>
          </button>
        ))}
      </div>
      {suKien.length > 0 ? (
        <section className="mh-tuan-nay" aria-label={`Tuần này ở ${TG.coSo}`}>
          <header><h2><BieuTuong ten="lich" co={40} /> Tuần này ở {TG.coSo}</h2>
            <button type="button" className="mh-nut mh-nut-phu" onClick={() => den({ kieu: 'su_kien' })}>Xem cả lịch <BieuTuong ten="phai" co={32} /></button></header>
          <ul>{suKien.slice(0, 2).map((n) => <li key={n.id}><DongSuKien n={n} onChon={() => den({ kieu: 'nd', id: n.id })} /></li>)}</ul>
        </section>
      ) : sap && (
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

/** Danh sách có nút đọc lần lượt: tin, thông báo, sự kiện (không áp dụng cho sách, ảnh, video). */
const DOC_LAN_LUOT: LoaiNoiDung[] = ['tin', 'su_kien'];

/** Tủ sách tại ấp: kệ gỗ, chip chọn kệ, ô tìm có bàn phím ngay trên màn hình; chạm sách thì bìa bay ra và tự lật. */
function TuSachMh({ du, tieuDe, den }: { du: DuLieuMay; tieuDe: string; den: (m: Man) => void }) {
  const sach = useMemo(() => {
    const soTrang = new Map<number, number>();
    for (const t of du.trang_sach) soTrang.set(t.noi_dung_id, (soTrang.get(t.noi_dung_id) ?? 0) + 1);
    return du.noi_dung.filter((n) => n.loai === 'sach' && dangHien(n)).map((n) => ({ ...n, so_trang: soTrang.get(n.id) ?? 0 }));
  }, [du]);
  return (
    <main className="mh-trang mh-tu-sach">
      <TieuDeMh tieuDe={tieuDe} phu={`${du.don_vi.ten} · ${sach.length} cuốn`} />
      <KeSach manHinh ke={du.ke_sach ?? []} sach={sach} onMo={(s, r) => { ghiBiaVuaChon(s.id, r); den({ kieu: 'nd', id: s.id }); }} />
    </main>
  );
}

function DanhSachMh({ du, loai, tieuDe, den, vh }: { du: DuLieuMay; loai: LoaiNoiDung[]; tieuDe: string; den: (m: Man) => void; vh: TrangThaiVanHanh }) {
  if (loai.length === 1 && loai[0] === 'sach') return <TuSachMh du={du} tieuDe={tieuDe} den={den} />;
  return <DanhSachThuong du={du} loai={loai} tieuDe={tieuDe} den={den} vh={vh} />;
}

function DanhSachThuong({ du, loai, tieuDe, den, vh }: { du: DuLieuMay; loai: LoaiNoiDung[]; tieuDe: string; den: (m: Man) => void; vh: TrangThaiVanHanh }) {
  const ds = du.noi_dung.filter((n) => loai.includes(n.loai) && dangHien(n)).sort((a, b) => (b.ngay_duyet ?? '').localeCompare(a.ngay_duyet ?? ''));
  const [dangDocId, setDangDocId] = useDocTheoDong();
  return (
    <main className="mh-trang">
      <TieuDeMh tieuDe={tieuDe} phu={du.don_vi.ten} />
      {loai.some((l) => DOC_LAN_LUOT.includes(l)) && <DocLanLuot ds={ds} vh={vh} onDangDoc={setDangDocId} />}
      {ds.length === 0 ? <p className="mh-chu-vua">Chưa có nội dung.</p> : (
        <ul className={loai.includes('sach') ? 'mh-luoi-sach' : 'mh-ds'}>
          {ds.map((n) => (
            <li key={n.id} data-doc={n.id}>
              <button type="button" className={`${loai.includes('sach') ? 'mh-sach' : 'mh-dong'}${dangDocId === n.id ? ' mh-dang-doc' : ''}`} aria-current={dangDocId === n.id || undefined} onClick={() => den({ kieu: 'nd', id: n.id })}>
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

/** Lời báo khi máy không đọc được (ứng dụng Android chưa có giọng tiếng Việt hoặc bản cũ). */
function loiGiongDoc() {
  const tt = trangThaiGiongDoc();
  if (tt === 'dang_khoi_dong') return 'Giọng đọc đang khởi động, bà con chạm lại sau vài giây.';
  return 'Màn hình chưa có giọng đọc tiếng Việt. Bà con báo cán bộ phụ trách để cài thêm.';
}

function NutDoc({ vanBan, vh, id }: { vanBan: string; vh: TrangThaiVanHanh; id: number }) {
  const khoa = `doc-${id}`;
  const dang = useDangDoc() === khoa;
  const [loi, setLoi] = useState<string | null>(null);
  useEffect(() => () => { if (khoaDangDoc() === khoa) dungDoc(); }, [khoa]);
  if (!coTheDoc()) return null;
  return (
    <>
      <button type="button" className={`mh-nut ${dang ? 'mh-nut-phu' : 'mh-nut-chinh'}`} aria-pressed={dang} onClick={() => {
        if (dang) { dungDoc(); return; }
        if (docTo(vanBan, vh.cauHinh.am_luong / 100, undefined, khoa)) { setLoi(null); vh.dem('nghe_doc', id); } else setLoi(loiGiongDoc());
      }}><BieuTuong ten={dang ? 'dung' : 'loa'} co={40} /> {dang ? 'Dừng đọc' : 'Nghe đọc'}</button>
      {loi && <span className="mh-loi-doc" role="status">{loi}</span>}
    </>
  );
}

/** Tin đang được đọc (để tô sáng) và cuộn tới tin đó cho bà con dõi theo. */
function useDocTheoDong(): [number | null, (id: number | null) => void] {
  const [id, setId] = useState<number | null>(null);
  useEffect(() => {
    if (id == null) return;
    document.querySelector(`[data-doc="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [id]);
  return [id, setId];
}

const SO_THU = ['nhất', 'hai', 'ba', 'tư', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười'];
/** Câu đọc cho một tin trong lượt đọc lần lượt: tiêu đề, giờ và nơi (sự kiện), rồi tóm tắt hoặc đoạn đầu. */
export function cauDocTin(n: NoiDung, i: number, tong: number) {
  const thu = i < SO_THU.length ? `Tin thứ ${SO_THU[i]}` : `Tin thứ ${i + 1}`;
  const gio = n.loai === 'su_kien' && n.bat_dau ? `${chuNgaySuKien(n.bat_dau)}, ${chuGioSuKien(n)}${n.dia_diem ? `, tại ${n.dia_diem}` : ''}` : '';
  const than = n.tom_tat || doanVan(n.than_bai)[0] || '';
  return [i === 0 ? `Có ${tong} tin` : '', thu, n.tieu_de, gio, than].filter(Boolean).map((x) => x.trim().replace(/[.!?]+$/, '')).join('. ') + '.';
}

/**
 * Nút "Nghe đọc lần lượt": màn hình tự đọc từng tin trong danh sách (tiêu đề, tóm tắt), tô sáng tin đang đọc,
 * hết tin thì dừng. Bà con chạm "Dừng đọc" hoặc chạm vào một tin để mở xem đầy đủ.
 */
function DocLanLuot({ ds, vh, onDangDoc }: { ds: NoiDung[]; vh: TrangThaiVanHanh; onDangDoc: (id: number | null) => void }) {
  const khoa = 'lan-luot';
  const dang = useDangDoc() === khoa;
  const [loi, setLoi] = useState<string | null>(null);
  const hen = useRef<number | undefined>(undefined);
  const dsRef = useRef(ds); dsRef.current = ds;
  const vhRef = useRef(vh); vhRef.current = vh;
  useEffect(() => () => { clearTimeout(hen.current); if (khoaDangDoc() === khoa) dungDoc(); }, []);
  useEffect(() => { if (!dang) { clearTimeout(hen.current); onDangDoc(null); } }, [dang]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!coTheDoc() || ds.length === 0) return null;
  const am = () => vhRef.current.cauHinh.am_luong / 100;
  const docMuc = (i: number): boolean => {
    const d = dsRef.current;
    const n = d[i];
    if (!n) {
      onDangDoc(null);
      return docTo('Đã đọc hết tin. Bà con chạm vào tin để xem đầy đủ.', am(), undefined, khoa);
    }
    onDangDoc(n.id);
    vhRef.current.dem('nghe_doc', n.id);
    return docTo(cauDocTin(n, i, d.length), am(), () => {
      // Nghỉ một chút giữa hai tin; giữ khóa để nút vẫn hiện "Dừng đọc" trong lúc nghỉ.
      giuKhoaDoc(khoa);
      hen.current = window.setTimeout(() => { if (khoaDangDoc() === khoa) docMuc(i + 1); }, 700);
    }, khoa);
  };
  return (
    <div className="mh-hang-nut mh-doc-lan-luot">
      <button type="button" className={`mh-nut ${dang ? 'mh-nut-phu' : 'mh-nut-chinh'}`} aria-pressed={dang} onClick={() => {
        if (dang) { clearTimeout(hen.current); dungDoc(); return; }
        if (docMuc(0)) setLoi(null); else { onDangDoc(null); setLoi(loiGiongDoc()); }
      }}><BieuTuong ten={dang ? 'dung' : 'loa'} co={40} /> {dang ? 'Dừng đọc' : `Nghe đọc lần lượt ${ds.length} tin`}</button>
      {loi && <span className="mh-loi-doc" role="status">{loi}</span>}
    </div>
  );
}

/** Nút "Đọc tiếp trên điện thoại": mã QR mở đúng cuốn sách, đúng trang đang đọc. */
function NutDocTiep({ id, trang }: { id: number; trang: number }) {
  const [mo, setMo] = useState(false);
  return (
    <>
      <button type="button" className="mh-nut mh-nut-phu" onClick={() => setMo(true)}><BieuTuong ten="qr" co={40} /> Đọc tiếp trên điện thoại</button>
      {mo && (
        <div className="mh-lop-qr" role="dialog" aria-label="Mã QR đọc tiếp trên điện thoại" onClick={() => setMo(false)}>
          <div>
            <strong>Đọc tiếp trên điện thoại</strong>
            <MaQr url={qrUrl(`n${id}p${trang}`)} co={420} moTa={`Mã QR mở sách ở trang ${trang}`} />
            <span>Quét mã: điện thoại mở đúng cuốn này, ở trang {trang}.</span>
            <button type="button" className="mh-nut mh-nut-chinh">Đóng</button>
          </div>
        </div>
      )}
    </>
  );
}

function DocSachMh({ du, n, vh, lui, dongNguoi, tenAp }: { du: DuLieuMay; n: NoiDung; vh: TrangThaiVanHanh; lui: () => void; dongNguoi: boolean; tenAp?: string }) {
  const { chuTo, doiChuTo } = useTt();
  const trang = useMemo(() => du.trang_sach.filter((t) => t.noi_dung_id === n.id).sort((a, b) => a.so_trang - b.so_trang), [du.trang_sach, n.id]);
  const sach = useMemo(() => ({ ...n, trang }), [n, trang]);
  const [bia] = useState(() => layBiaVuaChon(n.id));
  const vhRef = useRef(vh); vhRef.current = vh;
  const giong = useMemo(() => giongSach(() => vhRef.current.cauHinh.am_luong / 100, `sach-${n.id}`), [n.id]);
  return (
    <main className="mh-trang mh-doc-sach">
      <DocSach sach={sach} manHinh haiTrang choDoiKieu chuTo={chuTo} onChuTo={doiChuTo} tatTieng={dongNguoi} amLuong={vh.cauHinh.am_luong / 100}
        giong={dongNguoi ? undefined : giong} tuBia={bia} tuDongDongGiay={90} onDong={lui}
        chanBiaSau={`Tủ sách số · ${tenAp ? `Nhà văn hóa ${TG.coSo} ${tenAp.replace(new RegExp(`^${TG.coSo}\\s+`, 'i'), '')}` : du.don_vi.ten}`}
        onLat={() => vhRef.current.dem('lat_trang', n.id)} onNghe={() => vhRef.current.dem('nghe_doc', n.id)} loiGiong={loiGiongDoc()}
        phuTro={(tr) => <><NutLuu ma={`n${n.id}` as MaMuc} /><NutDocTiep id={n.id} trang={tr} /></>} />
    </main>
  );
}

function NoiDungMh({ du, id, vh, lui, dongNguoi, tenAp }: { du: DuLieuMay; id: number; vh: TrangThaiVanHanh; lui: () => void; dongNguoi: boolean; tenAp?: string }) {
  const n = du.noi_dung.find((x) => x.id === id);
  useEffect(() => { if (n) vh.dem('xem_noi_dung', id); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!n) return <main className="mh-trang"><p className="mh-chu-vua">Nội dung đã được gỡ.</p></main>;
  const qr = { url: qrUrl(`n${n.id}`), moTa: 'Mã QR mở bài này trên điện thoại' };
  if (n.loai === 'sach') return <DocSachMh du={du} n={n} vh={vh} lui={lui} dongNguoi={dongNguoi} tenAp={tenAp} />;
  const video = n.loai === 'video' ? timVideo(n.than_bai) : {};
  return (
    <main className="mh-trang mh-bai">
      <TieuDeMh tieuDe={n.tieu_de} phu={`${TEN_LOAI[n.loai]} · ${ngayVN(n.ngay_duyet)}`} qr={qr} />
      {video.tep ? <video src={video.tep} controls autoPlay className="mh-video" /> : n.anh_bia && <Anh src={n.anh_bia} alt="" className="mh-anh-bai" />}
      {n.loai === 'su_kien' && n.bat_dau && (
        <div className={`mh-the-lich${suKienDangDien(n) ? ' dang' : ''}`}>
          <span><BieuTuong ten="lich" co={44} /><b>{chuNgaySuKien(n.bat_dau)}</b>{ngayVN(n.bat_dau)}</span>
          <span><BieuTuong ten="dongHo" co={44} /><b>{chuGioSuKien(n)}</b>{suKienDangDien(n) ? 'Đang diễn ra' : !suKienCon(n) ? 'Đã kết thúc' : 'Sắp diễn ra'}</span>
          {n.dia_diem && <span><BieuTuong ten="dinhVi" co={44} /><b>{n.dia_diem}</b>Địa điểm</span>}
        </div>
      )}
      <div className="mh-hang-nut"><NutDoc vanBan={[n.tieu_de, n.loai === 'su_kien' && n.bat_dau ? `${chuNgaySuKien(n.bat_dau)}, ${chuGioSuKien(n)}${n.dia_diem ? `, tại ${n.dia_diem}` : ''}` : '', n.tom_tat, n.than_bai].filter(Boolean).join('. ')} vh={vh} id={n.id} />
        <NutLuu ma={`n${n.id}` as MaMuc} /></div>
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
      <div className="mh-hang-nut"><NhanSao n={s.hang_sao} /><NutDoc vanBan={`${s.ten}. ${s.mo_ta}`} vh={vh} id={s.id} /><NutLuu ma={`s${s.id}` as MaMuc} /></div>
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
        <NutLuu ma={`d${d.id}` as MaMuc} />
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

// ======================= Tuần này ở ấp =======================
function DongSuKien({ n, onChon, dangDoc = false }: { n: NoiDung; onChon: () => void; dangDoc?: boolean }) {
  const dang = suKienDangDien(n);
  return (
    <button type="button" className={`mh-dong mh-dong-lich${dang ? ' dang' : ''}${dangDoc ? ' mh-dang-doc' : ''}`} aria-current={dangDoc || undefined} onClick={onChon}>
      <span className="mh-o-ngay" aria-hidden="true"><b>{n.bat_dau ? ngayVN(n.bat_dau).slice(0, 2) : ''}</b>{n.bat_dau ? `Th ${ngayVN(n.bat_dau).slice(3, 5)}` : ''}</span>
      <span className="mh-dong-chu"><strong>{n.tieu_de}</strong>
        <span>{n.bat_dau ? `${dang ? 'Đang diễn ra' : chuNgaySuKien(n.bat_dau)} · ${chuGioSuKien(n)}` : ''}{n.dia_diem ? ` · ${n.dia_diem}` : ''}</span></span>
    </button>
  );
}

function SuKienMh({ du, den, vh }: { du: DuLieuMay; den: (m: Man) => void; vh: TrangThaiVanHanh }) {
  const ds = dsSuKienSapToi(du.noi_dung.filter((n) => dangHien(n)), new Date(), 31);
  const apMa = du.ap.find((a) => a.id === du.man_hinh.ap_id)?.ma;
  // Nhóm theo ngày để bà con dò lịch dễ hơn.
  const nhom = new Map<string, NoiDung[]>();
  for (const n of ds) { const k = n.bat_dau ? chuNgaySuKien(n.bat_dau) : ''; nhom.set(k, [...(nhom.get(k) ?? []), n]); }
  const [dangDocId, setDangDocId] = useDocTheoDong();
  return (
    <main className="mh-trang">
      <TieuDeMh tieuDe={`Lịch của ${TG.coSo}`} phu="Họp, tiêm chủng, chi trả, sinh hoạt trong 30 ngày tới" qr={apMa ? { url: qrUrl(`a${apMa}`), moTa: 'Mã QR mở trang ấp trên điện thoại' } : undefined} />
      <DocLanLuot ds={[...nhom.values()].flat()} vh={vh} onDangDoc={setDangDocId} />
      {ds.length === 0 ? <p className="mh-chu-vua">Chưa có lịch nào sắp tới. Bà con theo dõi thông báo của {TG.coSo}.</p> : (
        [...nhom].map(([ngay, ns]) => (
          <section key={ngay} className="mh-nhom-lich"><h2 className="mh-h2">{ngay}</h2>
            <ul className="mh-ds">{ns.map((n) => <li key={n.id} data-doc={n.id}><DongSuKien n={n} dangDoc={dangDocId === n.id} onChon={() => den({ kieu: 'nd', id: n.id })} /></li>)}</ul>
          </section>
        ))
      )}
    </main>
  );
}

// ======================= Mang về điện thoại =======================
function TuiMh({ du, den }: { du: DuLieuMay; den: (m: Man) => void }) {
  const { tui, bo, apMa } = useTt();
  const muc = tui.map((m) => {
    const id = Number(m.slice(1));
    if (m[0] === 'n') { const n = du.noi_dung.find((x) => x.id === id); return n && { m, ten: n.tieu_de, phu: TEN_LOAI[n.loai], anh: n.anh_bia, bt: BT_LOAI[n.loai], man: { kieu: 'nd', id } as Man }; }
    if (m[0] === 's') { const s = du.san_pham.find((x) => x.id === id); return s && { m, ten: s.ten, phu: 'Sản phẩm', anh: s.anh_bia, bt: 'sao' as TenBieuTuong, man: { kieu: 'sp_ct', id } as Man }; }
    const d = du.diem.find((x) => x.id === id); return d && { m, ten: d.ten, phu: TEN_LOAI_DIEM[d.loai].vi, anh: d.anh_bia, bt: 'dinhVi' as TenBieuTuong, man: { kieu: 'diem', id } as Man };
  }).filter((x): x is NonNullable<typeof x> => !!x);
  return (
    <main className="mh-trang mh-tui">
      <TieuDeMh tieuDe="Mang về điện thoại" phu={`${muc.length} mục bà con đã lưu`} />
      {muc.length === 0 ? <p className="mh-chu-vua">Chưa lưu mục nào. Bấm “Lưu mang về” ở bài viết, sản phẩm hoặc điểm đến.</p> : <>
        <div className="mh-tui-qr">
          <MaQr url={qrUrl(maTui(muc.map((x) => x.m), apMa))} co={420} moTa={`Mã QR mang ${muc.length} mục về điện thoại`} />
          <div>
            <strong>Quét một lần, mang cả {muc.length} mục về</strong>
            <span>Mở máy ảnh trên điện thoại, đưa vào mã. Không cần cài ứng dụng, không cần đăng nhập, không lưu thông tin của bà con.</span>
          </div>
        </div>
        <ul className="mh-ds">
          {muc.map((x) => (
            <li key={x.m} className="mh-tui-dong">
              <button type="button" className="mh-dong" onClick={() => den(x.man)}><Anh src={x.anh} alt="" className="mh-dong-anh" thay={x.bt} /><span className="mh-dong-chu"><strong>{x.ten}</strong><span>{x.phu}</span></span></button>
              <button type="button" className="mh-nut mh-nut-phu mh-nut-bo" onClick={() => bo(x.m)} aria-label={`Bỏ ${x.ten} khỏi danh sách`}><BieuTuong ten="dong" co={36} /> Bỏ</button>
            </li>
          ))}
        </ul>
      </>}
    </main>
  );
}
