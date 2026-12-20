import { useEffect, useState } from 'react';
import { BieuTuong } from './BieuTuong';
import type { TrangSach } from './kieu';

/** Xem sách lật trang: hai trang mở như sách thật trên màn hình rộng, một trang trên màn hình hẹp.
 *  Điều khiển bằng nút, phím mũi tên hoặc vuốt; tôn trọng tùy chọn giảm chuyển động. */
export function LatTrang({ trang, ten }: { trang: TrangSach[]; ten: string }) {
  const [i, setI] = useState(0);            // chỉ số trang bên trái (hoặc trang duy nhất)
  const [huong, setHuong] = useState<'' | 'toi' | 'lui'>('');
  const [hep, setHep] = useState(() => window.matchMedia?.('(max-width: 720px)').matches ?? false);
  useEffect(() => {
    const m = window.matchMedia?.('(max-width: 720px)');
    const f = () => setHep(m.matches);
    m?.addEventListener('change', f);
    return () => m?.removeEventListener('change', f);
  }, []);
  const buoc = hep ? 1 : 2;
  const coToi = i + buoc < trang.length;
  const coLui = i > 0;
  const lat = (h: 'toi' | 'lui') => {
    if ((h === 'toi' && !coToi) || (h === 'lui' && !coLui)) return;
    setHuong(h);
    setI((x) => Math.max(0, x + (h === 'toi' ? buoc : -buoc)));
  };
  const [x0, setX0] = useState<number | null>(null);
  if (!trang.length) return <p className="phu">Sách chưa có trang nào.</p>;
  const hien = trang.slice(i, i + buoc);
  return (
    <div className="lat-trang" role="region" aria-roledescription="sách lật trang" aria-label={ten}
      tabIndex={0} onKeyDown={(e) => { if (e.key === 'ArrowRight') lat('toi'); if (e.key === 'ArrowLeft') lat('lui'); }}
      onPointerDown={(e) => setX0(e.clientX)} onPointerUp={(e) => { if (x0 !== null && Math.abs(e.clientX - x0) > 50) lat(e.clientX < x0 ? 'toi' : 'lui'); setX0(null); }}>
      <div className={`trang-doi ${huong}`} key={i} onAnimationEnd={() => setHuong('')}>
        {hien.map((t, k) => (
          <article key={i + k} className={`trang ${k === 0 && buoc === 2 ? 'trai' : 'phai'}`} aria-label={`Trang ${i + k + 1}`}>
            {t.anh && <figure><img src={t.anh} alt={t.chu_thich || t.tieu_de} />{t.chu_thich && <figcaption>{t.chu_thich}</figcaption>}</figure>}
            {t.tieu_de && <h3>{t.tieu_de}</h3>}
            {t.noi_dung.split('\n').filter(Boolean).map((d, j) => <p key={j}>{d}</p>)}
            <span className="so-trang" aria-hidden="true">{i + k + 1}</span>
          </article>
        ))}
        {buoc === 2 && hien.length === 1 && <div className="trang phai trong-trang" aria-hidden="true" />}
      </div>
      <div className="dieu-khien">
        <button type="button" className="nut phu-nut" onClick={() => lat('lui')} disabled={!coLui}><BieuTuong ten="trai" /> Trang trước</button>
        <span aria-live="polite">Trang {i + 1}{hien.length > 1 ? `–${i + hien.length}` : ''} / {trang.length}</span>
        <button type="button" className="nut phu-nut" onClick={() => lat('toi')} disabled={!coToi}>Trang sau <BieuTuong ten="phai" /></button>
      </div>
    </div>
  );
}
