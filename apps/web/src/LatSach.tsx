import { useEffect, useRef, useState } from 'react';
import type { TrangSach } from './kieu';
import { useNgonNgu } from './ngon-ngu';
import { Anh, BieuTuong } from './thanh-phan';
import { doanVan } from './tien-ich';

/** Sách lật trang: vuốt ngang, nút trước/sau, phím mũi tên; báo số trang cho trình đọc màn hình. */
export function LatSach({ ten, trang, onDoiTrang }: { ten: string; trang: TrangSach[]; onDoiTrang?: (i: number) => void }) {
  const { t } = useNgonNgu();
  const [i, setI] = useState(0);
  const [huong, setHuong] = useState<'toi' | 'lui'>('toi');
  const batDau = useRef<number | null>(null);
  const tong = trang.length;
  const den = (k: number) => {
    if (k < 0 || k >= tong || k === i) return;
    setHuong(k > i ? 'toi' : 'lui'); setI(k); onDoiTrang?.(k);
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input,textarea')) return;
      if (e.key === 'ArrowRight') den(i + 1);
      if (e.key === 'ArrowLeft') den(i - 1);
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  });
  if (tong === 0) return <p className="phu">{t('khongCo')}</p>;
  const tr = trang[i]!;
  return (
    <section className="lat-sach" aria-roledescription="sách" aria-label={ten}
      onPointerDown={(e) => { batDau.current = e.clientX; }}
      onPointerUp={(e) => {
        if (batDau.current === null) return;
        const dx = e.clientX - batDau.current; batDau.current = null;
        if (Math.abs(dx) > 60) den(dx < 0 ? i + 1 : i - 1);
      }}>
      <article key={i} className={`trang-sach lat-${huong}`} aria-live="polite">
        {tr.anh && <figure><Anh src={tr.anh} alt={tr.chu_thich || tr.tieu_de} className="anh-trang" />{tr.chu_thich && <figcaption>{tr.chu_thich}</figcaption>}</figure>}
        {tr.tieu_de && <h2>{tr.tieu_de}</h2>}
        {doanVan(tr.noi_dung).map((d, k) => <p key={k}>{d}</p>)}
      </article>
      <div className="thanh-lat">
        <button type="button" className="nut-tron" onClick={() => den(i - 1)} disabled={i === 0} aria-label={t('trangTruoc')}><BieuTuong ten="trai" /></button>
        <span className="so-trang">{t('trang')} {i + 1}/{tong}</span>
        <button type="button" className="nut-tron" onClick={() => den(i + 1)} disabled={i === tong - 1} aria-label={t('trangSau')}><BieuTuong ten="phai" /></button>
      </div>
    </section>
  );
}
