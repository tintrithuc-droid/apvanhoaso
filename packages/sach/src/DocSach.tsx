import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { danTrang, taoBia, type SachDoc } from './dan-trang';
import { matCuaTrang, nhanViTri, trangCuaMat, type MatGiay } from './logic';
import { PageFlip } from './page-flip/page-flip.js';
import { phatTiengLat } from './tieng-lat';

/** Bộ đọc to dùng chung với "Đọc tin thành tiếng" (giọng của máy hoặc của ứng dụng Android). */
export interface GiongDoc {
  coThe: () => boolean;
  /** Đọc văn bản; xong gọi xong(). Trả false nếu máy không đọc được. */
  doc: (vanBan: string, xong: () => void) => boolean;
  dung: () => void;
}

export interface DocSachProps {
  sach: SachDoc;
  /** Màn hình tại ấp: cỡ nút, chữ lớn. */
  manHinh?: boolean;
  /** Mở ở chế độ 2 trang (sách mở đôi); false là 1 trang. */
  haiTrang?: boolean;
  /** Cho phép đổi 1 trang / 2 trang. */
  choDoiKieu?: boolean;
  /** Chữ to: điều khiển từ ngoài (màn hình tại ấp dùng chung nút Chữ to). Không truyền thì sách tự giữ. */
  chuTo?: boolean;
  onChuTo?: (b: boolean) => void;
  /** Mở thẳng tới trang này (số trang người soạn), ví dụ từ mã QR "đọc tiếp". */
  trangDau?: number;
  /** Tiếng lật mặc định bật; tatTieng (chế độ họp) thì không phát và ẩn nút. */
  tatTieng?: boolean;
  amLuong?: number;
  giong?: GiongDoc;
  /** Vị trí bìa sách trên kệ vừa chạm: bìa bay ra giữa rồi tự lật. */
  tuBia?: DOMRect | null;
  /** Không ai chạm trong ngần ấy giây thì gấp sách (màn hình tại ấp). Đang nghe đọc thì không gấp. */
  tuDongDongGiay?: number;
  nhanDong?: string;
  chanBiaSau?: string;
  onDong: () => void;
  /** Mỗi lần lật xong (để đếm lượt lật trang); trang là số trang người soạn. */
  onLat?: (trang: number) => void;
  onNghe?: () => void;
  /** Nút thêm ở thanh công cụ (Lưu, Đọc tiếp trên điện thoại…), nhận trang đang mở. */
  phuTro?: (trang: number) => ReactNode;
  /** Báo lỗi ngắn (thiết bị chưa có giọng đọc…). */
  loiGiong?: string;
  /** Phím Esc gấp sách (mặc định có). Tắt khi sách nằm trong hộp thoại đã dùng Esc để đóng. */
  escDong?: boolean;
}

const giamChuyenDong = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Đo vùng đặt sách, chọn cỡ mặt giấy lớn nhất vừa vùng (giữ tỉ lệ). */
function coMat(r: { width: number; height: number }, soCot: number, tiLe: number) {
  const w = Math.max(120, Math.floor(Math.min((r.width - 16) / soCot, (r.height - 16) / tiLe)));
  return { w, h: Math.floor(w * tiLe) };
}

const Icon = ({ d, co }: { d: string; co?: number }) => (
  <svg viewBox="0 0 24 24" width={co} height={co} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const BT = {
  trai: 'M15 5l-7 7 7 7', phai: 'M9 5l7 7-7 7',
  loa: 'M4 9v6h4l5 4V5L8 9H4zM17 8a5 5 0 0 1 0 8', dung: 'M7 6h3v12H7zM14 6h3v12h-3z',
  haiTrang: 'M3 5h8v14H3zM13 5h8v14h-8z', motTrang: 'M7 4h10v16H7z',
  nhac: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
};

export function DocSach(p: DocSachProps) {
  const { sach, manHinh = false, choDoiKieu = false, tatTieng = false, giong } = p;
  const [haiTrang, setHaiTrang] = useState(!!p.haiTrang);
  const [chuToRieng, setChuToRieng] = useState(false);
  const chuTo = p.chuTo ?? chuToRieng;
  const [tieng, setTieng] = useState(true);
  const [kt, setKt] = useState<{ width: number; height: number } | null>(null);
  const [tiLeAnh, setTiLeAnh] = useState(1.414);
  const [mat, setMat] = useState<MatGiay[]>([]);
  const [i, setI] = useState(0);
  const [dangNghe, setDangNghe] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [goiY, setGoiY] = useState(true);
  const [phang, setPhang] = useState(giamChuyenDong);
  const san = useRef<HTMLDivElement>(null);
  const vung = useRef<HTMLDivElement>(null);
  const pf = useRef<PageFlip | null>(null);
  const phanTu = useRef<HTMLElement[]>([]);
  const matRef = useRef<MatGiay[]>([]);
  const iRef = useRef(0);
  const lanDau = useRef(true);
  const sachDang = useRef(sach.id);
  if (sachDang.current !== sach.id) { sachDang.current = sach.id; lanDau.current = true; }
  const cb = useRef(p); cb.current = p;
  const tiengRef = useRef(tieng); tiengRef.current = tieng && !tatTieng;
  const tongTrang = sach.trang.length;
  const tiLe = sach.kieu_sach === 'anh' ? tiLeAnh : 4 / 3;

  // Đo vùng đặt sách; dựng lại khi đổi cỡ (xoay máy, đổi cửa sổ).
  useLayoutEffect(() => {
    const el = san.current;
    if (!el) return;
    const doLai = () => { const r = el.getBoundingClientRect(); setKt((c) => (c && Math.abs(c.width - r.width) < 2 && Math.abs(c.height - r.height) < 2 ? c : { width: r.width, height: r.height })); };
    doLai();
    if (typeof ResizeObserver === 'undefined') return;
    let hen = 0;
    const ro = new ResizeObserver(() => { clearTimeout(hen); hen = window.setTimeout(doLai, 150); });
    ro.observe(el);
    return () => { ro.disconnect(); clearTimeout(hen); };
  }, []);

  // Sách ảnh trang (từ PDF): lấy tỉ lệ khổ giấy từ trang đầu.
  useEffect(() => {
    const a = sach.kieu_sach === 'anh' ? sach.trang.find((t) => t.anh)?.anh : null;
    if (!a) return;
    const im = new Image();
    im.onload = () => { if (im.naturalWidth > 0) setTiLeAnh(Math.min(1.8, Math.max(0.6, im.naturalHeight / im.naturalWidth))); };
    im.src = a;
  }, [sach]);

  const lat = useCallback((den: number, coTieng = true) => {
    const m = matRef.current;
    const k = Math.max(0, Math.min(m.length - 1, den));
    iRef.current = k; setI(k);
    if (coTieng && tiengRef.current) phatTiengLat(cb.current.amLuong ?? 1);
    cb.current.onLat?.(trangCuaMat(m, k));
    setGoiY(false);
  }, []);

  // Dựng sách: dàn trang, rồi giao cho StPageFlip (hoặc lật phẳng khi máy chọn giảm chuyển động).
  useEffect(() => {
    const v = vung.current;
    if (!v || !kt || kt.width < 50) return;
    const soCot = haiTrang ? 2 : 1;
    const { w, h } = coMat(kt, soCot, tiLe);
    const quyen = document.createElement('div');
    quyen.className = `ls-quyen${chuTo ? ' ls-chu-to' : ''}`;
    const co = (k: string, x: number) => quyen.style.setProperty(k, `${Math.round(w * x)}px`);
    co('--co-chu', chuTo ? 0.06 : 0.044); co('--co-td', chuTo ? 0.08 : 0.064); co('--co-bia', 0.075); co('--cao-anh', chuTo ? 0.3 * tiLe : 0.4 * tiLe);
    v.replaceChildren(quyen);
    v.style.width = `${w * soCot}px`; v.style.height = `${h}px`;
    const { phanTu: ds, mat: m } = danTrang(sach, quyen, { w, h }, cb.current.chanBiaSau ?? 'Tủ sách số · Ấp văn hóa số');
    phanTu.current = ds; matRef.current = m; setMat(m);
    // Giữ đúng trang đang đọc khi dựng lại (đổi chữ to, 1/2 trang); lần đầu mở theo trangDau.
    const trangDangDoc = lanDau.current ? cb.current.trangDau : (iRef.current > 0 ? trangCuaMat(matRef.current, iRef.current) : undefined);
    let batDau = lanDau.current ? (cb.current.trangDau ? matCuaTrang(m, cb.current.trangDau) : 0) : (trangDangDoc ? matCuaTrang(m, trangDangDoc) : 0);
    if (haiTrang && batDau > 0 && batDau % 2 === 0) batDau -= 1;
    iRef.current = batDau; setI(batDau);
    const tuDongLat = lanDau.current && !cb.current.trangDau;
    const xongLanDau = () => { if (tongTrang > 0) lanDau.current = false; };
    if (phang) {
      xongLanDau();
      quyen.classList.add('ls-phang');
      return () => { v.replaceChildren(); };
    }
    let p2: PageFlip;
    try {
      p2 = new PageFlip(quyen, {
        width: w, height: h, size: 'fixed', showCover: true, usePortrait: !haiTrang, startPage: batDau,
        maxShadowOpacity: 0.55, flippingTime: 750, drawShadow: true, mobileScrollSupport: false,
        swipeDistance: 20, showPageCorners: true, startZIndex: 0, autoSize: false, useMouseEvents: true,
      });
      p2.loadFromHTML(ds);
    } catch {
      // Thiết bị không chạy được hiệu ứng: lật phẳng, vẫn đọc được.
      setPhang(true);
      return;
    }
    xongLanDau();
    pf.current = p2;
    p2.on('flip', (e) => lat(e.data));
    p2.on('changeState', (e) => { if (e.data !== 'read') setGoiY(false); });
    let hen = 0;
    if (tuDongLat) hen = window.setTimeout(() => { if (pf.current === p2 && p2.getCurrentPageIndex() === 0) p2.flipNext('top'); }, 420);
    return () => {
      clearTimeout(hen);
      pf.current = null;
      try { p2.destroy(); } catch { /* đã gỡ */ }
      v.replaceChildren();
    };
  }, [sach, kt, haiTrang, chuTo, tiLe, phang, lat, tongTrang]);

  // Lật phẳng: chỉ hiện mặt đang mở (và mặt kế bên khi 2 trang).
  useEffect(() => {
    if (!phang) return;
    const ds = phanTu.current;
    const hien = new Set(haiTrang && i > 0 && i < ds.length - 1 ? [i, i + 1] : [i]);
    ds.forEach((el, k) => { el.hidden = !hien.has(k); });
  }, [phang, i, haiTrang, mat]);

  // Bìa bay từ kệ ra giữa (chỉ lần mở đầu).
  useEffect(() => {
    const r = p.tuBia;
    const v = vung.current;
    if (!r || !v || phang || typeof v.animate !== 'function') return;
    const d = v.getBoundingClientRect();
    if (!d.width) return;
    const dich = { left: d.left + (haiTrang ? d.width / 2 : 0), top: d.top, width: haiTrang ? d.width / 2 : d.width, height: d.height };
    const bay = document.createElement('div');
    bay.className = 'ls-bay';
    bay.append(taoBia(sach));
    Object.assign(bay.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    document.body.append(bay);
    v.classList.add('ls-dang-bay');
    const a = bay.animate([
      { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` },
      { left: `${dich.left}px`, top: `${dich.top}px`, width: `${dich.width}px`, height: `${dich.height}px` },
    ], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
    a.onfinish = () => { bay.remove(); v.classList.remove('ls-dang-bay'); };
    return () => { bay.remove(); v.classList.remove('ls-dang-bay'); };
  }, [mat.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const tong = mat.length;
  const toi = useCallback(() => {
    if (pf.current) pf.current.flipNext('top');
    else lat(iRef.current + (haiTrang && iRef.current > 0 ? 2 : 1));
  }, [haiTrang, lat]);
  const lui = useCallback(() => {
    if (pf.current) pf.current.flipPrev('top');
    else lat(iRef.current - (haiTrang && iRef.current > 1 ? 2 : 1));
  }, [haiTrang, lat]);
  const den = (k: number) => {
    let x = k;
    if (haiTrang && x > 0 && x % 2 === 0) x -= 1;
    // StPageFlip tự báo sự kiện lật khi chuyển trang; lật phẳng thì tự cập nhật.
    if (pf.current) pf.current.turnToPage(x); else lat(x);
  };
  const cuoi = haiTrang ? i >= tong - 2 : i >= tong - 1;

  // Nghe đọc: đọc mặt đang mở, đọc xong tự lật sang trang sau; hết sách thì dừng.
  const luot = useRef(0);
  useEffect(() => {
    if (!dangNghe || !giong || !tong) return;
    const so = ++luot.current;
    const m = matRef.current;
    const vb = [m[i], haiTrang ? m[i + 1] : undefined].filter((x) => x && (x.loai === 'noi' || x.loai === 'bia')).map((x) => x!.vanBan).join(' ').trim();
    const tiep = () => {
      if (so !== luot.current) return;
      if ((haiTrang ? iRef.current >= matRef.current.length - 2 : iRef.current >= matRef.current.length - 1)) { setDangNghe(false); return; }
      toi();
    };
    if (!vb) { const t = window.setTimeout(tiep, 300); return () => clearTimeout(t); }
    let hen = 0;
    const ok = giong.doc(vb, () => { hen = window.setTimeout(tiep, 500); });
    if (!ok) { setDangNghe(false); setLoi(p.loiGiong ?? 'Thiết bị này chưa có giọng đọc tiếng Việt.'); }
    return () => { clearTimeout(hen); };
  }, [dangNghe, i, tong]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (dangNghe) giong?.dung(); }, [dangNghe, giong]);

  // Phím mũi tên, Esc (điện thoại có bàn phím, máy tính khi xem thử).
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input:not([type=range]),textarea')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); toi(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); lui(); }
      if (e.key === 'Escape' && cb.current.escDong !== false) cb.current.onDong();
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [toi, lui]);

  // Màn hình tại ấp: không ai chạm thì gấp sách, về kệ.
  const dangNgheRef = useRef(dangNghe); dangNgheRef.current = dangNghe;
  useEffect(() => {
    const giay = p.tuDongDongGiay;
    if (!giay) return;
    let luc = Date.now();
    const cham = () => { luc = Date.now(); };
    document.addEventListener('pointerdown', cham, true);
    document.addEventListener('keydown', cham, true);
    const t = window.setInterval(() => {
      if (dangNgheRef.current) { luc = Date.now(); return; }
      if (Date.now() - luc > giay * 1000) cb.current.onDong();
    }, 2000);
    return () => { clearInterval(t); document.removeEventListener('pointerdown', cham, true); document.removeEventListener('keydown', cham, true); };
  }, [p.tuDongDongGiay]);

  const trangDang = tong ? trangCuaMat(mat, i) : 1;
  const nhan = tong ? nhanViTri(mat, i, haiTrang, tongTrang) : '';
  const coNghe = !!giong && giong.coThe();
  const doiChuTo = () => { const b = !chuTo; if (p.onChuTo) p.onChuTo(b); else setChuToRieng(b); };
  const co = manHinh ? 40 : 22;
  return (
    <section className={`ls-doc${manHinh ? ' ls-mh' : ''}`} aria-label={`Đọc sách ${sach.tieu_de}`} aria-roledescription="sách">
      <div className="ls-dau">
        <button type="button" className="ls-nut ls-nut-chinh" onClick={() => p.onDong()}><Icon d={BT.trai} co={co} />{p.nhanDong ?? 'Về kệ sách'}</button>
        <div className="ls-ten"><h2>{sach.tieu_de}</h2>{sach.tac_gia && <span>{sach.tac_gia}</span>}</div>
      </div>
      <div className="ls-san" ref={san}>
        <div className="ls-vung" ref={vung} />
        {tongTrang === 0 && <p className="ls-trong">Sách chưa có trang nào.</p>}
        {goiY && tongTrang > 0 && !phang && <div className="ls-goi-y" aria-hidden="true">Chạm mép trang hoặc kéo góc trang để lật</div>}
      </div>
      <div className="ls-chan">
        <div className="ls-thanh-trang">
          <button type="button" className="ls-nut-lat" onClick={lui} disabled={i === 0} aria-label="Trang trước"><Icon d={BT.trai} co={manHinh ? 56 : 26} /></button>
          <input type="range" min={0} max={Math.max(0, tong - 1)} value={i} aria-label="Đến trang" aria-valuetext={nhan}
            onChange={(e) => den(Number(e.target.value))} />
          <span className="ls-so-trang" aria-live="polite">{nhan}</span>
          <button type="button" className="ls-nut-lat" onClick={toi} disabled={cuoi} aria-label="Trang sau"><Icon d={BT.phai} co={manHinh ? 56 : 26} /></button>
        </div>
        <div className="ls-cong-cu">
          {coNghe && (
            <button type="button" className="ls-nut" aria-pressed={dangNghe} onClick={() => {
              if (dangNghe) { setDangNghe(false); giong!.dung(); return; }
              setLoi(null); setDangNghe(true); p.onNghe?.();
            }}><Icon d={dangNghe ? BT.dung : BT.loa} co={co} />{dangNghe ? 'Dừng đọc' : 'Nghe đọc'}</button>
          )}
          {sach.kieu_sach !== 'anh' && (
            <button type="button" className="ls-nut" aria-pressed={chuTo} onClick={doiChuTo}><span className="ls-a" aria-hidden="true">A<sup>+</sup></span>Chữ to</button>
          )}
          {choDoiKieu && (
            <button type="button" className="ls-nut" onClick={() => setHaiTrang((x) => !x)}>
              <Icon d={haiTrang ? BT.motTrang : BT.haiTrang} co={co} />{haiTrang ? 'Xem 1 trang' : 'Xem 2 trang'}</button>
          )}
          {!tatTieng && (
            <button type="button" className="ls-nut" aria-pressed={tieng} onClick={() => setTieng((x) => !x)}><Icon d={BT.nhac} co={co} />Tiếng lật</button>
          )}
          {p.phuTro?.(trangDang)}
        </div>
        {loi && <p className="ls-loi" role="status">{loi}</p>}
      </div>
    </section>
  );
}
