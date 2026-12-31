import { useMemo, useRef, useState, type ReactNode } from 'react';
import { laSachMoi, mauBia, nhomTheoKe, timSach, toDam, type KeSach as Ke, type SachTrenKe } from './logic';

export interface KeSachProps {
  ke: Ke[];
  sach: SachTrenKe[];
  /** Màn hình tại ấp: cỡ lớn, bàn phím chữ ngay trên trang (máy kiosk không bật bàn phím hệ thống). */
  manHinh?: boolean;
  /** Chạm một cuốn: kèm vị trí bìa để bìa bay ra giữa khi mở. */
  onMo: (s: SachTrenKe, bia: DOMRect | null) => void;
  /** Từ khóa ban đầu (ví dụ từ địa chỉ trang). */
  tuDau?: string;
  onTim?: (tu: string) => void;
  /** Nội dung thêm trên đầu kệ (nút Chữ to…). */
  phuTro?: ReactNode;
  /** Sách đang chờ tải, lỗi… do trang chứa hiện. */
  trong?: ReactNode;
}

function ChuToDam({ chu, tu }: { chu: string; tu: string }) {
  return <>{toDam(chu, tu).map((d, k) => (d.khop ? <mark key={k}>{d.chu}</mark> : <span key={k}>{d.chu}</span>))}</>;
}

export function BiaSach({ s }: { s: Pick<SachTrenKe, 'id' | 'tieu_de' | 'tac_gia' | 'anh_bia'> }) {
  const [loi, setLoi] = useState(false);
  if (s.anh_bia && !loi) return <img className="ks-bia-anh" src={s.anh_bia} alt="" loading="lazy" decoding="async" onError={() => setLoi(true)} />;
  return (
    <span className="ls-bia-chu" ref={(el) => { el?.style.setProperty('--mau-bia', mauBia(s.id)); }}>
      {s.tac_gia && <em>{s.tac_gia}</em>}<span>{s.tieu_de}</span><b aria-hidden="true">❦</b>
    </span>
  );
}

const HANG_PHIM = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

export function KeSach({ ke, sach, manHinh = false, onMo, tuDau = '', onTim, phuTro, trong }: KeSachProps) {
  const [tu, setTu] = useState(tuDau);
  const [chon, setChon] = useState('tat');
  const [phim, setPhim] = useState(false);
  const o = useRef<HTMLInputElement>(null);
  const bay = useMemo(() => new Date(), []);
  const nhom = useMemo(() => nhomTheoKe(ke, sach, bay), [ke, sach, bay]);
  const tuGon = tu.trim();
  const ketQua = useMemo(() => (tuGon ? timSach(sach, tuGon, ke) : []), [sach, tuGon, ke]);
  const doi = (x: string) => { setTu(x); onTim?.(x); };
  const theSach = (s: SachTrenKe) => (
    <li key={s.id}>
      <button type="button" className="ks-sach" aria-label={`Mở sách ${s.tieu_de}${s.tac_gia ? `, ${s.tac_gia}` : ''}`}
        onClick={(e) => onMo(s, e.currentTarget.querySelector('.ks-bia')?.getBoundingClientRect() ?? null)}>
        {laSachMoi(s, bay) && <span className="ks-nhan-moi">MỚI</span>}
        <span className="ks-bia"><BiaSach s={s} /></span>
        <span className="ks-ten-sach"><ChuToDam chu={s.tieu_de} tu={tuGon} /></span>
        {s.tac_gia && tuGon && <span className="ks-tac-gia"><ChuToDam chu={s.tac_gia} tu={tuGon} /></span>}
      </button>
    </li>
  );
  const hang = (ds: SachTrenKe[]) => (<><ul className="ks-hang">{ds.map(theSach)}</ul><div className="ks-van" aria-hidden="true" /></>);
  const loc = chon === 'tat' ? nhom : nhom.filter((n) => n.ma === chon);
  return (
    <div className={`ks-goc${manHinh ? ' ks-mh' : ''}`}>
      <div className="ks-dau">
        <div className="ks-o-tim" role="search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input ref={o} type="search" value={tu} placeholder="Tìm tựa sách, tác giả… (gõ không dấu cũng được)" aria-label="Tìm sách"
            autoComplete="off" inputMode={manHinh ? 'none' : 'search'} enterKeyHint="search"
            onFocus={() => { if (manHinh) setPhim(true); }} onChange={(e) => doi(e.target.value)} />
          {tu && <button type="button" className="ks-nut-tron" aria-label="Xóa ô tìm" onClick={() => { doi(''); o.current?.focus(); }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>}
        </div>
        {phuTro}
        {nhom.length > 1 && !tuGon && (
          <div className="ks-chips" role="group" aria-label="Chọn kệ sách">
            {[{ ma: 'tat', ten: 'Tất cả' }, ...nhom].map((n) => (
              <button key={n.ma} type="button" className="ks-chip" aria-pressed={chon === n.ma} onClick={() => setChon(n.ma)}>{n.ten}</button>
            ))}
          </div>
        )}
      </div>
      {manHinh && phim && (
        <div className="ks-ban-phim" role="group" aria-label="Bàn phím tìm sách">
          {HANG_PHIM.map((h) => (
            <div key={h} className="ks-hang-phim">{[...h].map((c) => <button key={c} type="button" onClick={() => doi(tu + c.toLowerCase())}>{c}</button>)}</div>
          ))}
          <div className="ks-hang-phim">
            <button type="button" className="ks-phim-phu" onClick={() => doi(tu.slice(0, -1))}>⌫ Xóa</button>
            <button type="button" className="ks-phim-rong" onClick={() => doi(`${tu} `)}>Dấu cách</button>
            <button type="button" className="ks-phim-phu" onClick={() => { setPhim(false); o.current?.blur(); }}>Xong</button>
          </div>
        </div>
      )}
      <div className="ks-than">
        {trong ?? (tuGon ? (
          ketQua.length ? (
            <section className="ks-ke" aria-label="Kết quả tìm">
              <p className="ks-ket-qua">Tìm thấy {ketQua.length} cuốn cho “{tuGon}”</p>
              {hang(ketQua)}
            </section>
          ) : <p className="ks-trong">Chưa có sách nào khớp “{tuGon}”. Thử gõ ít chữ hơn.</p>
        ) : sach.length === 0 ? <p className="ks-trong">Tủ sách chưa có cuốn nào.</p> : loc.map((n) => (
          <section key={n.ma} className="ks-ke" aria-label={n.ten}>
            <h3>{n.ten} <span>{n.phu ? `${n.phu} · ` : ''}{n.sach.length} cuốn</span></h3>
            {hang(n.sach)}
          </section>
        )))}
      </div>
    </div>
  );
}
