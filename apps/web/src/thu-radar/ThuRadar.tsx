import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as SuKienCham } from 'react';
import type { CauHinhMay, LoaiDem } from '../man-hinh/may-tram';
import { SU_KIEN_CAU_HINH_GIA_LAP, SU_KIEN_GIA_LAP, type BaoGiaLap } from '../man-hinh/van-hanh';
import { BoLocCoNguoi, KICH_BAN, viTriTheoKichBan, type KichBan } from './loc';

/**
 * Môi trường thử radar: giả lập người đến trước màn hình tại ấp để xem sản phẩm phản ứng thế nào, không cần radar thật.
 * Bên trái: sơ đồ nhìn từ trên xuống (đặt người bằng cách chạm), kịch bản mẫu, cấu hình, nhật ký.
 * Bên phải: màn hình 55 inch thật (trang /man-hinh) chạy ở chế độ giả lập, thu nhỏ; nhận tín hiệu như từ ứng dụng Android.
 */
const TAM_XA_M = 6;          // tầm đo của module radar
const CHU_KY_DOC_MS = 100;   // module LD2410 gửi khoảng 10 lần mỗi giây
const RONG = 360;            // kích thước sơ đồ (đơn vị SVG)
const CAO = 300;
const MAN_X = RONG / 2;
const MAN_Y = 36;
const TY_LE = (CAO - MAN_Y - 16) / TAM_XA_M; // điểm ảnh SVG mỗi mét

type Che = 'cho' | 'dung' | 'tat';
interface Dong { luc: string; nguon: 'radar' | 'loc' | 'man' | 'dem' | 'he'; chu: string }
interface CauHinhThu { khoang_cach_m: number; do_nhay: number; giu_giay: number; cho_sau_giay: number; doc_tu_dong: boolean; ngoai_gio: boolean }

const TEN_CHE: Record<Che, string> = { cho: 'Chờ – đang trình chiếu', dung: 'Đang có người dùng', tat: 'Tắt đèn nền (ngoài giờ)' };
const TEN_DEM: Record<LoaiDem, string> = {
  co_nguoi_den: 'lượt người đến', luot_cham: 'lượt chạm', xem_noi_dung: 'lượt xem tin, bài', xem_diem: 'lượt xem điểm', xem_san_pham: 'lượt xem sản phẩm', nghe_doc: 'lượt nghe đọc',
};
const gio = () => new Date().toLocaleTimeString('vi-VN', { hour12: false, timeZone: 'Asia/Ho_Chi_Minh' });
const so = (x: number, n = 1) => x.toLocaleString('vi-VN', { maximumFractionDigits: n, minimumFractionDigits: n });
const phutTruoc = (p: number) => {
  const d = new Date(Date.now() + p * 60_000);
  const t = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  return t;
};

export function TrangThuRadar() {
  const thamSo = useMemo(() => new URLSearchParams(window.location.search), []);
  const [dsAp, setDsAp] = useState<{ id: number; ten: string }[]>([]);
  const [tenXa, setTenXa] = useState('');
  const [apId, setApId] = useState<number | null>(Number(thamSo.get('ap_id')) || null);
  const [loiTai, setLoiTai] = useState('');
  const [ch, setCh] = useState<CauHinhThu>({ khoang_cach_m: 1.5, do_nhay: 5, giu_giay: 45, cho_sau_giay: 90, doc_tu_dong: false, ngoai_gio: false });
  const [nguoi, setNguoi] = useState<number | null>(null);       // khoảng cách người đứng trước màn hình (m)
  const [lech, setLech] = useState(0);                            // lệch trái phải (m), chỉ để vẽ
  const [kichBan, setKichBan] = useState<{ kb: KichBan; batDau: number } | null>(null);
  const [coNguoi, setCoNguoi] = useState(false);
  const [demLoc, setDemLoc] = useState({ dem: 0, can: 5, conLai: 0 });
  const [che, setChe] = useState<Che>('cho');
  const [chao, setChao] = useState(false);
  const [denBat, setDenBat] = useState(true);
  const [dem, setDem] = useState<Partial<Record<LoaiDem, number>>>({});
  const [nhatKy, setNhatKy] = useState<Dong[]>([]);
  const [sanSang, setSanSang] = useState(false);
  const [coPhanHe, setCoPhanHe] = useState(true);
  const khung = useRef<HTMLIFrameElement>(null);
  const nguoiRef = useRef<number | null>(null);
  nguoiRef.current = nguoi;
  const cheRef = useRef<Che>('cho');
  const chaoRef = useRef(false);

  const ghi = useCallback((nguon: Dong['nguon'], chu: string) => {
    setNhatKy((n) => [{ luc: gio(), nguon, chu }, ...n].slice(0, 200));
  }, []);

  // Danh sách ấp và tên xã (cùng dữ liệu màn hình giả lập dùng).
  useEffect(() => {
    fetch('/api/v1/may-tram/gia-lap', { cache: 'no-store' }).then(async (r) => {
      const j = await r.json();
      if (!r.ok) throw new Error(j.thong_bao ?? 'Không tải được dữ liệu');
      setDsAp(j.ap.map((a: { id: number; ten: string }) => ({ id: a.id, ten: a.ten })));
      setTenXa(j.don_vi.ten);
      setCoPhanHe(j.don_vi.phan_he?.nhan_biet_nguoi_den !== false);
      setApId((x) => x ?? j.man_hinh.ap_id);
      // Thông số mặc định của xã, trừ khi trang quản trị mở kèm thông số của màn hình đang sửa (?kc=&dn=&giu=&cho=).
      const nb = j.cau_hinh.nhan_biet;
      const lay = (k: string, md: number, a: number, b: number) => { const r = thamSo.get(k)?.trim(); const v = Number(r); return r && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : md; };
      setCh((c) => ({
        ...c, khoang_cach_m: lay('kc', nb.khoang_cach_m, 0.3, 6), do_nhay: Math.round(lay('dn', nb.do_nhay, 1, 9)), giu_giay: Math.round(lay('giu', nb.giu_giay, 5, 600)),
        cho_sau_giay: Math.round(lay('cho', j.cau_hinh.cho_sau_giay, 15, 1800)), doc_tu_dong: thamSo.has('doc') ? thamSo.get('doc') === '1' : j.cau_hinh.doc_tu_dong,
      }));
    }).catch((e: Error) => setLoiTai(e.message));
  }, [thamSo]);

  // Bộ lọc giống ứng dụng màn hình; khi đổi trạng thái thì báo vào màn hình giả lập như ứng dụng Android.
  const loc = useRef(new BoLocCoNguoi());
  const guiVaoManHinh = useCallback((co: boolean, kc: number | null) => {
    khung.current?.contentWindow?.dispatchEvent(new CustomEvent('apvhs:cam-bien', { detail: { co_nguoi: co, khoang_cach_m: kc } }));
  }, []);
  useEffect(() => {
    const l = loc.current;
    l.khoangCachM = ch.khoang_cach_m; l.doNhay = ch.do_nhay; l.giuGiay = ch.giu_giay;
  }, [ch.khoang_cach_m, ch.do_nhay, ch.giu_giay]);

  // Vòng đọc radar giả lập: 10 lần mỗi giây.
  const trongVungTruoc = useRef(false);
  useEffect(() => {
    const t = setInterval(() => {
      const l = loc.current; // đọc mỗi lần: "Làm lại từ đầu" thay bộ lọc mới
      const bay = Date.now();
      let kc = nguoiRef.current;
      if (kichBan) {
        const v = viTriTheoKichBan(kichBan.kb, (bay - kichBan.batDau) / 1000);
        if (v === undefined) { setKichBan(null); setNguoi(null); ghi('he', `Hết kịch bản “${kichBan.kb.ten}”.`); kc = null; }
        else { kc = v; if (v !== nguoiRef.current) setNguoi(v); }
      }
      const thay = kc !== null && kc <= TAM_XA_M;
      const truocCo = l.coNguoi;
      l.nhan({ coNguoi: thay, khoangCachM: thay ? kc : null }, bay);
      const trongVung = thay && kc! <= l.khoangCachM;
      if (trongVung !== trongVungTruoc.current) {
        trongVungTruoc.current = trongVung;
        ghi('radar', trongVung ? `Thấy người trong vùng kích hoạt (${so(kc!, 2)} m).` : 'Không còn ai trong vùng kích hoạt.');
      }
      if (l.coNguoi !== truocCo) {
        setCoNguoi(l.coNguoi);
        if (l.coNguoi) ghi('loc', `Báo CÓ NGƯỜI ĐẾN (đủ ${l.canDem} lần đọc liên tiếp).`);
        else ghi('loc', `Báo NGƯỜI ĐÃ ĐI (vắng liên tục ${l.giuGiay} giây).`);
        guiVaoManHinh(l.coNguoi, l.coNguoi ? kc : null);
      }
      setDemLoc({ dem: l.demCo, can: l.canDem, conLai: trongVung ? 0 : l.conLaiGiay(bay) });
    }, CHU_KY_DOC_MS);
    return () => clearInterval(t);
  }, [kichBan, ghi, guiVaoManHinh]);

  // Gửi cấu hình vào màn hình giả lập (ghi đè cấu hình của xã chỉ trong phiên thử).
  const guiCauHinh = useCallback(() => {
    const w = khung.current?.contentWindow;
    if (!w) return;
    const ghiDe: Partial<CauHinhMay> = {
      nhan_biet: { nguon: 'radar', khoang_cach_m: ch.khoang_cach_m, do_nhay: ch.do_nhay, giu_giay: ch.giu_giay },
      cho_sau_giay: ch.cho_sau_giay, doc_tu_dong: ch.doc_tu_dong,
      // Ngoài giờ: đặt khung giờ bật đã qua để màn hình hiểu là đang ngoài giờ.
      ...(ch.ngoai_gio ? { gio_bat: phutTruoc(-120), gio_tat: phutTruoc(-60) } : { gio_bat: '00:00', gio_tat: '00:00' }),
    };
    w.dispatchEvent(new CustomEvent(SU_KIEN_CAU_HINH_GIA_LAP, { detail: ghiDe }));
  }, [ch]);
  useEffect(() => { if (sanSang) guiCauHinh(); }, [sanSang, guiCauHinh]);

  // Nghe màn hình giả lập: trạng thái hiển thị, lượt đếm; và gắn "ứng dụng Android" giả để ghi lệnh bật tắt đèn nền.
  const gan = useCallback(() => {
    const w = khung.current?.contentWindow as (Window & { ApvhsAndroid?: Record<string, unknown> }) | null | undefined;
    if (!w) return;
    setSanSang(false);
    w.ApvhsAndroid = {
      thongTinMay: () => JSON.stringify({ model: 'Màn hình giả lập', phien_ban_ung_dung: 'gia-lap' }),
      datManHinh: (bat: boolean) => { setDenBat(bat); ghi('man', bat ? 'Bật đèn nền màn hình.' : 'Tắt đèn nền màn hình (tiết kiệm điện).'); },
      trangThaiCamBien: () => JSON.stringify({ nguon: 'radar', ket_noi: true, mo_ta: 'giả lập' }),
      datCamBien: () => undefined, datAmLuong: () => undefined, khoiDongLai: () => w.location.reload(),
      capNhatUngDung: () => 'khong_ho_tro', dungLuongTrongMb: () => 0, luuKhoa: () => undefined, docKhoa: () => '',
    };
    w.addEventListener(SU_KIEN_GIA_LAP, (e) => {
      const b = (e as CustomEvent<BaoGiaLap>).detail;
      if (b.loai === 'san_sang') { setSanSang(true); ghi('he', 'Màn hình giả lập đã tải nội dung của ấp.'); }
      if (b.loai === 'dem') {
        setDem((d) => ({ ...d, [b.dem]: (d[b.dem] ?? 0) + 1 }));
        ghi('dem', `Thống kê +1 ${TEN_DEM[b.dem]}.`);
      }
      if (b.loai === 'trang_thai') {
        if (cheRef.current !== b.che) ghi('man', `Màn hình: ${TEN_CHE[b.che]}.`);
        if (b.chao && !chaoRef.current) ghi('man', 'Hiện lời chào “Xin chào bà con!”.');
        cheRef.current = b.che; chaoRef.current = b.chao;
        setChe(b.che); setChao(b.chao);
      }
    });
  }, [ghi]);

  const datNguoiTuSoDo = (e: SuKienCham<SVGSVGElement>) => {
    if (kichBan) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * RONG;
    const y = ((e.clientY - r.top) / r.height) * CAO;
    const kc = Math.max(0.2, Math.min(TAM_XA_M + 0.5, (y - MAN_Y) / TY_LE));
    setNguoi(Math.round(kc * 10) / 10);
    setLech(Math.round(((x - MAN_X) / TY_LE) * 10) / 10);
  };
  const chayKichBan = (kb: KichBan) => {
    setLech(0);
    setKichBan({ kb, batDau: Date.now() });
    ghi('he', `Bắt đầu kịch bản “${kb.ten}”. Mong đợi: ${kb.mongDoi}`);
  };
  const lamMoi = () => {
    setKichBan(null); setNguoi(null); setDem({}); setNhatKy([]);
    loc.current = new BoLocCoNguoi(ch.khoang_cach_m, ch.giu_giay, ch.do_nhay); setCoNguoi(false);
    trongVungTruoc.current = false;
    setDenBat(true); setChe('cho'); setChao(false); cheRef.current = 'cho'; chaoRef.current = false;
    khung.current?.contentWindow?.location.reload();
  };
  const doi = <K extends keyof CauHinhThu>(k: K, v: CauHinhThu[K]) => setCh((c) => ({ ...c, [k]: v }));

  const banKinhVung = ch.khoang_cach_m * TY_LE;
  const nguoiX = MAN_X + lech * TY_LE;
  const nguoiY = nguoi !== null ? MAN_Y + nguoi * TY_LE : 0;
  const nguoiTrongVung = nguoi !== null && nguoi <= ch.khoang_cach_m;

  return (
    <main className="tr-goc">
      <header className="tr-dau">
        <div>
          <h1>Môi trường thử radar</h1>
          <p className="phu">{tenXa ? `${tenXa} · ` : ''}giả lập người đến trước màn hình tại ấp, không cần radar thật. Không ghi số liệu thống kê, không ảnh hưởng màn hình đang chạy.</p>
        </div>
        <label className="tr-chon-ap">Ấp
          <select value={apId ?? ''} onChange={(e) => { setApId(Number(e.target.value) || null); lamMoi(); }}>
            {dsAp.map((a) => <option key={a.id} value={a.id}>{a.ten}</option>)}
          </select>
        </label>
      </header>
      {loiTai && <p className="khung-loi" role="alert">{loiTai}</p>}
      {!coPhanHe && <p className="tr-the tr-luu-y" role="note">Đơn vị này chưa bật phân hệ Nhận biết người đến, nên màn hình thật chưa dùng radar. Môi trường thử vẫn chạy để xem trước.</p>}

      <details className="tr-the tr-muc-dich" open>
        <summary>Radar dùng để làm gì trong sản phẩm?</summary>
        <ol>
          <li><strong>Tự mời bà con:</strong> có người đứng trước màn hình (trong khoảng cách kích hoạt) thì màn hình hiện lời chào, có thể đọc to, mời chạm để xem thông tin.</li>
          <li><strong>Tự về trình chiếu khi vắng:</strong> không còn ai và không ai chạm thì sau thời gian chờ màn hình trở về trình chiếu tin, ảnh của ấp; ngoài giờ mở cửa thì tắt đèn nền để tiết kiệm điện, có người đi ngang ban đêm cũng không bật đèn, không chào (chỉ đếm lượt).</li>
          <li><strong>Đếm lượt người đến:</strong> mỗi lần có người dừng lại xem được tính 1 lượt, đưa vào thống kê của xã để biết điểm nào đông người quan tâm.</li>
          <li><strong>Không xâm phạm riêng tư:</strong> radar chỉ biết có hay không có người và cách bao xa, không ghi hình, không nhận dạng ai.</li>
        </ol>
        <p className="phu">Bộ lọc tránh báo nhầm: người đi ngang ở xa không tính; người lướt qua quá nhanh không tính (theo độ nhạy); người vừa rời đi một chút rồi quay lại vẫn là một lượt (theo thời gian giữ).</p>
      </details>

      <div className="tr-luoi">
        <section className="tr-cot" aria-label="Điều khiển giả lập">
          <div className="tr-the">
            <h2>1. Đặt người trước màn hình</h2>
            <p className="phu">Chạm vào sơ đồ để đặt người (nhìn từ trên xuống, màn hình ở cạnh trên).</p>
            <svg className="tr-so-do" viewBox={`0 0 ${RONG} ${CAO}`} onPointerDown={datNguoiTuSoDo} role="img"
              aria-label={nguoi === null ? 'Không có ai trước màn hình' : `Người cách màn hình ${so(nguoi)} mét`}>
              <path d={`M ${MAN_X - TAM_XA_M * TY_LE} ${MAN_Y} A ${TAM_XA_M * TY_LE} ${TAM_XA_M * TY_LE} 0 0 0 ${MAN_X + TAM_XA_M * TY_LE} ${MAN_Y}`} className="tr-tam-xa" />
              <path d={`M ${MAN_X - banKinhVung} ${MAN_Y} A ${banKinhVung} ${banKinhVung} 0 0 0 ${MAN_X + banKinhVung} ${MAN_Y} Z`} className={`tr-vung${coNguoi ? ' co' : ''}`} />
              {[1, 2, 3, 4, 5, 6].map((m) => <text key={m} x={10} y={MAN_Y + m * TY_LE + 4} className="tr-moc">{m} m</text>)}
              <rect x={MAN_X - 60} y={MAN_Y - 16} width={120} height={14} rx={3} className={`tr-man-hinh${denBat ? '' : ' tat'}`} />
              <text x={MAN_X} y={MAN_Y - 20} className="tr-nhan-man">Màn hình 55″ + radar</text>
              {nguoi !== null && nguoi <= TAM_XA_M + 0.5 && (
                <g transform={`translate(${nguoiX} ${nguoiY})`} className={nguoiTrongVung ? 'tr-nguoi trong' : 'tr-nguoi'}>
                  <circle r={11} /><text y={26}>{so(nguoi)} m</text>
                </g>
              )}
            </svg>
            <div className="tr-hang">
              <label className="tr-truot">Khoảng cách
                <input type="range" min={0.3} max={6.5} step={0.1} value={nguoi ?? 6.5} disabled={!!kichBan}
                  onChange={(e) => { const v = Number(e.target.value); setNguoi(v > 6 ? null : v); }} />
                <output>{nguoi === null ? 'không có ai' : `${so(nguoi)} m`}</output>
              </label>
              <button type="button" className="nut nho nut-phu" disabled={!!kichBan} onClick={() => setNguoi(null)}>Không có ai</button>
            </div>
          </div>

          <div className="tr-the">
            <h2>2. Kịch bản mẫu</h2>
            <div className="tr-kich-ban">
              {KICH_BAN.map((kb) => (
                <button key={kb.ma} type="button" className={`tr-kb${kichBan?.kb.ma === kb.ma ? ' dang' : ''}`} disabled={!!kichBan || !sanSang} onClick={() => chayKichBan(kb)}>
                  <strong>{kb.ten}</strong><span>{kb.moTa}</span><em>Mong đợi: {kb.mongDoi}</em>
                </button>
              ))}
            </div>
            {kichBan && <button type="button" className="nut nho nut-phu" onClick={() => { setKichBan(null); setNguoi(null); ghi('he', 'Dừng kịch bản.'); }}>Dừng kịch bản</button>}
          </div>

          <div className="tr-the">
            <h2>3. Cấu hình nhận biết</h2>
            <p className="phu">Giống mục Nhận biết người đến trong trang quản trị; ở đây chỉ áp dụng cho phiên thử.</p>
            <div className="tr-cau-hinh">
              <label>Khoảng cách kích hoạt (m)<input type="number" min={0.3} max={6} step={0.1} value={ch.khoang_cach_m} onChange={(e) => doi('khoang_cach_m', Math.min(6, Math.max(0.3, Number(e.target.value) || 1.5)))} /></label>
              <label>Độ nhạy (1–9)<input type="number" min={1} max={9} step={1} value={ch.do_nhay} onChange={(e) => doi('do_nhay', Math.min(9, Math.max(1, Number(e.target.value) || 5)))} /></label>
              <label>Giữ sau khi người đi (giây)<input type="number" min={5} max={600} value={ch.giu_giay} onChange={(e) => doi('giu_giay', Math.min(600, Math.max(5, Number(e.target.value) || 45)))} /></label>
              <label>Về trình chiếu sau (giây)<input type="number" min={15} max={1800} value={ch.cho_sau_giay} onChange={(e) => doi('cho_sau_giay', Math.min(1800, Math.max(15, Number(e.target.value) || 90)))} /></label>
              <label className="tr-hop"><input type="checkbox" checked={ch.doc_tu_dong} onChange={(e) => doi('doc_tu_dong', e.target.checked)} /> Đọc to lời chào</label>
              <label className="tr-hop"><input type="checkbox" checked={ch.ngoai_gio} onChange={(e) => doi('ngoai_gio', e.target.checked)} /> Giả lập ngoài giờ mở cửa</label>
            </div>
            <div className="tr-hang">
              <button type="button" className="nut nho nut-phu" onClick={() => setCh((c) => ({ ...c, giu_giay: 5, cho_sau_giay: 15 }))}>Rút ngắn thời gian để thử nhanh</button>
              <button type="button" className="nut nho nut-phu" onClick={lamMoi}>Làm lại từ đầu</button>
            </div>
          </div>
        </section>

        <section className="tr-cot" aria-label="Kết quả">
          <div className="tr-trang-thai">
            <div className={`tr-o${nguoiTrongVung ? ' bat' : ''}`}><span>Radar đọc</span><strong>{nguoi === null || nguoi > TAM_XA_M ? 'Không có ai' : `Có người · ${so(nguoi)} m`}</strong><em>{nguoi !== null && nguoi <= TAM_XA_M && !nguoiTrongVung ? 'ngoài vùng kích hoạt' : '10 lần đọc mỗi giây'}</em></div>
            <div className={`tr-o${coNguoi ? ' bat' : ''}`}><span>Bộ lọc</span><strong>{coNguoi ? 'Có người' : 'Không có người'}</strong><em>{coNguoi ? (demLoc.conLai > 0 ? `báo người đi sau ${Math.ceil(demLoc.conLai)} giây` : 'người đang ở trong vùng') : `đọc liên tiếp ${Math.min(demLoc.dem, demLoc.can)}/${demLoc.can}`}</em></div>
            <div className={`tr-o${che === 'dung' ? ' bat' : ''}`}><span>Màn hình</span><strong>{TEN_CHE[che]}</strong><em>{chao ? 'đang hiện lời chào' : denBat ? 'đèn nền bật' : 'đèn nền tắt'}</em></div>
            <div className="tr-o"><span>Thống kê phiên thử</span><strong>{dem.co_nguoi_den ?? 0} lượt người đến</strong><em>{dem.luot_cham ?? 0} lượt chạm</em></div>
          </div>
          <div className="tr-xem">
            <div>
            <div className="tr-khung-man">
              {apId !== null && (
                <iframe ref={khung} key={apId} title="Màn hình tại ấp (giả lập)" src={`/man-hinh?gia-lap=1&ap_id=${apId}`} onLoad={gan} />
              )}
            </div>
            <p className="phu tr-goi-y-man">Chạm vào màn hình giả lập để thử như bà con dùng; không chạm và không còn ai thì sau thời gian chờ màn hình tự về trình chiếu. Bật “Giả lập ngoài giờ”, chờ màn hình tắt đèn nền rồi đặt người: màn hình giữ tắt, không chào, chỉ đếm lượt.</p>
            </div>
            <div className="tr-the tr-nhat-ky">
              <h2>Nhật ký phản ứng</h2>
              <ol aria-live="polite">
                {nhatKy.length === 0 && <li className="phu">Đặt người hoặc chạy một kịch bản để xem màn hình phản ứng.</li>}
                {nhatKy.map((d, i) => <li key={nhatKy.length - i} className={`tr-${d.nguon}`}><time>{d.luc}</time> {d.chu}</li>)}
              </ol>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
