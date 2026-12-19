import { useCallback, useEffect, useState } from 'react';
import { useUngDung } from './ApContext';
import { BieuMau } from './BieuMau';
import { HopThoai } from './HopThoai';
import { NhanTrangThai } from './NhanTrangThai';
import { TEN_LOAI, TEN_TRANG_THAI, laNguoiDuyet, ngayGio, type Ap, type NoiDung, type TrangThai } from './kieu';

const SO_MOI_TRANG = 20;

export function DanhSach() {
  const { api, toi } = useUngDung();
  const duyet = laNguoiDuyet(toi);
  const [dsAp, setDsAp] = useState<Ap[]>([]);
  const [loc, setLoc] = useState<TrangThai | ''>('');
  const [q, setQ] = useState('');
  const [trang, setTrang] = useState(1);
  const [kq, setKq] = useState<{ tong: number; muc: NoiDung[] } | null>(null);
  const [loi, setLoi] = useState('');
  const [thongBao, setThongBao] = useState('');
  const [sua, setSua] = useState<NoiDung | 'moi' | null>(null);
  const [xoa, setXoa] = useState<NoiDung | null>(null);
  const [go, setGo] = useState<NoiDung | null>(null);
  const [lyDoGo, setLyDoGo] = useState('');
  const [loiGo, setLoiGo] = useState('');

  const tai = useCallback(async () => {
    setLoi('');
    try { setKq(await api.dsNoiDung({ trang_thai: loc || undefined, q: q.trim() || undefined, trang })); }
    catch (e) { setLoi((e as Error).message); setKq({ tong: 0, muc: [] }); }
  }, [api, loc, q, trang]);
  useEffect(() => { void tai(); }, [tai]);
  useEffect(() => { api.dsAp().then(setDsAp).catch(() => setDsAp([])); }, [api]);

  const lam = async (viec: () => Promise<unknown>, tb: string) => {
    try { await viec(); setThongBao(tb); await tai(); } catch (e) { setLoi((e as Error).message); }
  };
  const tenAp = (n: NoiDung) => (n.ap_id ? dsAp.find((a) => a.id === n.ap_id)?.ten ?? n.ap_ma : 'Toàn xã');
  const duocSua = (n: NoiDung) => n.trang_thai === 'nhap' || n.trang_thai === 'tra_lai' || (duyet && (n.trang_thai === 'cho_duyet' || n.trang_thai === 'go'));
  const soTrang = kq ? Math.max(1, Math.ceil(kq.tong / SO_MOI_TRANG)) : 1;

  return (
    <section aria-labelledby="tieu-de-ds">
      <div className="dau-muc">
        <h1 id="tieu-de-ds">Nội dung</h1>
        <button type="button" className="nut chinh" onClick={() => setSua('moi')}>+ Tạo nội dung</button>
      </div>
      <form className="thanh-loc" role="search" onSubmit={(e) => { e.preventDefault(); setTrang(1); void tai(); }}>
        <label htmlFor="loc-tt">Trạng thái</label>
        <select id="loc-tt" value={loc} onChange={(e) => { setLoc(e.target.value as TrangThai | ''); setTrang(1); }}>
          <option value="">Tất cả</option>
          {Object.entries(TEN_TRANG_THAI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <label htmlFor="loc-q">Tìm theo tiêu đề</label>
        <input id="loc-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={100} />
        <button type="submit" className="nut phu-nut">Tìm</button>
      </form>
      <p role="status" className="thong-bao">{thongBao}</p>
      {loi && <p role="alert" className="bao-loi">{loi}</p>}
      {kq === null && <p className="dang-tai">Đang tải…</p>}
      {kq?.muc.length === 0 && !loi && (
        <div className="trong"><p><strong>Chưa có nội dung phù hợp.</strong></p><p>Bấm “Tạo nội dung” để soạn tin, lịch sử ấp, sách, ảnh hoặc video.</p></div>
      )}
      {!!kq?.muc.length && (
        <table className="bang">
          <caption className="an">Danh sách nội dung, {kq.tong} mục</caption>
          <thead><tr><th scope="col">Tiêu đề</th><th scope="col">Loại</th><th scope="col">Phạm vi</th><th scope="col">Trạng thái</th><th scope="col">Cập nhật</th><th scope="col"><span className="an">Thao tác</span></th></tr></thead>
          <tbody>
            {kq.muc.map((n) => (
              <tr key={n.id}>
                <td>
                  <strong>{n.tieu_de}</strong>
                  {n.trang_thai === 'tra_lai' && n.ly_do && <p className="ly-do">Lý do trả lại: {n.ly_do}</p>}
                </td>
                <td>{TEN_LOAI[n.loai]}</td>
                <td>{tenAp(n)}</td>
                <td><NhanTrangThai tt={n.trang_thai} /></td>
                <td>{ngayGio(n.ngay_sua)}</td>
                <td className="o-nut">
                  {duocSua(n) && <button type="button" className="nut nho phu-nut" onClick={() => setSua(n)}>Sửa<span className="an"> {n.tieu_de}</span></button>}
                  {['nhap', 'tra_lai', 'go'].includes(n.trang_thai) && (
                    <button type="button" className="nut nho chinh" onClick={() => lam(() => api.guiDuyet(n.id), `Đã gửi duyệt: ${n.tieu_de}`)}>Gửi duyệt<span className="an"> {n.tieu_de}</span></button>
                  )}
                  {duyet && n.trang_thai === 'da_duyet' && (
                    <button type="button" className="nut nho nguy-hiem-vien" onClick={() => { setGo(n); setLyDoGo(''); setLoiGo(''); }}>Gỡ<span className="an"> {n.tieu_de}</span></button>
                  )}
                  {n.trang_thai === 'nhap' && (
                    <button type="button" className="nut nho nguy-hiem-vien" onClick={() => setXoa(n)}>Xóa<span className="an"> {n.tieu_de}</span></button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {soTrang > 1 && (
        <nav className="phan-trang" aria-label="Phân trang">
          <button type="button" className="nut phu-nut" disabled={trang <= 1} onClick={() => setTrang(trang - 1)}>Trang trước</button>
          <span>Trang {trang}/{soTrang}</span>
          <button type="button" className="nut phu-nut" disabled={trang >= soTrang} onClick={() => setTrang(trang + 1)}>Trang sau</button>
        </nav>
      )}

      <HopThoai mo={sua !== null} tieuDe={sua === 'moi' ? 'Tạo nội dung' : 'Sửa nội dung'} onDong={() => setSua(null)}>
        {sua !== null && (
          <BieuMau cu={sua === 'moi' ? null : sua} dsAp={dsAp} onHuy={() => setSua(null)}
            onXong={(n) => { setSua(null); setThongBao(`Đã lưu: ${n.tieu_de}`); void tai(); }} />
        )}
      </HopThoai>

      <HopThoai mo={!!xoa} tieuDe="Xóa bản nháp?" canhBao onDong={() => setXoa(null)}>
        {xoa && (
          <>
            <p>Bản nháp <strong>{xoa.tieu_de}</strong> sẽ bị xóa hẳn và không khôi phục được.</p>
            <div className="hang-nut">
              <button type="button" className="nut phu-nut" onClick={() => setXoa(null)}>Hủy</button>
              <button type="button" className="nut nguy-hiem" onClick={() => { const n = xoa; setXoa(null); void lam(() => api.xoa(n.id), `Đã xóa: ${n.tieu_de}`); }}>Xóa</button>
            </div>
          </>
        )}
      </HopThoai>

      <HopThoai mo={!!go} tieuDe="Gỡ nội dung đang đăng?" canhBao onDong={() => setGo(null)}>
        {go && (
          <form noValidate onSubmit={(e) => {
            e.preventDefault();
            if (lyDoGo.trim().length < 5) { setLoiGo('Nhập lý do gỡ, tối thiểu 5 ký tự.'); return; }
            const n = go; setGo(null); void lam(() => api.go(n.id, lyDoGo.trim()), `Đã gỡ: ${n.tieu_de}`);
          }}>
            <p><strong>{go.tieu_de}</strong> sẽ không còn hiện trên màn hình các ấp và trên điện thoại. Có thể sửa và gửi duyệt lại sau.</p>
            <label htmlFor="ly-do-go">Lý do gỡ <span aria-hidden="true">*</span></label>
            <textarea id="ly-do-go" rows={3} value={lyDoGo} onChange={(e) => setLyDoGo(e.target.value)}
              aria-invalid={!!loiGo} aria-describedby={loiGo ? 'loi-go' : undefined} />
            {loiGo && <p id="loi-go" className="loi-o" role="alert">{loiGo}</p>}
            <div className="hang-nut">
              <button type="button" className="nut phu-nut" onClick={() => setGo(null)}>Hủy</button>
              <button type="submit" className="nut nguy-hiem">Gỡ</button>
            </div>
          </form>
        )}
      </HopThoai>
    </section>
  );
}
