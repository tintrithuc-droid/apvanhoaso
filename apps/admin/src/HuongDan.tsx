import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { cacCuon, cuonChoVaiTro, timTrongHuongDan, TEN_LUU_Y, type Cuon, type Khoi, type MaCuon } from '@apvhs/huong-dan';
import { BieuTuong } from './BieuTuong';
import { TG } from './CauHinhContext';
import { den } from './dinh-tuyen';
import { DauTrang } from './ThanhPhan';
import type { Toi } from './kieu';

/** Chữ có **đậm** (tên nút, tên mục) và *nghiêng* (thông báo, trạng thái); dựng bằng nút văn bản React, không chèn HTML. */
export function ChuHd({ chu }: { chu: string }) {
  const phan = chu.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean);
  return <>{phan.map((p, i) => p.startsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : p.startsWith('*') && p.length > 2 ? <em key={i}>{p.slice(1, -1)}</em> : <Fragment key={i}>{p}</Fragment>)}</>;
}

function KhoiHd({ k }: { k: Khoi }): ReactNode {
  switch (k.loai) {
    case 'doan': return <p><ChuHd chu={k.chu} /></p>;
    case 'buoc': return <ol className="hd-buoc">{k.ds.map((s, i) => <li key={i}><ChuHd chu={s} /></li>)}</ol>;
    case 'ds': return <ul className="hd-ds">{k.ds.map((s, i) => <li key={i}><ChuHd chu={s} /></li>)}</ul>;
    case 'luu-y': return (
      <aside className={`hd-luu-y hd-${k.muc}`} aria-label={TEN_LUU_Y[k.muc]}>
        <strong className="hd-nhan-luu-y">{TEN_LUU_Y[k.muc]}</strong>
        {k.ds.length === 1 ? <p><ChuHd chu={k.ds[0]!} /></p> : <ul>{k.ds.map((s, i) => <li key={i}><ChuHd chu={s} /></li>)}</ul>}
      </aside>
    );
    case 'bang': return (
      <div className="khung-bang">
        <table className="bang hd-bang">
          <thead><tr>{k.cot.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
          <tbody>{k.dong.map((d, i) => <tr key={i}>{d.map((o, j) => <td key={j}><ChuHd chu={o} /></td>)}</tr>)}</tbody>
        </table>
      </div>
    );
  }
}

const neo = (cuon: MaCuon, muc: string) => `huong-dan/${cuon}/${muc}`;

/**
 * Mục Hướng dẫn trong trang quản trị: mỗi tài khoản thấy hướng dẫn của vai trò mình (quản trị xã thấy tất cả để hướng dẫn lại cán bộ).
 * Đường dẫn #/huong-dan/<cuốn>/<mục> để nút Hướng dẫn trên từng trang mở đúng chỗ.
 */
export function TrangHuongDan({ toi, thamSo }: { toi: Toi; thamSo: string[] }) {
  const tatCa = useMemo(() => cacCuon(TG, window.location.origin), []);
  const duocXem = cuonChoVaiTro(toi.vai_tro);
  const ds = duocXem.map((m) => tatCa.find((c) => c.ma === m)!).filter(Boolean);
  const [maChon, mucChon] = thamSo;
  const cuon: Cuon = ds.find((c) => c.ma === maChon) ?? ds[1] ?? ds[0]!;
  const [q, setQ] = useState('');
  const kq = q.trim() ? timTrongHuongDan(ds, q) : null;

  useEffect(() => {
    if (!mucChon) return;
    // Chờ trang vẽ xong rồi cuộn tới mục được trỏ tới.
    const id = setTimeout(() => {
      const el = document.getElementById(`hd-${mucChon}`);
      el?.scrollIntoView?.({ block: 'start' });
      el?.focus({ preventScroll: true });
    }, 0);
    return () => clearTimeout(id);
  }, [maChon, mucChon]);

  return (
    <section aria-labelledby="tieu-de-trang" className="trang-hd">
      <DauTrang tieuDe="Hướng dẫn sử dụng" moTa={duocXem.includes('quan-tri')
        ? `Hướng dẫn theo từng vai trò. Quản trị ${TG.capTren} xem được hướng dẫn của mọi vai trò để hướng dẫn lại cán bộ.`
        : 'Hướng dẫn dành cho vai trò của tài khoản này. Bấm nút Hướng dẫn ở góc trên để mở đúng phần của trang đang làm.'}>
        <button type="button" className="nut phu-nut hd-khong-in" onClick={() => window.print()}>In phần này</button>
      </DauTrang>

      <div className="o-tim hd-tim hd-khong-in">
        <label htmlFor="hd-tim">Tìm trong hướng dẫn</label>
        <input id="hd-tim" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ví dụ: mã kích hoạt, trả lại, chỉ đường" />
      </div>

      {kq ? (
        <div role="region" aria-label="Kết quả tìm" aria-live="polite">
          <p className="phu">{kq.length ? `${kq.length} mục phù hợp` : 'Không có mục nào phù hợp. Thử từ khóa khác, gõ không dấu cũng được.'}</p>
          <ul className="the-ds">
            {kq.map(({ cuon: c, muc: m }) => (
              <li key={`${c.ma}-${m.id}`}>
                <a className="the hd-ket-qua" href={`#/${neo(c.ma, m.id)}`} onClick={() => setQ('')}>
                  <span className="phu nho-chu">{c.ten}</span> <strong>{m.tieuDe}</strong>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          {ds.length > 1 && (
            <div className="nhom-chip hd-khong-in" role="group" aria-label="Chọn hướng dẫn">
              {ds.map((c) => (
                <button key={c.ma} type="button" className="chip" aria-pressed={c.ma === cuon.ma} onClick={() => den(`huong-dan/${c.ma}`)}>{c.ten}</button>
              ))}
            </div>
          )}
          <article className="the hd-cuon" aria-labelledby="hd-ten-cuon">
            <header className="hd-dau-cuon">
              <h2 id="hd-ten-cuon">Hướng dẫn: {cuon.ten}</h2>
              <p className="phu">Dành cho: {cuon.danhCho}. {cuon.tomTat}</p>
            </header>
            {cuon.ma === 'nguoi-dan' && (
              <p className="thong-bao hd-khong-in">
                Người dân xem hướng dẫn này không cần đăng nhập tại <a href="/huong-dan" target="_blank" rel="noopener">{window.location.origin}/huong-dan</a>. Có thể in mã QR của địa chỉ này dán tại nhà văn hóa.
              </p>
            )}
            <nav aria-label="Các mục trong hướng dẫn" className="hd-muc-luc">
              <p className="ten-nhom">Trong phần này</p>
              <ol>{cuon.muc.map((m) => <li key={m.id}><a href={`#/${neo(cuon.ma, m.id)}`} aria-current={m.id === mucChon ? 'true' : undefined}>{m.tieuDe}</a></li>)}</ol>
            </nav>
            {cuon.muc.map((m) => (
              <section key={m.id} id={`hd-${m.id}`} tabIndex={-1} className={`hd-muc${m.id === mucChon ? ' hd-muc-chon' : ''}`} aria-labelledby={`hd-t-${m.id}`}>
                <h3 id={`hd-t-${m.id}`}>{m.tieuDe}</h3>
                {m.khoi.map((k, i) => <KhoiHd key={i} k={k} />)}
              </section>
            ))}
            <p className="phu nho-chu hd-chan">
              <BieuTuong ten="hoiDap" co={16} /> Cần hỗ trợ thêm: xem hướng dẫn <a href={`#/${neo('bat-dau', 'ho-tro')}`}>Bắt đầu › Liên hệ hỗ trợ</a>.
            </p>
          </article>
        </>
      )}
    </section>
  );
}
