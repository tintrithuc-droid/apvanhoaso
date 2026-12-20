import { useEffect, useId, useRef, type ReactNode } from 'react';
import { BieuTuong } from './BieuTuong';

/** Hộp thoại dùng thẻ <dialog> gốc: bẫy tiêu điểm, Esc để đóng, có tiêu đề cho trình đọc màn hình. */
export function HopThoai(p: { mo: boolean; tieuDe: string; onDong: () => void; canhBao?: boolean; rong?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTieuDe = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    // jsdom chưa có showModal/close nên dự phòng bằng thuộc tính open.
    if (p.mo && !d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
    if (!p.mo && d.open) { if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); }
  }, [p.mo]);
  return (
    <dialog ref={ref} className={`hop-thoai${p.rong ? ' rong' : ''}`} role={p.canhBao ? 'alertdialog' : 'dialog'} aria-labelledby={idTieuDe}
      onCancel={(e) => { e.preventDefault(); p.onDong(); }}>
      {p.mo && (
        <>
          <div className="hop-thoai-dau">
            <h2 id={idTieuDe}>{p.tieuDe}</h2>
            <button type="button" className="nut-bt" aria-label="Đóng" onClick={p.onDong}><BieuTuong ten="dong" /></button>
          </div>
          {p.children}
        </>
      )}
    </dialog>
  );
}
