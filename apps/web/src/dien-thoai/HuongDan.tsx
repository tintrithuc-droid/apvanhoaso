import { Fragment, useMemo } from 'react';
import { cacCuon, TEN_LUU_Y, type Khoi } from '@apvhs/huong-dan';
import { Lien } from '../dinh-tuyen';
import { useNgonNgu } from '../ngon-ngu';
import { TG } from '../ten-goi';
import { DauTrang, NutNgonNgu } from './CacTrang';

/** Chữ có **đậm** và *nghiêng*; dựng bằng nút văn bản React, không chèn HTML. */
function Chu({ chu }: { chu: string }) {
  const phan = chu.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean);
  return <>{phan.map((p, i) => p.startsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : p.startsWith('*') && p.length > 2 ? <em key={i}>{p.slice(1, -1)}</em> : <Fragment key={i}>{p}</Fragment>)}</>;
}

function KhoiHd({ k }: { k: Khoi }) {
  switch (k.loai) {
    case 'doan': return <p><Chu chu={k.chu} /></p>;
    case 'buoc': return <ol className="hd-buoc">{k.ds.map((s, i) => <li key={i}><Chu chu={s} /></li>)}</ol>;
    case 'ds': return <ul className="hd-ds">{k.ds.map((s, i) => <li key={i}><Chu chu={s} /></li>)}</ul>;
    case 'luu-y': return (
      <aside className={`hd-luu-y hd-${k.muc}`} aria-label={TEN_LUU_Y[k.muc]}>
        <strong className="hd-nhan">{TEN_LUU_Y[k.muc]}</strong>
        {k.ds.map((s, i) => <p key={i}><Chu chu={s} /></p>)}
      </aside>
    );
    // Bảng trên điện thoại hẹp: mỗi dòng thành một khối câu hỏi – trả lời cho dễ đọc.
    case 'bang': return (
      <dl className="hd-hoi-dap">
        {k.dong.map((d, i) => <div key={i}><dt><Chu chu={d[0] ?? ''} /></dt>{d.slice(1).map((o, j) => <dd key={j}><Chu chu={o} /></dd>)}</div>)}
      </dl>
    );
  }
}

/** Vài dòng cho du khách nước ngoài; hướng dẫn đầy đủ bằng tiếng Việt ở dưới. */
const EN = [
  'Touch screen at the community house: touch anywhere to start. Scan the QR code to continue on your phone.',
  'On your phone: use the bottom bar for Home, Map, OCOP products and News. Tap EN/VI to switch language.',
  'Directions: open a place, tap Directions, allow location, choose motorbike or walking. Tap Open Google Maps for voice navigation.',
  'Your location is only used to draw the route and is not stored. The screen sensor does not record images.',
];

/** Trang công khai /huong-dan: hướng dẫn cho người dân, không cần đăng nhập. */
export function TrangHuongDanDan() {
  const { t, n } = useNgonNgu();
  const cuon = useMemo(() => cacCuon(TG, window.location.origin).find((c) => c.ma === 'nguoi-dan')!, []);
  return (
    <div className="dt-trang dt-huong-dan">
      <DauTrang tieuDe={t('huongDan')} phu={TG.donVi} them={<NutNgonNgu />} />
      <p className="phu">{t('huongDanMoTa')}</p>
      {n === 'en' && (
        <section className="hd-en" aria-labelledby="h-en">
          <h2 id="h-en">Quick guide</h2>
          <ul className="hd-ds">{EN.map((s) => <li key={s}>{s}</li>)}</ul>
          <p className="phu">The full guide below is in Vietnamese.</p>
        </section>
      )}
      <div className="hd-ds-muc" lang="vi">
        {cuon.muc.map((m, i) => (
          <details key={m.id} id={`hd-${m.id}`} className="hd-muc" open={i === 0}>
            <summary><h2>{m.tieuDe}</h2></summary>
            <div className="hd-than">{m.khoi.map((k, j) => <KhoiHd key={j} k={k} />)}</div>
          </details>
        ))}
      </div>
      <p className="phu can-giua"><Lien href="/">{t('trangChu')}</Lien></p>
    </div>
  );
}
