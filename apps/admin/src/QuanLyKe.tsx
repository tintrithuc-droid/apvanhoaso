import { useCallback, useEffect, useState } from 'react';
import { useUngDung } from './ApContext';
import { BieuTuong } from './BieuTuong';
import { BaoLoi, DangTai } from './ThanhPhan';
import type { KeSach } from './kieu';

/** Danh sách kệ dùng chung trong trang Sách điện tử (cột Kệ, bộ chọn kệ). */
export function useKeSach() {
  const { api } = useUngDung();
  const [ke, setKe] = useState<KeSach[] | null>(null);
  const tai = useCallback(() => { api.keSach().then(setKe).catch(() => setKe([])); }, [api]);
  useEffect(() => { tai(); }, [tai]);
  return { ke, taiLai: tai };
}

/**
 * Quản lý kệ của tủ sách (quản trị xã): thêm, đổi tên, đổi thứ tự, xóa. Xóa kệ không xóa sách: sách trên kệ chuyển về
 * "Sách khác". Kệ "Sách mới" do hệ thống tự xếp (sách duyệt trong 30 ngày) nên không có ở đây.
 */
export function QuanLyKe({ onDoi }: { onDoi: () => void }) {
  const { api } = useUngDung();
  const [ds, setDs] = useState<KeSach[] | null>(null);
  const [ten, setTen] = useState('');
  const [sua, setSua] = useState<{ id: number; ten: string } | null>(null);
  const [loi, setLoi] = useState('');
  const [dang, setDang] = useState(false);
  const tai = useCallback(() => { api.keSach().then(setDs).catch((e) => { setLoi((e as Error).message); setDs([]); }); }, [api]);
  useEffect(() => { tai(); }, [tai]);
  async function lam(f: () => Promise<unknown>) {
    setDang(true); setLoi('');
    try { await f(); tai(); onDoi(); return true; } catch (e) { setLoi((e as Error).message); return false; } finally { setDang(false); }
  }
  if (!ds) return <DangTai />;
  const thuTuMoi = ds.length ? Math.max(...ds.map((k) => k.thu_tu)) + 1 : 1;
  const doiCho = (k: number, d: number) => {
    const a = ds[k]!; const b = ds[k + d]!;
    void lam(async () => {
      // Đổi thứ tự hai kệ kề nhau; thứ tự trùng thì đánh lại theo vị trí.
      const ta = a.thu_tu === b.thu_tu ? k + 1 : a.thu_tu;
      const tb = a.thu_tu === b.thu_tu ? k + 1 + d : b.thu_tu;
      await api.suaKeSach(a.id, { ten: a.ten, thu_tu: Math.min(1000, Math.max(0, tb)) });
      await api.suaKeSach(b.id, { ten: b.ten, thu_tu: Math.min(1000, Math.max(0, ta)) });
    });
  };
  return (
    <div className="quan-ly-ke">
      <BaoLoi loi={loi} />
      <form className="hang-nut" onSubmit={(e) => { e.preventDefault(); const t = ten.trim(); if (t.length < 2) { setLoi('Tên kệ cần ít nhất 2 ký tự.'); return; } void lam(() => api.themKeSach({ ten: t, thu_tu: thuTuMoi })).then((ok) => ok && setTen('')); }}>
        <label htmlFor="ke-moi" className="an">Tên kệ mới</label>
        <input id="ke-moi" value={ten} onChange={(e) => setTen(e.target.value)} maxLength={60} placeholder="Tên kệ mới, ví dụ: Truyện cổ tích" />
        <button type="submit" className="nut chinh" disabled={dang || ds.length >= 30}><BieuTuong ten="them" /> Thêm kệ</button>
      </form>
      {ds.length === 0 ? <p className="phu">Chưa có kệ nào: mọi sách hiện chung một kệ.</p> : (
        <ol className="ds-ke">
          {ds.map((k, i) => (
            <li key={k.id}>
              {sua?.id === k.id ? (
                <form className="hang-nut" onSubmit={(e) => { e.preventDefault(); void lam(() => api.suaKeSach(k.id, { ten: sua.ten.trim(), thu_tu: k.thu_tu })).then((ok) => ok && setSua(null)); }}>
                  <label htmlFor={`ke-${k.id}`} className="an">Tên kệ</label>
                  <input id={`ke-${k.id}`} value={sua.ten} onChange={(e) => setSua({ id: k.id, ten: e.target.value })} maxLength={60} autoFocus />
                  <button type="submit" className="nut nho chinh" disabled={dang}>Lưu</button>
                  <button type="button" className="nut nho phu-nut" onClick={() => setSua(null)}>Hủy</button>
                </form>
              ) : (
                <>
                  <span className="ten-ke"><strong>{k.ten}</strong> <span className="phu">{k.so_sach} sách</span></span>
                  <span className="o-nut">
                    <button type="button" className="nut-bt" aria-label={`Đưa kệ ${k.ten} lên`} disabled={i === 0 || dang} onClick={() => doiCho(i, -1)}><BieuTuong ten="len" /></button>
                    <button type="button" className="nut-bt" aria-label={`Đưa kệ ${k.ten} xuống`} disabled={i === ds.length - 1 || dang} onClick={() => doiCho(i, 1)}><BieuTuong ten="xuong" /></button>
                    <button type="button" className="nut-bt" aria-label={`Đổi tên kệ ${k.ten}`} onClick={() => setSua({ id: k.id, ten: k.ten })}><BieuTuong ten="sua" /></button>
                    <button type="button" className="nut-bt nguy" aria-label={`Xóa kệ ${k.ten}`} disabled={dang} onClick={() => {
                      if (window.confirm(k.so_sach ? `Xóa kệ "${k.ten}"? ${k.so_sach} sách trên kệ sẽ chuyển về kệ "Sách khác", không bị xóa.` : `Xóa kệ "${k.ten}"?`)) void lam(() => api.xoaKeSach(k.id));
                    }}><BieuTuong ten="xoa" /></button>
                  </span>
                </>
              )}
            </li>
          ))}
        </ol>
      )}
      <p className="goi-y">Kệ "Sách mới" tự có: sách được duyệt trong 30 ngày gần nhất. Tối đa 30 kệ.</p>
    </div>
  );
}
