import { useCallback, useEffect, useState } from 'react';
import { TG } from './CauHinhContext';
import { useUngDung } from './ApContext';
import { BieuTuong, type TenBieuTuong } from './BieuTuong';
import { HopThoai } from './HopThoai';
import { BaoLoi, DangTai, DauTrang, NhanMau, Rong, Sao, ThongBao } from './ThanhPhan';
import { XemSach } from './XemSach';
import {
  TEN_KIEU, TEN_LOAI, TEN_LOAI_DIEM, truoc, type Diem, type Kieu, type LoaiDiem, type LoaiNoiDung, type MucCho, type NoiDung,
  type SanPham, type TrangSach,
} from './kieu';

const BT: Record<Kieu, TenBieuTuong> = { noi_dung: 'noiDung', diem: 'diem', san_pham: 'sanPham' };
const tenLoai = (m: MucCho) =>
  m.kieu === 'noi_dung' ? TEN_LOAI[m.loai as LoaiNoiDung] : m.kieu === 'diem' ? TEN_LOAI_DIEM[m.loai as LoaiDiem] : m.loai === 'ocop' ? 'Sản phẩm OCOP' : 'Sản phẩm đặc trưng';

type ChiTiet = { kieu: 'noi_dung'; d: NoiDung; trang: TrangSach[] } | { kieu: 'diem'; d: Diem } | { kieu: 'san_pham'; d: SanPham };

export function HangCho() {
  const { api, toi } = useUngDung();
  const [ds, setDs] = useState<MucCho[] | null>(null);
  const [loc, setLoc] = useState<Kieu | ''>('');
  const [loi, setLoi] = useState('');
  const [tb, setTb] = useState('');
  const [xem, setXem] = useState<{ m: MucCho; ct: ChiTiet | null } | null>(null);
  const [traLai, setTraLai] = useState<MucCho | null>(null);
  const [lyDo, setLyDo] = useState('');
  const [loiLyDo, setLoiLyDo] = useState('');
  const [dangGui, setDangGui] = useState(false);

  const tai = useCallback(async () => {
    setLoi('');
    try { setDs(await api.hangCho()); } catch (e) { setLoi((e as Error).message); setDs([]); }
  }, [api]);
  useEffect(() => { void tai(); }, [tai]);

  const bo = (k: Kieu) => (k === 'noi_dung' ? api.noiDung : k === 'diem' ? api.diem : api.sanPham);
  const tuMinh = (m: MucCho) => m.nguoi_gui === toi.id || m.nguoi_sua_cuoi === toi.id;

  async function moXem(m: MucCho) {
    setXem({ m, ct: null });
    try {
      if (m.kieu === 'noi_dung') {
        const d = await api.noiDung.mot(m.id);
        setXem({ m, ct: { kieu: 'noi_dung', d, trang: d.loai === 'sach' ? await api.trangSach(m.id) : [] } });
      } else if (m.kieu === 'diem') setXem({ m, ct: { kieu: 'diem', d: await api.diem.mot(m.id) } });
      else setXem({ m, ct: { kieu: 'san_pham', d: await api.sanPham.mot(m.id) } });
    } catch (e) { setLoi((e as Error).message); setXem(null); }
  }
  async function duyet(m: MucCho) {
    setDangGui(true); setLoi('');
    try { await bo(m.kieu).duyet(m.id); setTb(`Đã duyệt và đăng: ${m.tieu_de}`); setXem(null); await tai(); }
    catch (e) { setLoi((e as Error).message); } finally { setDangGui(false); }
  }
  async function guiTraLai() {
    if (!traLai) return;
    if (lyDo.trim().length < 5) { setLoiLyDo('Nhập lý do trả lại, tối thiểu 5 ký tự, để người gửi biết cần sửa gì.'); document.getElementById('ly-do')?.focus(); return; }
    setDangGui(true);
    try {
      await bo(traLai.kieu).traLai(traLai.id, lyDo.trim());
      setTb(`Đã trả lại: ${traLai.tieu_de}`); setTraLai(null); setXem(null); setLyDo(''); setLoiLyDo('');
      await tai();
    } catch (e) { setLoiLyDo((e as Error).message); } finally { setDangGui(false); }
  }

  const loc1 = ds?.filter((m) => !loc || m.kieu === loc) ?? [];
  const dem = (k: Kieu) => ds?.filter((m) => m.kieu === k).length ?? 0;
  const NutDuyet = ({ m, nhan }: { m: MucCho; nhan: string }) => (
    <button type="button" className="nut chinh" disabled={dangGui} aria-disabled={tuMinh(m) || undefined}
      aria-describedby={tuMinh(m) ? `tu-duyet-${m.kieu}-${m.id}` : undefined}
      onClick={() => { if (!tuMinh(m)) void duyet(m); }}><BieuTuong ten="duyet" /> {nhan}</button>
  );

  return (
    <section aria-labelledby="tieu-de-trang">
      <DauTrang tieuDe="Hàng chờ duyệt" moTa={`Nội dung, điểm bản đồ và sản phẩm do các ${TG.coSo} gửi lên. Mục chờ lâu nhất hiện trước.`} />
      <div className="nhom-chip" role="group" aria-label="Lọc theo loại">
        <button type="button" className="chip" aria-pressed={loc === ''} onClick={() => setLoc('')}>Tất cả <span className="dem-nho">{ds?.length ?? 0}</span></button>
        {(['noi_dung', 'diem', 'san_pham'] as Kieu[]).map((k) => (
          <button key={k} type="button" className="chip" aria-pressed={loc === k} onClick={() => setLoc(k)}>
            <BieuTuong ten={BT[k]} co={16} /> {TEN_KIEU[k]} <span className="dem-nho">{dem(k)}</span>
          </button>
        ))}
      </div>
      <ThongBao tb={tb} />
      <BaoLoi loi={loi} />
      {ds === null && <DangTai />}
      {ds && loc1.length === 0 && !loi && <Rong tieuDe="Không còn mục nào chờ duyệt." moTa={`Dữ liệu các ${TG.coSo} gửi lên sẽ xuất hiện ở đây.`} />}
      <ul className="the-ds">
        {loc1.map((m) => (
          <li key={`${m.kieu}-${m.id}`} className="the muc-cho">
            <span className="muc-cho-bt" aria-hidden="true"><BieuTuong ten={BT[m.kieu]} co={22} /></span>
            <div className="the-noi-dung">
              <p className="phu nho-chu">{tenLoai(m)} · {m.ap_ten ?? `Toàn ${TG.capTren}`} · gửi {truoc(m.ngay_sua)}</p>
              <h2 className="the-tieu-de">{m.tieu_de} {m.du_lieu_mau && <NhanMau />}</h2>
              {m.tom_tat && <p className="tom-tat">{m.tom_tat}</p>}
              <p className="phu nho-chu">Người gửi: {m.nguoi_gui_ten || m.nguoi_gui}</p>
              {tuMinh(m) && <p id={`tu-duyet-${m.kieu}-${m.id}`} className="phu nho-chu">Anh/chị đã tạo hoặc sửa mục này nên cần người duyệt khác.</p>}
            </div>
            <div className="the-nut">
              <button type="button" className="nut phu-nut" onClick={() => void moXem(m)}><BieuTuong ten="xem" /> Xem</button>
              <button type="button" className="nut nguy-hiem-vien" onClick={() => { setTraLai(m); setLyDo(''); setLoiLyDo(''); }}><BieuTuong ten="traLai" /> Trả lại</button>
              <NutDuyet m={m} nhan="Duyệt" />
            </div>
          </li>
        ))}
      </ul>

      <HopThoai mo={!!xem && !traLai} rong tieuDe={xem?.m.tieu_de ?? ''} onDong={() => setXem(null)}>
        {xem && (
          <>
            <p className="phu">{tenLoai(xem.m)} · {xem.m.ap_ten ?? `Toàn ${TG.capTren}`} · {xem.m.nguoi_gui_ten}</p>
            {!xem.ct && <DangTai />}
            {xem.ct?.kieu === 'noi_dung' && (
              xem.ct.d.loai === 'sach' ? (xem.ct.trang.length ? <XemSach sach={xem.ct.d} trang={xem.ct.trang} nhanDong="Đóng" onDong={() => setXem(null)} /> : <p className="canh-bao-chu">Sách chưa có trang nào.</p>) : (
                <>
                  {xem.ct.d.tom_tat && <p><strong>{xem.ct.d.tom_tat}</strong></p>}
                  <div className="than-bai">{xem.ct.d.than_bai || <em>Chưa có thân bài.</em>}</div>
                </>
              )
            )}
            {xem.ct?.kieu === 'diem' && (
              <dl className="ds-thong-tin">
                <dt>Lớp bản đồ</dt><dd>{TEN_LOAI_DIEM[xem.ct.d.loai]}</dd>
                <dt>Vị trí</dt><dd><a href={`https://www.openstreetmap.org/?mlat=${xem.ct.d.vi_do}&mlon=${xem.ct.d.kinh_do}#map=17/${xem.ct.d.vi_do}/${xem.ct.d.kinh_do}`} target="_blank" rel="noopener noreferrer">{xem.ct.d.vi_do}, {xem.ct.d.kinh_do} <BieuTuong ten="ngoai" co={14} /><span className="an"> (mở thẻ mới)</span></a></dd>
                <dt>Mô tả</dt><dd>{xem.ct.d.mo_ta || '—'}</dd>
                <dt>Giờ mở cửa</dt><dd>{xem.ct.d.gio_mo_cua || '—'}</dd>
                <dt>Liên hệ</dt><dd>{xem.ct.d.lien_he || '—'} {xem.ct.d.lien_he && (xem.ct.d.cong_khai_lien_he ? '(được công khai)' : '(không công khai)')}</dd>
              </dl>
            )}
            {xem.ct?.kieu === 'san_pham' && (
              <dl className="ds-thong-tin">
                <dt>Chủ thể</dt><dd>{xem.ct.d.chu_the}</dd>
                <dt>OCOP</dt><dd><Sao n={xem.ct.d.hang_sao} />{xem.ct.d.nam_cong_nhan ? ` · năm ${xem.ct.d.nam_cong_nhan}` : ''}</dd>
                <dt>Mùa vụ</dt><dd>{xem.ct.d.mua_vu || '—'}</dd>
                <dt>Mô tả</dt><dd>{xem.ct.d.mo_ta || '—'}</dd>
              </dl>
            )}
            {xem.ct && 'nguon' in xem.ct.d && <p className="nguon"><strong>Nguồn:</strong> {xem.ct.d.nguon || 'Chưa ghi nguồn'}</p>}
            <div className="hang-nut">
              <button type="button" className="nut phu-nut" onClick={() => setXem(null)}>Đóng</button>
              <button type="button" className="nut nguy-hiem-vien" onClick={() => { setTraLai(xem.m); setLyDo(''); setLoiLyDo(''); }}><BieuTuong ten="traLai" /> Trả lại</button>
              <NutDuyet m={xem.m} nhan="Duyệt và đăng" />
            </div>
          </>
        )}
      </HopThoai>

      <HopThoai mo={!!traLai} tieuDe="Trả lại để sửa" onDong={() => setTraLai(null)}>
        {traLai && (
          <form onSubmit={(e) => { e.preventDefault(); void guiTraLai(); }} noValidate>
            <p><strong>{traLai.tieu_de}</strong> sẽ được trả về người gửi kèm lý do dưới đây.</p>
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
