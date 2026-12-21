import { useEffect, useState } from 'react';
import { TG } from './CauHinhContext';
import { useUngDung } from './ApContext';
import { NutBieuMau, O, useBieuMau } from './BieuMau';
import { ChonAnh } from './ChonAnh';
import { BieuTuong } from './BieuTuong';
import { BaoLoi, DangTai, DauTrang, NhanMau, ThongBao } from './ThanhPhan';
import { laNguoiDuyet, so, type Ap, type HoSoAp } from './kieu';

export function DanhMucAp() {
  const { api } = useUngDung();
  const [ds, setDs] = useState<Ap[] | null>(null);
  useEffect(() => { api.dsAp().then(setDs).catch(() => setDs([])); }, [api]);
  if (!ds) return <DangTai />;
  return (
    <section aria-labelledby="tieu-de-trang">
      <DauTrang tieuDe={`Hồ sơ các ${TG.coSo}`} moTa={`Giới thiệu, số hộ, số dân, vị trí Nhà văn hóa của từng ${TG.coSo}; hiển thị trên trang chủ màn hình ${TG.coSo}.`} />
      <ul className="luoi-ap">
        {ds.map((a) => (
          <li key={a.id}><a className="the the-ap" href={`#/ap/${a.id}`}><BieuTuong ten="ap" co={22} /><span><strong>{a.ten}</strong><span className="phu nho-chu">Mã: {a.ma}</span></span></a></li>
        ))}
      </ul>
    </section>
  );
}

export function HoSoMotAp({ id }: { id: number }) {
  const { api, toi } = useUngDung();
  const choSua = laNguoiDuyet(toi);
  const [hs, setHs] = useState<HoSoAp | null>(null);
  const [loi, setLoi] = useState('');
  const [tb, setTb] = useState('');
  const [sua, setSua] = useState(false);
  useEffect(() => { setHs(null); api.hoSoAp(id).then(setHs).catch((e) => setLoi((e as Error).message)); }, [api, id]);
  if (loi) return <BaoLoi loi={loi} />;
  if (!hs) return <DangTai />;
  return (
    <section aria-labelledby="tieu-de-trang">
      <DauTrang tieuDe={hs.ten} moTa={`Mã ${TG.coSo}: ${hs.ma}`}>
        {choSua && !sua && <button type="button" className="nut chinh" onClick={() => setSua(true)}><BieuTuong ten="sua" /> Sửa hồ sơ</button>}
      </DauTrang>
      <ThongBao tb={tb} />
      {sua ? <SuaHoSo hs={hs} onXong={(m) => { setHs(m); setSua(false); setTb(`Đã lưu hồ sơ ${TG.coSo}.`); }} onHuy={() => setSua(false)} /> : (
        <div className="hai-cot-lon">
          <div className="the">
            {hs.anh_bia && <img src={hs.anh_bia} alt={`Ảnh minh họa ${hs.ten}`} className="anh-bia" />}
            <h2>Giới thiệu {hs.du_lieu_mau && <NhanMau />}</h2>
            {hs.gioi_thieu ? hs.gioi_thieu.split('\n').filter(Boolean).map((d, k) => <p key={k}>{d}</p>) : <p className="phu">Chưa có giới thiệu.</p>}
          </div>
          <div className="the">
            <h2>Thông tin</h2>
            <dl className="ds-thong-tin">
              <dt>Số hộ</dt><dd>{so(hs.so_ho)}</dd>
              <dt>Số nhân khẩu</dt><dd>{so(hs.so_dan)}</dd>
              <dt>Nhà văn hóa {TG.coSo}</dt><dd>{hs.dia_chi_nvh || '—'}</dd>
              <dt>Tọa độ</dt><dd>{hs.vi_do != null ? <a href={`https://www.openstreetmap.org/?mlat=${hs.vi_do}&mlon=${hs.kinh_do}#map=16/${hs.vi_do}/${hs.kinh_do}`} target="_blank" rel="noopener noreferrer">{hs.vi_do}, {hs.kinh_do}<span className="an"> (mở thẻ mới)</span></a> : 'Chưa có'}</dd>
            </dl>
          </div>
        </div>
      )}
    </section>
  );
}

function SuaHoSo({ hs, onXong, onHuy }: { hs: HoSoAp; onXong: (h: HoSoAp) => void; onHuy: () => void }) {
  const { api } = useUngDung();
  const { kiem, luu, dangLuu, aria, baoLoi, loi } = useBieuMau();
  const [ten, setTen] = useState(hs.ten);
  const [gt, setGt] = useState(hs.gioi_thieu);
  const [soHo, setSoHo] = useState(hs.so_ho?.toString() ?? '');
  const [soDan, setSoDan] = useState(hs.so_dan?.toString() ?? '');
  const [anhBia, setAnhBia] = useState<string | null>(hs.anh_bia);
  const [dc, setDc] = useState(hs.dia_chi_nvh);
  const [vi, setVi] = useState(hs.vi_do?.toString() ?? '');
  const [kinh, setKinh] = useState(hs.kinh_do?.toString() ?? '');
  const soNguyen = (v: string) => (v.trim() === '' ? null : Number(v.replace(/\./g, '')));
  function gui(e: React.FormEvent) {
    e.preventDefault();
    const l: Record<string, string> = {};
    if (ten.trim().length < 2) l.ten = `Nhập tên ${TG.coSo}.`;
    for (const [k, v] of [['soHo', soHo], ['soDan', soDan]] as const) { const n = soNguyen(v); if (n !== null && !(Number.isInteger(n) && n >= 0)) l[k] = 'Nhập số nguyên không âm.'; }
    if ((vi === '') !== (kinh === '')) l.vi = 'Nhập đủ cả vĩ độ và kinh độ, hoặc để trống cả hai.';
    if (!kiem(l)) return;
    void luu(async () => onXong(await api.suaHoSoAp(hs.id, {
      ten: ten.trim(), thu_tu: hs.thu_tu, gioi_thieu: gt, so_ho: soNguyen(soHo), so_dan: soNguyen(soDan), dia_chi_nvh: dc,
      vi_do: vi === '' ? null : Number(vi), kinh_do: kinh === '' ? null : Number(kinh), anh_bia: anhBia,
    })));
  }
  return (
    <form className="the bieu-mau" onSubmit={gui} noValidate>
      {loi.chung && <p role="alert" className="bao-loi">{loi.chung}</p>}
      <O id="ten" nhan={`Tên ${TG.coSo}`} batBuoc baoLoi={baoLoi('ten')}><input id="bm-ten" value={ten} onChange={(e) => setTen(e.target.value)} {...aria('ten')} /></O>
      <O id="gt" nhan={`Giới thiệu ${TG.coSo}`} goiY="Lịch sử, nét đặc trưng, thành tích; mỗi đoạn một dòng."><textarea id="bm-gt" rows={8} value={gt} onChange={(e) => setGt(e.target.value)} /></O>
      <div className="hai-cot">
        <O id="soHo" nhan="Số hộ" baoLoi={baoLoi('soHo')}><input id="bm-soHo" inputMode="numeric" value={soHo} onChange={(e) => setSoHo(e.target.value)} {...aria('soHo')} /></O>
        <O id="soDan" nhan="Số nhân khẩu" baoLoi={baoLoi('soDan')}><input id="bm-soDan" inputMode="numeric" value={soDan} onChange={(e) => setSoDan(e.target.value)} {...aria('soDan')} /></O>
      </div>
      <ChonAnh nhan={`Ảnh ${TG.coSo}`} giaTri={anhBia} onDoi={setAnhBia} goiY="Ảnh đẹp nhất của nơi này; hiện lớn trên màn hình và trang điện thoại." />
      <O id="dc" nhan={`Địa chỉ Nhà văn hóa ${TG.coSo}`}><input id="bm-dc" value={dc} onChange={(e) => setDc(e.target.value)} /></O>
      <div className="hai-cot">
        <O id="vi" nhan="Vĩ độ Nhà văn hóa" baoLoi={baoLoi('vi')}><input id="bm-vi" inputMode="decimal" value={vi} onChange={(e) => setVi(e.target.value)} {...aria('vi')} /></O>
        <O id="kinh" nhan="Kinh độ Nhà văn hóa"><input id="bm-kinh" inputMode="decimal" value={kinh} onChange={(e) => setKinh(e.target.value)} /></O>
      </div>
      <NutBieuMau dangLuu={dangLuu} onHuy={onHuy} nhan="Lưu hồ sơ" />
    </form>
  );
}
