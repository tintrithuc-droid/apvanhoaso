import { useEffect, useState } from 'react';
import { TG } from './CauHinhContext';
import { useUngDung } from './ApContext';
import { NutBieuMau, O, useBieuMau } from './BieuMau';
import { ChonAnh } from './ChonAnh';
import { BieuTuong } from './BieuTuong';
import { BaoLoi, DangTai, DauTrang, NhanMau, ThongBao } from './ThanhPhan';
import { laNguoiDuyet, so, type Ap, type Diem, type HoSoAp } from './kieu';

/** Khoảng cách (m) giữa hai tọa độ, công thức haversine. */
export function cachM(a: [number, number], b: [number, number]) {
  const r = (x: number) => (x * Math.PI) / 180;
  const [la1, lo1, la2, lo2] = [r(a[0]), r(a[1]), r(b[0]), r(b[1])];
  const h = Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin((lo2 - lo1) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}
/** Lệch quá ngưỡng này (m) giữa tọa độ hồ sơ ấp và điểm Nhà văn hóa trên bản đồ thì cảnh báo. */
export const NGUONG_LECH_NVH_M = 30;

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
  const [nvh, setNvh] = useState<Diem | null>(null);
  useEffect(() => { setHs(null); api.hoSoAp(id).then(setHs).catch((e) => setLoi((e as Error).message)); }, [api, id]);
  useEffect(() => {
    setNvh(null);
    api.diem.ds({ loai: 'nha_van_hoa', ap_id: id, trang_thai: 'da_duyet' })
      .then((r) => setNvh(r.muc.find((d) => d.ap_id === id) ?? null)).catch(() => undefined);
  }, [api, id]);
  const lech = hs && nvh && hs.vi_do != null && hs.kinh_do != null ? Math.round(cachM([hs.vi_do, hs.kinh_do], [nvh.vi_do, nvh.kinh_do])) : null;
  async function layTheoDiem() {
    if (!hs || !nvh) return;
    try {
      const m = await api.suaHoSoAp(hs.id, {
        ten: hs.ten, thu_tu: hs.thu_tu, gioi_thieu: hs.gioi_thieu, so_ho: hs.so_ho, so_dan: hs.so_dan, dia_chi_nvh: hs.dia_chi_nvh,
        vi_do: nvh.vi_do, kinh_do: nvh.kinh_do, anh_bia: hs.anh_bia,
      });
      setHs(m); setTb(`Đã lấy tọa độ theo điểm "${nvh.ten}" trên bản đồ.`);
    } catch (e) { setLoi((e as Error).message); }
  }
  if (loi) return <BaoLoi loi={loi} />;
  if (!hs) return <DangTai />;
  return (
    <section aria-labelledby="tieu-de-trang">
      <DauTrang tieuDe={hs.ten} moTa={`Mã ${TG.coSo}: ${hs.ma}`}>
        {choSua && !sua && <button type="button" className="nut chinh" onClick={() => setSua(true)}><BieuTuong ten="sua" /> Sửa hồ sơ</button>}
      </DauTrang>
      <ThongBao tb={tb} />
      {!sua && lech != null && lech > NGUONG_LECH_NVH_M && nvh && (
        <div className="the canh-bao" role="status">
          <p><strong>Tọa độ Nhà văn hóa trong hồ sơ lệch {so(lech)} m so với điểm "{nvh.ten}" trên bản đồ.</strong> Màn hình {TG.coSo} lấy tọa độ hồ sơ làm "Bạn đang ở đây" và điểm xuất phát chỉ đường, nên hai chỗ cần trùng nhau. Kiểm tra lại vị trí thật rồi sửa chỗ sai.</p>
          {choSua && <button type="button" className="nut" onClick={() => void layTheoDiem()}>Lấy theo điểm trên bản đồ ({nvh.vi_do}, {nvh.kinh_do})</button>}
        </div>
      )}
      {!sua && hs.vi_do == null && nvh && choSua && (
        <div className="the canh-bao" role="status">
          <p><strong>Hồ sơ chưa có tọa độ Nhà văn hóa,</strong> nên màn hình {TG.coSo} chưa chỉ đường được. Trên bản đồ đã có điểm "{nvh.ten}".</p>
          <button type="button" className="nut" onClick={() => void layTheoDiem()}>Lấy theo điểm trên bản đồ ({nvh.vi_do}, {nvh.kinh_do})</button>
        </div>
      )}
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
