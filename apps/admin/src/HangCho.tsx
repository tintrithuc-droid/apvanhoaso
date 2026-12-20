import { useCallback, useEffect, useState } from 'react';
import { useUngDung } from './ApContext';
import { HopThoai } from './HopThoai';
import { TEN_LOAI, ngayGio, type NoiDung } from './kieu';

export function HangCho() {
  const { api, toi } = useUngDung();
  const [ds, setDs] = useState<NoiDung[] | null>(null);
  const [loi, setLoi] = useState('');
  const [thongBao, setThongBao] = useState('');
  const [dangXem, setDangXem] = useState<NoiDung | null>(null);
  const [traLai, setTraLai] = useState<NoiDung | null>(null);
  const [lyDo, setLyDo] = useState('');
  const [loiLyDo, setLoiLyDo] = useState('');
  const [dangGui, setDangGui] = useState(false);
  const tuMinh = (n: NoiDung) => n.nguoi_gui === toi.id || n.nguoi_sua_cuoi === toi.id;

  const tai = useCallback(async () => {
    setLoi('');
    try { setDs(await api.hangCho()); } catch (e) { setLoi((e as Error).message); setDs([]); }
  }, [api]);
  useEffect(() => { void tai(); }, [tai]);

  async function duyet(n: NoiDung) {
    setDangGui(true);
    try {
      await api.duyet(n.id);
      setThongBao(`Đã duyệt và đăng: ${n.tieu_de}`);
      setDangXem(null);
      await tai();
    } catch (e) { setLoi((e as Error).message); } finally { setDangGui(false); }
  }

  async function guiTraLai() {
    if (!traLai) return;
    if (lyDo.trim().length < 5) { setLoiLyDo('Nhập lý do trả lại, tối thiểu 5 ký tự, để người gửi biết cần sửa gì.'); return; }
    setDangGui(true);
    try {
      await api.traLai(traLai.id, lyDo.trim());
      setThongBao(`Đã trả lại: ${traLai.tieu_de}`);
      setTraLai(null); setDangXem(null); setLyDo(''); setLoiLyDo('');
      await tai();
    } catch (e) { setLoiLyDo((e as Error).message); } finally { setDangGui(false); }
  }

  return (
    <section aria-labelledby="tieu-de-hang-cho">
      <div className="dau-muc">
        <h1 id="tieu-de-hang-cho">Hàng chờ duyệt</h1>
        {ds && <span className="dem">{ds.length} nội dung</span>}
      </div>
      <p role="status" className="thong-bao">{thongBao}</p>
      {loi && <p role="alert" className="bao-loi">{loi}</p>}
      {ds === null && <p className="dang-tai">Đang tải…</p>}
      {ds?.length === 0 && !loi && (
        <div className="trong"><p><strong>Không còn nội dung chờ duyệt.</strong></p><p>Nội dung các ấp gửi lên sẽ xuất hiện ở đây.</p></div>
      )}
      <ul className="the-ds">
        {ds?.map((n) => (
          <li key={n.id} className="the">
            <div className="the-noi-dung">
              <p className="phu">{TEN_LOAI[n.loai]} · {n.ap_ma ? `Ấp ${n.ap_ma}` : 'Toàn xã'} · gửi {ngayGio(n.ngay_sua)}</p>
              <h2 className="the-tieu-de">{n.tieu_de}</h2>
              <p className="phu">Người gửi: {n.nguoi_gui_ten || n.nguoi_gui}</p>
              {tuMinh(n) && <p id={`tu-duyet-${n.id}`} className="phu">Anh/chị đã tạo hoặc sửa nội dung này nên cần người duyệt khác.</p>}
            </div>
            <div className="the-nut">
              <button type="button" className="nut phu-nut" onClick={() => setDangXem(n)}>Xem</button>
              <button type="button" className="nut chinh" disabled={dangGui} aria-disabled={tuMinh(n) || undefined}
                aria-describedby={tuMinh(n) ? `tu-duyet-${n.id}` : undefined}
                onClick={() => { if (!tuMinh(n)) void duyet(n); }}>Duyệt</button>
              <button type="button" className="nut nguy-hiem-vien" onClick={() => { setTraLai(n); setLyDo(''); setLoiLyDo(''); }}>Trả lại</button>
            </div>
          </li>
        ))}
      </ul>

      <HopThoai mo={!!dangXem && !traLai} tieuDe={dangXem?.tieu_de ?? ''} onDong={() => setDangXem(null)}>
        {dangXem && (
          <>
            <p className="phu">{TEN_LOAI[dangXem.loai]} · {dangXem.ap_ma ? `Ấp ${dangXem.ap_ma}` : 'Toàn xã'}{dangXem.ai_ho_tro ? ' · Có AI hỗ trợ biên tập' : ''}</p>
            {dangXem.tom_tat && <p><strong>{dangXem.tom_tat}</strong></p>}
            <div className="than-bai">{dangXem.than_bai || <em>Chưa có thân bài.</em>}</div>
            <div className="hang-nut">
              <button type="button" className="nut phu-nut" onClick={() => setDangXem(null)}>Đóng</button>
              <button type="button" className="nut nguy-hiem-vien" onClick={() => setTraLai(dangXem)}>Trả lại</button>
              <button type="button" className="nut chinh" disabled={dangGui} aria-disabled={tuMinh(dangXem) || undefined}
                onClick={() => { if (!tuMinh(dangXem)) void duyet(dangXem); }}>Duyệt và đăng</button>
            </div>
          </>
        )}
      </HopThoai>

      <HopThoai mo={!!traLai} tieuDe="Trả lại nội dung" onDong={() => setTraLai(null)}>
        {traLai && (
          <form onSubmit={(e) => { e.preventDefault(); void guiTraLai(); }} noValidate>
            <p>Nội dung <strong>{traLai.tieu_de}</strong> sẽ được trả về người gửi kèm lý do dưới đây.</p>
            <label htmlFor="ly-do">Lý do trả lại <span aria-hidden="true">*</span></label>
            <textarea id="ly-do" rows={4} value={lyDo} onChange={(e) => setLyDo(e.target.value)} required
              aria-invalid={!!loiLyDo} aria-describedby={loiLyDo ? 'loi-ly-do' : undefined} />
            {loiLyDo && <p id="loi-ly-do" className="loi-o" role="alert">{loiLyDo}</p>}
            <div className="hang-nut">
              <button type="button" className="nut phu-nut" onClick={() => setTraLai(null)}>Hủy</button>
              <button type="submit" className="nut nguy-hiem" disabled={dangGui}>Trả lại</button>
            </div>
          </form>
        )}
      </HopThoai>
    </section>
  );
}
