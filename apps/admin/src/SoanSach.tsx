import { useEffect, useState } from 'react';
import { useUngDung } from './ApContext';
import { BieuTuong } from './BieuTuong';
import { ChonAnh } from './ChonAnh';
import { LatTrang } from './LatTrang';
import { BaoLoi, DangTai } from './ThanhPhan';
import { laNguoiDuyet, type NoiDung, type TrangSach } from './kieu';

/** Soạn các trang của sách: thêm, xóa, đổi thứ tự; xem thử dạng lật trang ngay bên cạnh. */
export function SoanSach({ sach, onDong }: { sach: NoiDung; onDong: (daLuu: boolean) => void }) {
  const { api, toi } = useUngDung();
  const [ds, setDs] = useState<TrangSach[] | null>(null);
  const [loi, setLoi] = useState('');
  const [dangLuu, setDangLuu] = useState(false);
  const [xemThu, setXemThu] = useState(false);
  const choSua = sach.trang_thai === 'nhap' || sach.trang_thai === 'tra_lai' || (laNguoiDuyet(toi) && sach.trang_thai === 'go');
  useEffect(() => { api.trangSach(sach.id).then(setDs).catch((e) => { setLoi((e as Error).message); setDs([]); }); }, [api, sach.id]);
  if (ds === null) return <DangTai />;

  const doi = (k: number, tr: Partial<TrangSach>) => setDs(ds.map((t, j) => (j === k ? { ...t, ...tr } : t)));
  const doiCho = (k: number, d: number) => { const m = [...ds]; [m[k], m[k + d]] = [m[k + d]!, m[k]!]; setDs(m); };
  async function luu() {
    setDangLuu(true); setLoi('');
    try { await api.luuTrangSach(sach.id, ds!); onDong(true); } catch (e) { setLoi((e as Error).message); } finally { setDangLuu(false); }
  }
  return (
    <div className="soan-sach">
      <BaoLoi loi={loi} />
      {!choSua && <p className="khung-goi-y">Sách đang ở trạng thái không sửa được. Chỉ xem trước.</p>}
      <div className="thanh-cong-cu">
        <button type="button" className={`nut nho ${xemThu ? 'phu-nut' : 'chinh'}`} aria-pressed={!xemThu} onClick={() => setXemThu(false)}>Soạn trang</button>
        <button type="button" className={`nut nho ${xemThu ? 'chinh' : 'phu-nut'}`} aria-pressed={xemThu} onClick={() => setXemThu(true)}><BieuTuong ten="xem" co={16} /> Xem thử lật trang</button>
        <span className="phu">{ds.length} trang</span>
      </div>
      {xemThu ? <LatTrang trang={ds} ten={sach.tieu_de} /> : (
        <ol className="ds-trang">
          {ds.map((t, k) => (
            <li key={k} className="trang-soan">
              <div className="trang-soan-dau">
                <strong>Trang {k + 1}{k === 0 ? ' (bìa)' : ''}</strong>
                {choSua && (
                  <span className="o-nut">
                    <button type="button" className="nut-bt" aria-label={`Đưa trang ${k + 1} lên`} disabled={k === 0} onClick={() => doiCho(k, -1)}><BieuTuong ten="len" /></button>
                    <button type="button" className="nut-bt" aria-label={`Đưa trang ${k + 1} xuống`} disabled={k === ds.length - 1} onClick={() => doiCho(k, 1)}><BieuTuong ten="xuong" /></button>
                    <button type="button" className="nut-bt nguy" aria-label={`Xóa trang ${k + 1}`} onClick={() => setDs(ds.filter((_, j) => j !== k))}><BieuTuong ten="xoa" /></button>
                  </span>
                )}
              </div>
              <label htmlFor={`tr-td-${k}`}>Tiêu đề trang</label>
              <input id={`tr-td-${k}`} value={t.tieu_de} onChange={(e) => doi(k, { tieu_de: e.target.value })} maxLength={200} readOnly={!choSua} />
              <label htmlFor={`tr-nd-${k}`}>Nội dung</label>
              <textarea id={`tr-nd-${k}`} rows={3} value={t.noi_dung} onChange={(e) => doi(k, { noi_dung: e.target.value })} maxLength={5000} readOnly={!choSua} />
              {choSua
                ? <ChonAnh nhan="Ảnh minh họa của trang" giaTri={t.anh} onDoi={(anh) => doi(k, { anh })} moTaAnh={t.chu_thich || `Ảnh trang ${k + 1}`} />
                : t.anh && <img src={t.anh} alt={t.chu_thich || `Ảnh trang ${k + 1}`} className="anh-xem-truoc" />}
              {(choSua || t.chu_thich) && <>
                <label htmlFor={`tr-ct-${k}`}>Chú thích ảnh</label>
                <input id={`tr-ct-${k}`} value={t.chu_thich} onChange={(e) => doi(k, { chu_thich: e.target.value })} maxLength={300} readOnly={!choSua} />
              </>}
            </li>
          ))}
        </ol>
      )}
      <div className="hang-nut chan-bieu-mau">
        {choSua && !xemThu && <button type="button" className="nut phu-nut" onClick={() => setDs([...ds, { tieu_de: '', noi_dung: '', anh: null, chu_thich: '' }])}><BieuTuong ten="them" /> Thêm trang</button>}
        <span className="gian" />
        <button type="button" className="nut phu-nut" onClick={() => onDong(false)}>{choSua ? 'Hủy' : 'Đóng'}</button>
        {choSua && <button type="button" className="nut chinh" disabled={dangLuu} onClick={() => void luu()}>{dangLuu ? 'Đang lưu…' : 'Lưu các trang'}</button>}
      </div>
    </div>
  );
}
