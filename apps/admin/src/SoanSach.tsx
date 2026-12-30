import { useEffect, useRef, useState } from 'react';
import { useUngDung } from './ApContext';
import { LoiGoiApi } from './api';
import { BieuTuong } from './BieuTuong';
import { ChonAnh } from './ChonAnh';
import { BaoLoi, DangTai } from './ThanhPhan';
import { XemSach } from './XemSach';
import { laNguoiDuyet, type NoiDung, type TrangSach } from './kieu';
import { TOI_DA_MB_PDF, TOI_DA_TRANG_PDF, chuyenPdf } from './pdf-sach';

type Kieu = 'soan' | 'anh';
const cho = (ms: number, huy?: AbortSignal) => new Promise<void>((xong, loi) => {
  const t = setTimeout(xong, ms);
  huy?.addEventListener('abort', () => { clearTimeout(t); loi(new DOMException('Đã dừng', 'AbortError')); }, { once: true });
});

/**
 * Soạn các trang của sách: soạn từng trang (chữ, ảnh) hoặc tải nguyên cuốn từ tệp PDF (mỗi trang thành một ảnh,
 * chữ trong PDF giữ lại để tìm và nghe đọc). Xem thử lật trang đúng như bà con thấy trên màn hình và điện thoại.
 */
export function SoanSach({ sach, onDong }: { sach: NoiDung; onDong: (daLuu: boolean) => void }) {
  const { api, toi } = useUngDung();
  const [ds, setDs] = useState<TrangSach[] | null>(null);
  const [kieu, setKieu] = useState<Kieu>(sach.kieu_sach ?? 'soan');
  const [loi, setLoi] = useState('');
  const [dangLuu, setDangLuu] = useState(false);
  const [xemThu, setXemThu] = useState(false);
  const [coQuyen, setCoQuyen] = useState(false);
  const [pdf, setPdf] = useState<{ xong: number; tong: number; cho?: boolean } | null>(null);
  const huyPdf = useRef<AbortController | null>(null);
  const vaoPdf = useRef<HTMLInputElement>(null);
  const choSua = sach.trang_thai === 'nhap' || sach.trang_thai === 'tra_lai' || (laNguoiDuyet(toi) && sach.trang_thai === 'go');
  useEffect(() => { api.trangSach(sach.id).then(setDs).catch((e) => { setLoi((e as Error).message); setDs([]); }); }, [api, sach.id]);
  useEffect(() => () => huyPdf.current?.abort(), []);
  if (ds === null) return <DangTai />;

  const doi = (k: number, tr: Partial<TrangSach>) => setDs(ds.map((t, j) => (j === k ? { ...t, ...tr } : t)));
  const doiCho = (k: number, d: number) => { const m = [...ds]; [m[k], m[k + d]] = [m[k + d]!, m[k]!]; setDs(m); };
  async function luu() {
    if (kieu === 'anh' && ds!.some((t) => !t.anh)) { setLoi('Sách ảnh trang: trang nào cũng cần có ảnh. Thêm ảnh hoặc chuyển sang "Soạn từng trang".'); return; }
    setDangLuu(true); setLoi('');
    try { await api.luuTrangSach(sach.id, ds!, kieu); onDong(true); } catch (e) { setLoi((e as Error).message); } finally { setDangLuu(false); }
  }

  /** Tải ảnh trang lên; máy chủ giới hạn số lần tải mỗi phút nên gặp giới hạn thì chờ rồi gửi tiếp. */
  async function taiTrang(anh: Blob, huy: AbortSignal, onCho: (b: boolean) => void) {
    for (let lan = 0; ; lan++) {
      try { return (await api.taiAnh(anh)).duong_dan; } catch (e) {
        if (!(e instanceof LoiGoiApi) || e.status !== 429 || lan >= 20) throw e;
        onCho(true); await cho(15_000, huy); onCho(false);
      }
    }
  }
  async function napPdf(tep: File | undefined) {
    if (!tep) return;
    if (ds!.length && !window.confirm(`Sách đang có ${ds!.length} trang. Thay toàn bộ bằng các trang trong tệp PDF?`)) return;
    const huy = new AbortController();
    huyPdf.current = huy;
    setLoi(''); setXemThu(false); setPdf({ xong: 0, tong: 0 });
    const moi: TrangSach[] = [];
    try {
      await chuyenPdf(tep, async (t, tong) => {
        const anh = await taiTrang(t.anh, huy.signal, (c) => setPdf({ xong: t.so - 1, tong, cho: c }));
        moi.push({ tieu_de: '', noi_dung: t.chu, anh, chu_thich: '' });
        setPdf({ xong: t.so, tong });
      }, huy.signal);
      setDs(moi); setKieu('anh');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setLoi((e as Error).message);
    } finally {
      setPdf(null); huyPdf.current = null;
    }
  }

  if (xemThu) return <XemSach sach={{ ...sach, kieu_sach: kieu }} trang={ds} onDong={() => setXemThu(false)} />;
  return (
    <div className="soan-sach">
      <BaoLoi loi={loi} />
      {!choSua && <p className="khung-goi-y">Sách đang ở trạng thái không sửa được. Chỉ xem trước.</p>}
      <div className="thanh-cong-cu">
        <button type="button" className="nut nho chinh" disabled={!ds.length || !!pdf} onClick={() => setXemThu(true)}><BieuTuong ten="xem" co={16} /> Xem thử lật trang</button>
        {choSua && (
          <>
            <label className="o-chon-gon" title="Sách có bản quyền của người khác không được đưa lên công khai">
              <input type="checkbox" checked={coQuyen} onChange={(e) => setCoQuyen(e.target.checked)} disabled={!!pdf} />
              Tôi xác nhận xã có quyền phổ biến tài liệu này
            </label>
            <button type="button" className="nut nho phu-nut" disabled={!!pdf || !coQuyen} onClick={() => vaoPdf.current?.click()}><BieuTuong ten="taiLen" co={16} /> Tải sách từ tệp PDF</button>
            <input ref={vaoPdf} type="file" accept="application/pdf,.pdf" hidden aria-label="Chọn tệp PDF" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void napPdf(f); }} />
            <label className="o-chon-gon">Kiểu sách{' '}
              <select value={kieu} onChange={(e) => setKieu(e.target.value as Kieu)} disabled={!!pdf}>
                <option value="soan">Soạn từng trang (chữ, ảnh)</option>
                <option value="anh">Ảnh trang (từ PDF)</option>
              </select>
            </label>
          </>
        )}
        <span className="phu">{ds.length} trang</span>
      </div>
      {choSua && <p className="goi-y">PDF tối đa {TOI_DA_TRANG_PDF} trang, {TOI_DA_MB_PDF} MB. Mỗi trang thành một ảnh lật như sách in; chữ trong PDF được giữ để tìm sách và nghe đọc.</p>}
      {pdf && (
        <div className="khung-goi-y tien-do-pdf" role="status">
          <span>{pdf.tong ? `Đang chuyển trang ${Math.min(pdf.xong + 1, pdf.tong)}/${pdf.tong}…` : 'Đang mở tệp PDF…'}{pdf.cho ? ' (máy chủ đang bận, tự gửi tiếp sau ít giây)' : ''}</span>
          <progress max={pdf.tong || 1} value={pdf.xong} />
          <button type="button" className="nut nho phu-nut" onClick={() => huyPdf.current?.abort()}>Dừng</button>
        </div>
      )}
      <ol className="ds-trang">
        {ds.map((t, k) => (
          <li key={k} className={`trang-soan${kieu === 'anh' ? ' trang-anh' : ''}`}>
            <div className="trang-soan-dau">
              <strong>Trang {k + 1}</strong>
              {choSua && (
                <span className="o-nut">
                  <button type="button" className="nut-bt" aria-label={`Đưa trang ${k + 1} lên`} disabled={k === 0} onClick={() => doiCho(k, -1)}><BieuTuong ten="len" /></button>
                  <button type="button" className="nut-bt" aria-label={`Đưa trang ${k + 1} xuống`} disabled={k === ds.length - 1} onClick={() => doiCho(k, 1)}><BieuTuong ten="xuong" /></button>
                  <button type="button" className="nut-bt nguy" aria-label={`Xóa trang ${k + 1}`} onClick={() => setDs(ds.filter((_, j) => j !== k))}><BieuTuong ten="xoa" /></button>
                </span>
              )}
            </div>
            {kieu === 'soan' && <>
              <label htmlFor={`tr-td-${k}`}>Tiêu đề trang</label>
              <input id={`tr-td-${k}`} value={t.tieu_de} onChange={(e) => doi(k, { tieu_de: e.target.value })} maxLength={200} readOnly={!choSua} />
            </>}
            <label htmlFor={`tr-nd-${k}`}>{kieu === 'anh' ? 'Chữ trong trang (để tìm và nghe đọc)' : 'Nội dung'}</label>
            <textarea id={`tr-nd-${k}`} rows={3} value={t.noi_dung} onChange={(e) => doi(k, { noi_dung: e.target.value })} maxLength={5000} readOnly={!choSua} />
            {choSua
              ? <ChonAnh nhan={kieu === 'anh' ? 'Ảnh trang' : 'Ảnh minh họa của trang'} giaTri={t.anh} onDoi={(anh) => doi(k, { anh })} moTaAnh={t.chu_thich || `Ảnh trang ${k + 1}`} />
              : t.anh && <img src={t.anh} alt={t.chu_thich || `Ảnh trang ${k + 1}`} className="anh-xem-truoc" />}
            {kieu === 'soan' && (choSua || t.chu_thich) && <>
              <label htmlFor={`tr-ct-${k}`}>Chú thích ảnh</label>
              <input id={`tr-ct-${k}`} value={t.chu_thich} onChange={(e) => doi(k, { chu_thich: e.target.value })} maxLength={300} readOnly={!choSua} />
            </>}
          </li>
        ))}
      </ol>
      <div className="hang-nut chan-bieu-mau">
        {choSua && <button type="button" className="nut phu-nut" disabled={!!pdf} onClick={() => setDs([...ds, { tieu_de: '', noi_dung: '', anh: null, chu_thich: '' }])}><BieuTuong ten="them" /> Thêm trang</button>}
        <span className="gian" />
        <button type="button" className="nut phu-nut" onClick={() => onDong(false)}>{choSua ? 'Hủy' : 'Đóng'}</button>
        {choSua && <button type="button" className="nut chinh" disabled={dangLuu || !!pdf} onClick={() => void luu()}>{dangLuu ? 'Đang lưu…' : 'Lưu các trang'}</button>}
      </div>
    </div>
  );
}
