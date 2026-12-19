import { useState, type ReactNode } from 'react';

/** Hỗ trợ biểu mẫu: lỗi hiện ngay dưới ô, có role=alert, chuyển tiêu điểm tới ô lỗi đầu tiên. */
export function useBieuMau() {
  const [loi, setLoi] = useState<Record<string, string>>({});
  const [dangLuu, setDangLuu] = useState(false);
  function kiem(l: Record<string, string>): boolean {
    setLoi(l);
    const dau = Object.keys(l)[0];
    if (dau) { document.getElementById(`bm-${dau}`)?.focus(); return false; }
    return true;
  }
  async function luu(viec: () => Promise<void>) {
    setDangLuu(true);
    try { await viec(); } catch (e) { setLoi({ chung: (e as Error).message }); } finally { setDangLuu(false); }
  }
  const aria = (k: string) => (loi[k] ? { 'aria-invalid': true as const, 'aria-describedby': `loi-${k}` } : {});
  const baoLoi = (k: string) => (loi[k] ? <p id={`loi-${k}`} className="loi-o" role="alert">{loi[k]}</p> : null);
  return { loi, kiem, luu, dangLuu, aria, baoLoi };
}

export function O(p: { id: string; nhan: string; batBuoc?: boolean; goiY?: string; children: ReactNode; baoLoi?: ReactNode }) {
  return (
    <div className="o">
      <label htmlFor={`bm-${p.id}`}>{p.nhan}{p.batBuoc && <span className="bat-buoc" aria-hidden="true"> *</span>}</label>
      {p.goiY && <p className="goi-y" id={`goi-y-${p.id}`}>{p.goiY}</p>}
      {p.children}
      {p.baoLoi}
    </div>
  );
}

export function NutBieuMau(p: { dangLuu: boolean; onHuy: () => void; nhan: string }) {
  return (
    <div className="hang-nut chan-bieu-mau">
      <button type="button" className="nut phu-nut" onClick={p.onHuy}>Hủy</button>
      <button type="submit" className="nut chinh" disabled={p.dangLuu}>{p.dangLuu ? 'Đang lưu…' : p.nhan}</button>
    </div>
  );
}

export const sangLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
export const sangIso = (v: string) => (v ? new Date(v).toISOString() : null);
