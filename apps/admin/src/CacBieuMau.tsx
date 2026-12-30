import { useEffect, useState } from 'react';
import { TG } from './CauHinhContext';
import { useUngDung } from './ApContext';
import { NutBieuMau, O, sangIso, sangLocal, useBieuMau } from './BieuMau';
import { BieuTuong } from './BieuTuong';
import { ChonAnh, thuNhoAnh } from './ChonAnh';
import {
  TEN_LOAI, TEN_LOAI_DIEM, laNguoiDuyet, type AnhDiem, type Ap, type Diem, type KetQuaThuDuong, type LoaiDiem, type LoaiNoiDung, type LoiXeLan,
  type KeSach, type NoiDung, type SanPham,
} from './kieu';

const THU_TUAN = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];
const TOI_DA_ANH_THEM = 9;

/** Ảnh thêm của điểm: tải lên, chú thích, tác giả, đổi thứ tự, bỏ. Ảnh đại diện luôn hiện đầu tiên. */
function DsAnhThem(p: { ds: AnhDiem[]; doi: (ds: AnhDiem[]) => void }) {
  const { api } = useUngDung();
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  async function them(tep: FileList | null) {
    if (!tep?.length) return;
    setLoi(''); setDang(true);
    const moi: AnhDiem[] = [];
    try {
      for (const f of [...tep].slice(0, TOI_DA_ANH_THEM - p.ds.length)) {
        const kq = await api.taiAnh(await thuNhoAnh(f));
        moi.push({ anh: kq.duong_dan, chu_thich: '', tac_gia: '' });
      }
    } catch (e) { setLoi((e as Error).message); }
    finally { setDang(false); if (moi.length) p.doi([...p.ds, ...moi]); }
  }
  const sua = (k: number, x: Partial<AnhDiem>) => p.doi(p.ds.map((a, i) => (i === k ? { ...a, ...x } : a)));
  const doiCho = (k: number, d: number) => { const ds = [...p.ds]; [ds[k], ds[k + d]] = [ds[k + d]!, ds[k]!]; p.doi(ds); };
  return (
    <div className="o">
      <span className="nhan-o">Ảnh thêm ({p.ds.length}/{TOI_DA_ANH_THEM})</span>
      <p className="goi-y">Người dân vuốt ngang để xem. Ghi chú thích ngắn (ảnh chụp gì) và tác giả ảnh nếu không phải cán bộ chụp.</p>
      {p.ds.length > 0 && (
        <ol className="ds-anh-them">
          {p.ds.map((a, k) => (
            <li key={a.anh}>
              <img src={a.anh} alt={a.chu_thich || `Ảnh thêm ${k + 1}`} className="anh-xem-truoc" />
              <div className="ds-anh-them-o">
                <label>Chú thích ảnh {k + 1}<input value={a.chu_thich ?? ''} maxLength={300} onChange={(e) => sua(k, { chu_thich: e.target.value })} /></label>
                <label>Tác giả<input value={a.tac_gia ?? ''} maxLength={200} onChange={(e) => sua(k, { tac_gia: e.target.value })} /></label>
              </div>
              <div className="hang-nut">
                <button type="button" className="nut nho phu-nut" disabled={k === 0} onClick={() => doiCho(k, -1)} aria-label={`Đưa ảnh ${k + 1} lên trước`}>↑</button>
                <button type="button" className="nut nho phu-nut" disabled={k === p.ds.length - 1} onClick={() => doiCho(k, 1)} aria-label={`Đưa ảnh ${k + 1} ra sau`}>↓</button>
                <button type="button" className="nut nho phu-nut" onClick={() => p.doi(p.ds.filter((_, i) => i !== k))}>Bỏ ảnh {k + 1}</button>
              </div>
            </li>
          ))}
        </ol>
      )}
      {p.ds.length < TOI_DA_ANH_THEM && (
        <label className="nut nho phu-nut nut-tep">
          {dang ? 'Đang tải ảnh…' : 'Thêm ảnh'}
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="an" disabled={dang} onChange={(e) => { void them(e.target.files); e.target.value = ''; }} />
        </label>
      )}
      {dang && <p className="an" role="status">Đang tải ảnh lên</p>}
      {loi && <p className="loi-o" role="alert">{loi}</p>}
    </div>
  );
}

const phut = (g: number) => { const p = Math.max(1, Math.round(g)); return p < 60 ? `${p} phút` : `${Math.floor(p / 60)} giờ ${p % 60} phút`; };
const km = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);

/** Thử đường đi từ nhà văn hóa đến tọa độ đang nhập: kiểm tra vị trí đặt đúng chỗ và gợi ý viết "Đường vào". */
function ThuChiDuong(p: { apId: string; vi: number; kinh: number; hopLe: boolean }) {
  const { api } = useUngDung();
  const [kieu, setKieu] = useState<'xe_may' | 'di_bo'>('xe_may');
  const [kq, setKq] = useState<KetQuaThuDuong | null>(null);
  const [loi, setLoi] = useState('');
  const [dang, setDang] = useState(false);
  async function thu() {
    setLoi(''); setKq(null);
    if (!p.apId) { setLoi(`Chọn ${TG.coSo} để thử đường đi từ nhà văn hóa ${TG.coSo} đó.`); return; }
    if (!p.hopLe) { setLoi('Nhập vĩ độ, kinh độ hợp lệ trước.'); return; }
    setDang(true);
    try { setKq(await api.thuChiDuong({ ap_id: Number(p.apId), vi_do: p.vi, kinh_do: p.kinh, kieu })); }
    catch (e) {
      const m = (e as { ma?: string }).ma;
      setLoi(m === 'chua_co_toa_do' ? `Hồ sơ ${TG.coSo} chưa có tọa độ nhà văn hóa. Nhập ở mục Hồ sơ ${TG.coSo} rồi thử lại.` : (e as Error).message);
    } finally { setDang(false); }
  }
  return (
    <div className="thu-duong">
      <div className="hang-nut">
        <select aria-label="Cách đi" value={kieu} onChange={(e) => setKieu(e.target.value as 'xe_may' | 'di_bo')}>
          <option value="xe_may">Xe máy</option><option value="di_bo">Đi bộ</option>
        </select>
        <button type="button" className="nut nho phu-nut" onClick={() => void thu()} disabled={dang}>{dang ? 'Đang tìm đường…' : `Thử chỉ đường từ nhà văn hóa`}</button>
      </div>
      {loi && <p className="loi-o" role="alert">{loi}</p>}
      {kq && (
        <div className="khung-goi-y" role="status">
          <p><strong>{phut(kq.thoi_gian_giay / 60)}</strong> {kieu === 'xe_may' ? 'xe máy' : 'đi bộ'} · {km(kq.quang_duong_m)}
            {kq.nguon === 'duong_thang' && ' (đường chim bay: máy chủ chưa có dữ liệu đường sá hoặc không tìm được đường; người dân sẽ được gợi ý mở Google Maps)'}</p>
          {kq.buoc.length > 0 && <ol className="nho-chu">{kq.buoc.map((b, k) => <li key={k}>{b.chi_dan}{b.quang_duong_m && b.loai !== 'den_noi' ? ` (${km(b.quang_duong_m)})` : ''}</li>)}</ol>}
          <p className="goi-y">Nếu đoạn cuối chưa đúng (hẻm nhỏ, cầu khỉ, cổng sau…), ghi rõ ở ô Đường vào bên trên.</p>
        </div>
      )}
    </div>
  );
}

/** Chọn phạm vi: cấp xã chọn được "Toàn xã" hoặc bất kỳ ấp; cán bộ ấp cố định ấp của mình. */
function ChonAp(p: { id: string; giaTri: string; doi: (v: string) => void; dsAp: Ap[]; choToanXa?: boolean }) {
  const { toi } = useUngDung();
  const xa = laNguoiDuyet(toi);
  return (
    <select id={`bm-${p.id}`} value={p.giaTri} onChange={(e) => p.doi(e.target.value)} disabled={!xa}>
      {xa && p.choToanXa !== false && <option value="">Toàn {TG.capTren} (hiện ở tất cả các {TG.coSo})</option>}
      {p.dsAp.filter((a) => xa || a.id === toi.ap_id).map((a) => <option key={a.id} value={a.id}>{a.ten}</option>)}
    </select>
  );
}
function useDsAp() {
  const { api } = useUngDung();
  const [ds, setDs] = useState<Ap[]>([]);
  useEffect(() => { api.dsAp().then(setDs).catch(() => setDs([])); }, [api]);
  return ds;
}
const apMacDinh = (cu: { ap_id: number | null } | null, xa: boolean, apToi: number | null) =>
  String(cu ? cu.ap_id ?? '' : xa ? '' : apToi ?? '');

export function BieuMauNoiDung(p: { cu: NoiDung | null; laSach?: boolean; onXong: (n: NoiDung) => void; onHuy: () => void }) {
  const { api, toi } = useUngDung();
  const dsAp = useDsAp();
  const { kiem, luu, dangLuu, aria, baoLoi, loi } = useBieuMau();
  const [loai, setLoai] = useState<LoaiNoiDung>(p.cu?.loai ?? (p.laSach ? 'sach' : 'tin'));
  const [tieuDe, setTieuDe] = useState(p.cu?.tieu_de ?? '');
  const [tomTat, setTomTat] = useState(p.cu?.tom_tat ?? '');
  const [thanBai, setThanBai] = useState(p.cu?.than_bai ?? '');
  const [apId, setApId] = useState(apMacDinh(p.cu, laNguoiDuyet(toi), toi.ap_id));
  const [lichDang, setLichDang] = useState(sangLocal(p.cu?.lich_dang ?? null));
  const [lichGo, setLichGo] = useState(sangLocal(p.cu?.lich_go ?? null));
  const [aiHoTro, setAiHoTro] = useState(p.cu?.ai_ho_tro ?? false);
  const [nguon, setNguon] = useState(p.cu?.nguon ?? '');
  const [anhBia, setAnhBia] = useState<string | null>(p.cu?.anh_bia ?? null);
  const [batDau, setBatDau] = useState(sangLocal(p.cu?.bat_dau ?? null));
  const [ketThuc, setKetThuc] = useState(sangLocal(p.cu?.ket_thuc ?? null));
  const [diaDiem, setDiaDiem] = useState(p.cu?.dia_diem ?? '');
  const [keId, setKeId] = useState(p.cu?.ke_id ? String(p.cu.ke_id) : '');
  const [tacGia, setTacGia] = useState(p.cu?.tac_gia ?? '');
  const [dsKe, setDsKe] = useState<KeSach[] | null>(null);
  const laSuKien = loai === 'su_kien';
  useEffect(() => {
    if (loai !== 'sach') return;
    let con = true;
    api.keSach().then((k) => { if (con) setDsKe(k); }).catch(() => { if (con) setDsKe([]); });
    return () => { con = false; };
  }, [api, loai]);

  function gui(e: React.FormEvent) {
    e.preventDefault();
    const l: Record<string, string> = {};
    if (tieuDe.trim().length < 3) l.tieuDe = 'Tiêu đề cần ít nhất 3 ký tự.';
    if (laSuKien && !batDau) l.batDau = 'Sự kiện cần có thời gian bắt đầu.';
    if (laSuKien && batDau && ketThuc && new Date(ketThuc) < new Date(batDau)) l.ketThuc = 'Thời gian kết thúc phải sau thời gian bắt đầu.';
    if (tomTat.length > 500) l.tomTat = 'Tóm tắt tối đa 500 ký tự.';
    if (lichDang && lichGo && new Date(lichGo) <= new Date(lichDang)) l.lichGo = 'Thời điểm gỡ phải sau thời điểm đăng.';
    if (!kiem(l)) return;
    void luu(async () => {
      const b = {
        loai, tieu_de: tieuDe.trim(), tom_tat: tomTat, than_bai: thanBai, ap_id: apId ? Number(apId) : null,
        lich_dang: sangIso(lichDang), lich_go: sangIso(lichGo), ngon_ngu: p.cu?.ngon_ngu ?? 'vi', ai_ho_tro: aiHoTro,
        anh_bia: anhBia, nguon,
        bat_dau: laSuKien ? sangIso(batDau) : null, ket_thuc: laSuKien ? sangIso(ketThuc) : null, dia_diem: laSuKien ? diaDiem.trim() : '',
        ke_id: loai === 'sach' && keId ? Number(keId) : null, tac_gia: loai === 'sach' ? tacGia.trim() : '',
      };
      p.onXong(p.cu ? await api.noiDung.sua(p.cu.id, b) : await api.noiDung.tao(b));
    });
  }
  const laSach = loai === 'sach';
  return (
    <form onSubmit={gui} noValidate className="bieu-mau">
      {loi.chung && <p role="alert" className="bao-loi">{loi.chung}</p>}
      <fieldset>
        <legend>Thông tin chính</legend>
        <div className="hai-cot">
          <O id="loai" nhan="Loại nội dung">
            <select id="bm-loai" value={loai} onChange={(e) => setLoai(e.target.value as LoaiNoiDung)} disabled={p.laSach || p.cu?.loai === 'sach'}>
              {Object.entries(TEN_LOAI).filter(([k]) => p.laSach || p.cu?.loai === 'sach' || k !== 'sach').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </O>
          <O id="ap" nhan="Phạm vi hiển thị" goiY={`Nội dung của ${TG.coSo} hiện trên màn hình ${TG.coSo} đó; nội dung toàn ${TG.capTren} hiện ở tất cả các ${TG.coSo}.`}>
            <ChonAp id="ap" giaTri={apId} doi={setApId} dsAp={dsAp} />
          </O>
        </div>
        <O id="tieuDe" nhan={laSach ? 'Tên sách' : 'Tiêu đề'} batBuoc baoLoi={baoLoi('tieuDe')}>
          <input id="bm-tieuDe" value={tieuDe} onChange={(e) => setTieuDe(e.target.value)} maxLength={200} {...aria('tieuDe')} />
        </O>
        <O id="tomTat" nhan={laSach ? 'Giới thiệu ngắn' : 'Tóm tắt'} goiY="Hiện ở danh sách và được đọc đầu tiên khi bấm nghe đọc." baoLoi={baoLoi('tomTat')}>
          <textarea id="bm-tomTat" rows={2} value={tomTat} onChange={(e) => setTomTat(e.target.value)} maxLength={500} {...aria('tomTat')} />
          <span className="dem-ky-tu" aria-hidden="true">{tomTat.length}/500</span>
        </O>
        {laSuKien && (
          <div className="hai-cot">
            <O id="batDau" nhan="Bắt đầu" batBuoc baoLoi={baoLoi('batDau')} goiY={`Màn hình hiện ở mục Tuần này ở ${TG.coSo} trong 7 ngày trước sự kiện.`}>
              <input id="bm-batDau" type="datetime-local" value={batDau} onChange={(e) => setBatDau(e.target.value)} {...aria('batDau')} />
            </O>
            <O id="ketThuc" nhan="Kết thúc" baoLoi={baoLoi('ketThuc')} goiY="Để trống: tự ẩn sau giờ bắt đầu 3 tiếng.">
              <input id="bm-ketThuc" type="datetime-local" value={ketThuc} onChange={(e) => setKetThuc(e.target.value)} {...aria('ketThuc')} />
            </O>
          </div>
        )}
        {laSuKien && (
          <O id="diaDiem" nhan="Địa điểm" goiY={`Ví dụ: Nhà văn hóa ${TG.coSo}, Trạm Y tế ${TG.capTren}.`}>
            <input id="bm-diaDiem" value={diaDiem} onChange={(e) => setDiaDiem(e.target.value)} maxLength={300} />
          </O>
        )}
        {!laSach && (
          <O id="thanBai" nhan={laSuKien ? 'Nội dung chi tiết' : 'Thân bài'}>
            <textarea id="bm-thanBai" rows={9} value={thanBai} onChange={(e) => setThanBai(e.target.value)} />
          </O>
        )}
        {laSach && (
          <div className="hai-cot">
            <O id="ke" nhan="Kệ sách" goiY="Sách nằm trên kệ nào trong tủ sách. Sách mới duyệt tự hiện thêm ở kệ Sách mới.">
              <select id="bm-ke" value={keId} onChange={(e) => setKeId(e.target.value)} disabled={dsKe === null}>
                <option value="">{dsKe === null ? 'Đang tải…' : 'Chưa xếp kệ (vào kệ Sách khác)'}</option>
                {(dsKe ?? []).map((k) => <option key={k.id} value={k.id}>{k.ten}</option>)}
                {p.cu?.ke_id && dsKe && !dsKe.some((k) => k.id === p.cu!.ke_id) && <option value={p.cu.ke_id}>(kệ đã xóa)</option>}
              </select>
            </O>
            <O id="tacGia" nhan="Tác giả, đơn vị biên soạn" goiY="Ví dụ: Hội Nông dân xã, Sưu tầm. Bà con tìm được sách theo tên này.">
              <input id="bm-tacGia" value={tacGia} onChange={(e) => setTacGia(e.target.value)} maxLength={200} />
            </O>
          </div>
        )}
        {laSach && <p className="goi-y khung-goi-y"><BieuTuong ten="sach" co={18} /> Lưu thông tin sách trước, sau đó bấm <strong>Soạn trang</strong> ở danh sách để soạn từng trang hoặc tải nguyên cuốn từ tệp PDF.</p>}
      </fieldset>
      <fieldset>
        <legend>Lịch đăng và nguồn</legend>
        <div className="hai-cot">
          <O id="lichDang" nhan="Hẹn giờ đăng" goiY="Để trống: đăng ngay khi được duyệt.">
            <input id="bm-lichDang" type="datetime-local" value={lichDang} onChange={(e) => setLichDang(e.target.value)} />
          </O>
          <O id="lichGo" nhan="Hẹn giờ gỡ" goiY="Để trống: hiển thị đến khi gỡ." baoLoi={baoLoi('lichGo')}>
            <input id="bm-lichGo" type="datetime-local" value={lichGo} onChange={(e) => setLichGo(e.target.value)} {...aria('lichGo')} />
          </O>
        </div>
        <ChonAnh nhan="Ảnh bìa" giaTri={anhBia} onDoi={setAnhBia} goiY="Ảnh ngang rõ nét; hệ thống tự thu nhỏ trước khi tải lên." />
        <O id="nguon" nhan="Nguồn tư liệu" goiY="Ghi tên báo, văn bản, người cung cấp. Giúp người duyệt kiểm chứng.">
          <input id="bm-nguon" value={nguon} onChange={(e) => setNguon(e.target.value)} maxLength={2000} />
        </O>
        <label className="o-chon"><input type="checkbox" checked={aiHoTro} onChange={(e) => setAiHoTro(e.target.checked)} /> Có dùng AI hỗ trợ biên tập (sẽ gắn nhãn khi đăng)</label>
      </fieldset>
      <NutBieuMau dangLuu={dangLuu} onHuy={p.onHuy} nhan={p.cu ? 'Lưu thay đổi' : 'Lưu bản nháp'} />
    </form>
  );
}

export function BieuMauDiem(p: { cu: Diem | null; onXong: (d: Diem) => void; onHuy: () => void }) {
  const { api, toi } = useUngDung();
  const dsAp = useDsAp();
  const { kiem, luu, dangLuu, aria, baoLoi, loi } = useBieuMau();
  const [loai, setLoai] = useState<LoaiDiem>(p.cu?.loai ?? 'diem_van_hoa');
  const [ten, setTen] = useState(p.cu?.ten ?? '');
  const [apId, setApId] = useState(apMacDinh(p.cu, laNguoiDuyet(toi), toi.ap_id));
  const [viDo, setViDo] = useState(p.cu ? String(p.cu.vi_do) : '');
  const [kinhDo, setKinhDo] = useState(p.cu ? String(p.cu.kinh_do) : '');
  const [diaChi, setDiaChi] = useState(p.cu?.dia_chi ?? '');
  const [gio, setGio] = useState(p.cu?.gio_mo_cua ?? '');
  const [moTa, setMoTa] = useState(p.cu?.mo_ta ?? '');
  const [lienHe, setLienHe] = useState(p.cu?.lien_he ?? '');
  const [dongY, setDongY] = useState(p.cu?.cong_khai_lien_he ?? false);
  const [nguon, setNguon] = useState(p.cu?.nguon ?? '');
  const [anhBia, setAnhBia] = useState<string | null>(p.cu?.anh_bia ?? null);
  const [dsAnh, setDsAnh] = useState<AnhDiem[]>(p.cu?.ds_anh ?? []);
  const [noiBat, setNoiBat] = useState(p.cu?.noi_bat ?? '');
  const [phi, setPhi] = useState(p.cu?.phi_tham_quan ?? '');
  const [guiXe, setGuiXe] = useState(p.cu?.gui_xe ?? '');
  const [xeLan, setXeLan] = useState<LoiXeLan>(p.cu?.loi_xe_lan ?? 'chua_ro');
  const [gioNgay, setGioNgay] = useState<string[]>(() => [1, 2, 3, 4, 5, 6, 7].map((t) => p.cu?.gio_theo_ngay?.[String(t)] ?? ''));
  const [duongVao, setDuongVao] = useState(p.cu?.duong_vao ?? '');
  const vi = Number(viDo.replace(',', '.')), kinh = Number(kinhDo.replace(',', '.'));
  const toaDoHopLe = viDo !== '' && kinhDo !== '' && vi >= 8 && vi <= 24 && kinh >= 102 && kinh <= 110;

  function gui(e: React.FormEvent) {
    e.preventDefault();
    const l: Record<string, string> = {};
    if (ten.trim().length < 3) l.ten = 'Tên điểm cần ít nhất 3 ký tự.';
    if (!toaDoHopLe) l.viDo = 'Nhập vĩ độ, kinh độ trong lãnh thổ Việt Nam, ví dụ 9.9310 và 105.8070.';
    if (noiBat.length > 1500) l.noiBat = 'Điểm nổi bật tối đa 1500 ký tự.';
    if (duongVao.length > 1000) l.duongVao = 'Đường vào tối đa 1000 ký tự.';
    if (!kiem(l)) return;
    const gioTheoNgay = Object.fromEntries(gioNgay.map((g, k) => [String(k + 1), g.trim()]).filter(([, g]) => g));
    void luu(async () => {
      const b = {
        loai, ten: ten.trim(), mo_ta: moTa, ap_id: apId ? Number(apId) : null, dia_chi: diaChi, vi_do: vi, kinh_do: kinh,
        gio_mo_cua: gio, lien_he: lienHe, cong_khai_lien_he: dongY, anh_bia: anhBia, nguon,
        ds_anh: dsAnh.filter((a) => a.anh !== anhBia).map((a) => ({ anh: a.anh, chu_thich: a.chu_thich?.trim() ?? '', tac_gia: a.tac_gia?.trim() ?? '' })),
        noi_bat: noiBat, phi_tham_quan: phi.trim(), gui_xe: guiXe.trim(), loi_xe_lan: xeLan,
        gio_theo_ngay: Object.keys(gioTheoNgay).length ? gioTheoNgay : null, duong_vao: duongVao,
      };
      p.onXong(p.cu ? await api.diem.sua(p.cu.id, b) : await api.diem.tao(b));
    });
  }
  return (
    <form onSubmit={gui} noValidate className="bieu-mau">
      {loi.chung && <p role="alert" className="bao-loi">{loi.chung}</p>}
      <fieldset>
        <legend>Thông tin điểm</legend>
        <div className="hai-cot">
          <O id="loai" nhan="Lớp bản đồ">
            <select id="bm-loai" value={loai} onChange={(e) => setLoai(e.target.value as LoaiDiem)}>
              {Object.entries(TEN_LOAI_DIEM).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </O>
          <O id="ap" nhan={`Thuộc ${TG.coSo}`}><ChonAp id="ap" giaTri={apId} doi={setApId} dsAp={dsAp} /></O>
        </div>
        <O id="ten" nhan="Tên điểm" batBuoc baoLoi={baoLoi('ten')}>
          <input id="bm-ten" value={ten} onChange={(e) => setTen(e.target.value)} maxLength={200} {...aria('ten')} />
        </O>
        <O id="noiBat" nhan="Điểm nổi bật" goiY="Mỗi dòng một ý ngắn, 3 đến 5 dòng (ví dụ: Cây bưởi trăm năm tuổi). Hiện ngay dưới tên điểm." baoLoi={baoLoi('noiBat')}>
          <textarea id="bm-noiBat" rows={4} value={noiBat} onChange={(e) => setNoiBat(e.target.value)} maxLength={1500} {...aria('noiBat')} />
        </O>
        <O id="moTa" nhan="Mô tả, giới thiệu">
          <textarea id="bm-moTa" rows={5} value={moTa} onChange={(e) => setMoTa(e.target.value)} />
        </O>
      </fieldset>
      <fieldset>
        <legend>Ảnh</legend>
        <ChonAnh nhan="Ảnh đại diện" giaTri={anhBia} onDoi={setAnhBia} goiY="Ảnh chụp thật tại nơi, hiện đầu tiên; hệ thống tự thu nhỏ trước khi tải lên." />
        <DsAnhThem ds={dsAnh} doi={setDsAnh} />
      </fieldset>
      <fieldset>
        <legend>Vị trí</legend>
        <div className="hai-cot">
          <O id="viDo" nhan="Vĩ độ" batBuoc baoLoi={baoLoi('viDo')}>
            <input id="bm-viDo" inputMode="decimal" value={viDo} onChange={(e) => setViDo(e.target.value)} placeholder="9.931000" {...aria('viDo')} />
          </O>
          <O id="kinhDo" nhan="Kinh độ" batBuoc>
            <input id="bm-kinhDo" inputMode="decimal" value={kinhDo} onChange={(e) => setKinhDo(e.target.value)} placeholder="105.807000" />
          </O>
        </div>
        <p className="goi-y">Mẹo: mở Google Maps hoặc OpenStreetMap tại điểm, nhấn giữ để lấy tọa độ rồi dán vào.
          {toaDoHopLe && <> <a href={`https://www.openstreetmap.org/?mlat=${vi}&mlon=${kinh}#map=18/${vi}/${kinh}`} target="_blank" rel="noopener noreferrer">Kiểm tra vị trí trên bản đồ <BieuTuong ten="ngoai" co={14} /><span className="an"> (mở thẻ mới)</span></a></>}
        </p>
        <O id="diaChi" nhan="Địa chỉ"><input id="bm-diaChi" value={diaChi} onChange={(e) => setDiaChi(e.target.value)} maxLength={300} /></O>
        <O id="duongVao" nhan="Đường vào" goiY="Hướng dẫn đoạn cuối mà bản đồ không có: rẽ vào hẻm nào, mốc dễ thấy, chỗ gửi xe, cổng nào. Hiện cùng đường đi trên điện thoại và màn hình." baoLoi={baoLoi('duongVao')}>
          <textarea id="bm-duongVao" rows={3} value={duongVao} onChange={(e) => setDuongVao(e.target.value)} maxLength={1000} {...aria('duongVao')} />
        </O>
        <ThuChiDuong apId={apId} vi={vi} kinh={kinh} hopLe={toaDoHopLe} />
      </fieldset>
      <fieldset>
        <legend>Thông tin cho khách</legend>
        <div className="o">
          <span className="nhan-o" id="nhan-gio-ngay">Giờ mở cửa từng ngày</span>
          <p className="goi-y">Ghi như 07:00-11:00, 13:30-17:00; hoặc Nghỉ, Theo hẹn, Cả ngày. Để trống cả tuần nếu chưa rõ. Điện thoại tự báo Đang mở hay Đã đóng.</p>
          <div className="luoi-gio" role="group" aria-labelledby="nhan-gio-ngay">
            {THU_TUAN.map((t, k) => (
              <label key={t}>{t}<input value={gioNgay[k]} maxLength={100} onChange={(e) => setGioNgay(gioNgay.map((g, i) => (i === k ? e.target.value : g)))} /></label>
            ))}
          </div>
          <button type="button" className="nut nho phu-nut" disabled={!gioNgay[0]} onClick={() => setGioNgay([0, 1, 2, 3, 4, 5].map(() => gioNgay[0]!).concat(gioNgay[6] ?? ''))}>Chép giờ Thứ Hai cho Thứ Ba đến Thứ Bảy</button>
        </div>
        <O id="gio" nhan="Ghi chú giờ mở cửa" goiY="Ghi chú chung, ví dụ: Lễ, Tết nghỉ; mùa trái cây mở thêm buổi tối.">
          <input id="bm-gio" value={gio} onChange={(e) => setGio(e.target.value)} maxLength={200} />
        </O>
        <div className="hai-cot">
          <O id="phi" nhan="Phí tham quan"><input id="bm-phi" value={phi} onChange={(e) => setPhi(e.target.value)} maxLength={200} placeholder="Ví dụ: Miễn phí; 20.000 đ/người" /></O>
          <O id="guiXe" nhan="Gửi xe"><input id="bm-guiXe" value={guiXe} onChange={(e) => setGuiXe(e.target.value)} maxLength={200} placeholder="Ví dụ: Có chỗ để xe máy trước cổng" /></O>
        </div>
        <O id="xeLan" nhan="Lối đi cho xe lăn">
          <select id="bm-xeLan" value={xeLan} onChange={(e) => setXeLan(e.target.value as LoiXeLan)}>
            <option value="chua_ro">Chưa rõ (không hiện)</option><option value="co">Có</option><option value="mot_phan">Một phần, cần người hỗ trợ</option><option value="khong">Không có</option>
          </select>
        </O>
      </fieldset>
      <fieldset>
        <legend>Liên hệ và nguồn</legend>
        <O id="lienHe" nhan="Liên hệ" goiY="Chỉ công khai khi chủ cơ sở đồng ý (Luật Bảo vệ dữ liệu cá nhân).">
          <input id="bm-lienHe" value={lienHe} onChange={(e) => setLienHe(e.target.value)} maxLength={300} />
        </O>
        <label className="o-chon"><input type="checkbox" checked={dongY} onChange={(e) => setDongY(e.target.checked)} /> Chủ cơ sở đã đồng ý công khai thông tin liên hệ</label>
        <O id="nguon" nhan="Nguồn thông tin" goiY="Hiện ở cuối trang điểm cùng ngày cập nhật."><input id="bm-nguon" value={nguon} onChange={(e) => setNguon(e.target.value)} maxLength={2000} /></O>
      </fieldset>
      <NutBieuMau dangLuu={dangLuu} onHuy={p.onHuy} nhan={p.cu ? 'Lưu thay đổi' : 'Lưu bản nháp'} />
    </form>
  );
}

export function BieuMauSanPham(p: { cu: SanPham | null; onXong: (s: SanPham) => void; onHuy: () => void }) {
  const { api, toi } = useUngDung();
  const dsAp = useDsAp();
  const { kiem, luu, dangLuu, aria, baoLoi, loi } = useBieuMau();
  const [dsDiem, setDsDiem] = useState<Diem[]>([]);
  useEffect(() => { api.diem.ds({ so_luong: 100 }).then((k) => setDsDiem(k.muc)).catch(() => setDsDiem([])); }, [api]);
  const [ten, setTen] = useState(p.cu?.ten ?? '');
  const [chuThe, setChuThe] = useState(p.cu?.chu_the ?? '');
  const [apId, setApId] = useState(apMacDinh(p.cu, laNguoiDuyet(toi), toi.ap_id));
  const [diemId, setDiemId] = useState(String(p.cu?.diem_id ?? ''));
  const [ocop, setOcop] = useState(p.cu?.hang_sao != null);
  const [sao, setSao] = useState(String(p.cu?.hang_sao ?? '3'));
  const [nam, setNam] = useState(String(p.cu?.nam_cong_nhan ?? ''));
  const [muaVu, setMuaVu] = useState(p.cu?.mua_vu ?? '');
  const [gia, setGia] = useState(p.cu?.gia_tham_khao ?? '');
  const [moTa, setMoTa] = useState(p.cu?.mo_ta ?? '');
  const [lienHe, setLienHe] = useState(p.cu?.lien_he ?? '');
  const [dongY, setDongY] = useState(p.cu?.cong_khai_lien_he ?? false);
  const [nguon, setNguon] = useState(p.cu?.nguon ?? '');
  const [anhBia, setAnhBia] = useState<string | null>(p.cu?.anh_bia ?? null);

  function gui(e: React.FormEvent) {
    e.preventDefault();
    const l: Record<string, string> = {};
    if (ten.trim().length < 3) l.ten = 'Tên sản phẩm cần ít nhất 3 ký tự.';
    if (chuThe.trim().length < 2) l.chuThe = 'Nhập tên chủ thể (hộ, tổ hợp tác, hợp tác xã, doanh nghiệp).';
    const n = Number(nam);
    if (ocop && !(n >= 2018 && n <= new Date().getFullYear() + 1)) l.nam = 'Nhập năm được công nhận OCOP (từ 2018).';
    if (!kiem(l)) return;
    void luu(async () => {
      const b = {
        ten: ten.trim(), chu_the: chuThe.trim(), ap_id: apId ? Number(apId) : null, diem_id: diemId ? Number(diemId) : null,
        hang_sao: ocop ? Number(sao) : null, nam_cong_nhan: ocop ? n : null, mua_vu: muaVu, mo_ta: moTa, gia_tham_khao: gia,
        lien_he: lienHe, cong_khai_lien_he: dongY, anh_bia: anhBia, nguon,
      };
      p.onXong(p.cu ? await api.sanPham.sua(p.cu.id, b) : await api.sanPham.tao(b));
    });
  }
  return (
    <form onSubmit={gui} noValidate className="bieu-mau">
      {loi.chung && <p role="alert" className="bao-loi">{loi.chung}</p>}
      <fieldset>
        <legend>Sản phẩm và chủ thể</legend>
        <O id="ten" nhan="Tên sản phẩm" batBuoc baoLoi={baoLoi('ten')}><input id="bm-ten" value={ten} onChange={(e) => setTen(e.target.value)} maxLength={200} {...aria('ten')} /></O>
        <O id="chuThe" nhan="Chủ thể sản xuất" batBuoc baoLoi={baoLoi('chuThe')}><input id="bm-chuThe" value={chuThe} onChange={(e) => setChuThe(e.target.value)} maxLength={200} {...aria('chuThe')} /></O>
        <div className="hai-cot">
          <O id="ap" nhan={`Thuộc ${TG.coSo}`}><ChonAp id="ap" giaTri={apId} doi={setApId} dsAp={dsAp} /></O>
          <O id="diem" nhan="Nơi sản xuất, điểm bán" goiY="Gắn với một điểm trên bản đồ để người xem được chỉ đường.">
            <select id="bm-diem" value={diemId} onChange={(e) => setDiemId(e.target.value)}>
              <option value="">Chưa gắn điểm</option>
              {dsDiem.map((d) => <option key={d.id} value={d.id}>{d.ten}</option>)}
            </select>
          </O>
        </div>
      </fieldset>
      <fieldset>
        <legend>Chứng nhận OCOP</legend>
        <label className="o-chon"><input type="checkbox" checked={ocop} onChange={(e) => setOcop(e.target.checked)} /> Sản phẩm đã được công nhận OCOP</label>
        {ocop && (
          <div className="hai-cot">
            <O id="sao" nhan="Hạng sao">
              <select id="bm-sao" value={sao} onChange={(e) => setSao(e.target.value)}>
                {[3, 4, 5].map((s) => <option key={s} value={s}>{s} sao</option>)}
              </select>
            </O>
            <O id="nam" nhan="Năm công nhận" batBuoc baoLoi={baoLoi('nam')}>
              <input id="bm-nam" inputMode="numeric" value={nam} onChange={(e) => setNam(e.target.value)} maxLength={4} {...aria('nam')} />
            </O>
          </div>
        )}
      </fieldset>
      <fieldset>
        <legend>Thông tin giới thiệu</legend>
        <div className="hai-cot">
          <O id="muaVu" nhan="Mùa vụ"><input id="bm-muaVu" value={muaVu} onChange={(e) => setMuaVu(e.target.value)} maxLength={200} placeholder="Ví dụ: rộ tháng 8 - 12" /></O>
          <O id="gia" nhan="Giá tham khảo"><input id="bm-gia" value={gia} onChange={(e) => setGia(e.target.value)} maxLength={100} placeholder="Ví dụ: 45.000 đồng/kg" /></O>
        </div>
        <O id="moTa" nhan="Mô tả"><textarea id="bm-moTa" rows={4} value={moTa} onChange={(e) => setMoTa(e.target.value)} /></O>
        <O id="lienHe" nhan="Liên hệ đặt mua" goiY="Chỉ công khai khi chủ thể đồng ý."><input id="bm-lienHe" value={lienHe} onChange={(e) => setLienHe(e.target.value)} maxLength={300} /></O>
        <label className="o-chon"><input type="checkbox" checked={dongY} onChange={(e) => setDongY(e.target.checked)} /> Chủ thể đã đồng ý công khai thông tin liên hệ</label>
        <ChonAnh nhan="Ảnh đại diện" giaTri={anhBia} onDoi={setAnhBia} goiY="Ảnh chụp thật tại nơi; hệ thống tự thu nhỏ trước khi tải lên." />
        <O id="nguon" nhan="Nguồn thông tin"><input id="bm-nguon" value={nguon} onChange={(e) => setNguon(e.target.value)} maxLength={2000} /></O>
      </fieldset>
      <NutBieuMau dangLuu={dangLuu} onHuy={p.onHuy} nhan={p.cu ? 'Lưu thay đổi' : 'Lưu bản nháp'} />
    </form>
  );
}
