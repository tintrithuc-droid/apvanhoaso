import { useState } from 'react';
import { useUngDung } from './ApContext';
import { TEN_LOAI, laNguoiDuyet, type Ap, type LoaiNoiDung, type NoiDung, type NoiDungVao } from './kieu';

const sangLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
const sangIso = (v: string) => (v ? new Date(v).toISOString() : null);

/** Biểu mẫu tạo/sửa nội dung; kiểm tra ngay dưới từng ô. */
export function BieuMau(p: { cu: NoiDung | null; dsAp: Ap[]; onXong: (n: NoiDung) => void; onHuy: () => void }) {
  const { api, toi } = useUngDung();
  const duyet = laNguoiDuyet(toi);
  const [loai, setLoai] = useState<LoaiNoiDung>(p.cu?.loai ?? 'tin');
  const [tieuDe, setTieuDe] = useState(p.cu?.tieu_de ?? '');
  const [tomTat, setTomTat] = useState(p.cu?.tom_tat ?? '');
  const [thanBai, setThanBai] = useState(p.cu?.than_bai ?? '');
  const [apId, setApId] = useState<string>(String(p.cu ? p.cu.ap_id ?? '' : duyet ? '' : toi.ap_id ?? ''));
  const [lichDang, setLichDang] = useState(sangLocal(p.cu?.lich_dang ?? null));
  const [lichGo, setLichGo] = useState(sangLocal(p.cu?.lich_go ?? null));
  const [aiHoTro, setAiHoTro] = useState(p.cu?.ai_ho_tro ?? false);
  const [loi, setLoi] = useState<Record<string, string>>({});
  const [dangLuu, setDangLuu] = useState(false);

  async function luu(e: React.FormEvent) {
    e.preventDefault();
    const l: Record<string, string> = {};
    if (tieuDe.trim().length < 3) l.tieuDe = 'Tiêu đề cần ít nhất 3 ký tự.';
    if (tieuDe.length > 200) l.tieuDe = 'Tiêu đề tối đa 200 ký tự.';
    if (tomTat.length > 500) l.tomTat = 'Tóm tắt tối đa 500 ký tự.';
    if (lichDang && lichGo && new Date(lichGo) <= new Date(lichDang)) l.lichGo = 'Thời điểm gỡ phải sau thời điểm đăng.';
    setLoi(l);
    const dau = Object.keys(l)[0];
    if (dau) {
      // Đưa tiêu điểm tới ô lỗi đầu tiên để người dùng bàn phím, trình đọc màn hình biết ngay.
      const ma: Record<string, string> = { tieuDe: 'bm-tieu-de', tomTat: 'bm-tom-tat', lichGo: 'bm-lich-go' };
      document.getElementById(ma[dau] ?? '')?.focus();
      return;
    }
    const b: NoiDungVao = {
      loai, tieu_de: tieuDe.trim(), tom_tat: tomTat, than_bai: thanBai,
      ap_id: apId ? Number(apId) : null, lich_dang: sangIso(lichDang), lich_go: sangIso(lichGo),
      ngon_ngu: p.cu?.ngon_ngu ?? 'vi', ai_ho_tro: aiHoTro,
    };
    setDangLuu(true);
    try {
      p.onXong(p.cu ? await api.sua(p.cu.id, b) : await api.tao(b));
    } catch (er) {
      setLoi({ chung: (er as Error).message });
    } finally { setDangLuu(false); }
  }

  const moTa = (k: string) => (loi[k] ? { 'aria-invalid': true, 'aria-describedby': `loi-${k}` } : {});
  const baoLoi = (k: string) => loi[k] && <p id={`loi-${k}`} className="loi-o" role="alert">{loi[k]}</p>;

  return (
    <form onSubmit={luu} noValidate className="bieu-mau">
      {loi.chung && <p role="alert" className="bao-loi">{loi.chung}</p>}
      <div className="hai-cot">
        <div>
          <label htmlFor="bm-loai">Loại nội dung</label>
          <select id="bm-loai" value={loai} onChange={(e) => setLoai(e.target.value as LoaiNoiDung)}>
            {Object.entries(TEN_LOAI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="bm-ap">Phạm vi</label>
          <select id="bm-ap" value={apId} onChange={(e) => setApId(e.target.value)} disabled={!duyet}>
            {duyet && <option value="">Toàn xã</option>}
            {p.dsAp.filter((a) => duyet || a.id === toi.ap_id).map((a) => <option key={a.id} value={a.id}>{a.ten}</option>)}
          </select>
        </div>
      </div>
      <label htmlFor="bm-tieu-de">Tiêu đề <span aria-hidden="true">*</span></label>
      <input id="bm-tieu-de" value={tieuDe} onChange={(e) => setTieuDe(e.target.value)} required maxLength={200} {...moTa('tieuDe')} />
      {baoLoi('tieuDe')}
      <label htmlFor="bm-tom-tat">Tóm tắt</label>
      <textarea id="bm-tom-tat" rows={2} value={tomTat} onChange={(e) => setTomTat(e.target.value)} maxLength={500} {...moTa('tomTat')} />
      {baoLoi('tomTat')}
      <label htmlFor="bm-than-bai">Thân bài</label>
      <textarea id="bm-than-bai" rows={8} value={thanBai} onChange={(e) => setThanBai(e.target.value)} />
      <div className="hai-cot">
        <div>
          <label htmlFor="bm-lich-dang">Hẹn giờ đăng (không bắt buộc)</label>
          <input id="bm-lich-dang" type="datetime-local" value={lichDang} onChange={(e) => setLichDang(e.target.value)} />
        </div>
        <div>
          <label htmlFor="bm-lich-go">Hẹn giờ gỡ (không bắt buộc)</label>
          <input id="bm-lich-go" type="datetime-local" value={lichGo} onChange={(e) => setLichGo(e.target.value)} {...moTa('lichGo')} />
          {baoLoi('lichGo')}
        </div>
      </div>
      <label className="o-chon"><input type="checkbox" checked={aiHoTro} onChange={(e) => setAiHoTro(e.target.checked)} /> Nội dung có dùng AI hỗ trợ biên tập (sẽ gắn nhãn khi đăng)</label>
      <div className="hang-nut">
        <button type="button" className="nut phu-nut" onClick={p.onHuy}>Hủy</button>
        <button type="submit" className="nut chinh" disabled={dangLuu}>{dangLuu ? 'Đang lưu…' : p.cu ? 'Lưu thay đổi' : 'Lưu bản nháp'}</button>
      </div>
    </form>
  );
}
