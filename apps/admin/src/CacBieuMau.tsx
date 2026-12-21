import { useEffect, useState } from 'react';
import { TG } from './CauHinhContext';
import { useUngDung } from './ApContext';
import { NutBieuMau, O, sangIso, sangLocal, useBieuMau } from './BieuMau';
import { BieuTuong } from './BieuTuong';
import { ChonAnh } from './ChonAnh';
import {
  TEN_LOAI, TEN_LOAI_DIEM, laNguoiDuyet, type Ap, type Diem, type LoaiDiem, type LoaiNoiDung, type NoiDung, type SanPham,
} from './kieu';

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

  function gui(e: React.FormEvent) {
    e.preventDefault();
    const l: Record<string, string> = {};
    if (tieuDe.trim().length < 3) l.tieuDe = 'Tiêu đề cần ít nhất 3 ký tự.';
    if (tomTat.length > 500) l.tomTat = 'Tóm tắt tối đa 500 ký tự.';
    if (lichDang && lichGo && new Date(lichGo) <= new Date(lichDang)) l.lichGo = 'Thời điểm gỡ phải sau thời điểm đăng.';
    if (!kiem(l)) return;
    void luu(async () => {
      const b = {
        loai, tieu_de: tieuDe.trim(), tom_tat: tomTat, than_bai: thanBai, ap_id: apId ? Number(apId) : null,
        lich_dang: sangIso(lichDang), lich_go: sangIso(lichGo), ngon_ngu: p.cu?.ngon_ngu ?? 'vi', ai_ho_tro: aiHoTro,
        anh_bia: anhBia, nguon,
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
        {!laSach && (
          <O id="thanBai" nhan="Thân bài">
            <textarea id="bm-thanBai" rows={9} value={thanBai} onChange={(e) => setThanBai(e.target.value)} />
          </O>
        )}
        {laSach && <p className="goi-y khung-goi-y"><BieuTuong ten="sach" co={18} /> Lưu thông tin sách trước, sau đó bấm <strong>Soạn trang</strong> ở danh sách để thêm các trang lật.</p>}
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
  const vi = Number(viDo.replace(',', '.')), kinh = Number(kinhDo.replace(',', '.'));
  const toaDoHopLe = viDo !== '' && kinhDo !== '' && vi >= 8 && vi <= 24 && kinh >= 102 && kinh <= 110;

  function gui(e: React.FormEvent) {
    e.preventDefault();
    const l: Record<string, string> = {};
    if (ten.trim().length < 3) l.ten = 'Tên điểm cần ít nhất 3 ký tự.';
    if (!toaDoHopLe) l.viDo = 'Nhập vĩ độ, kinh độ trong lãnh thổ Việt Nam, ví dụ 9.9310 và 105.8070.';
    if (!kiem(l)) return;
    void luu(async () => {
      const b = {
        loai, ten: ten.trim(), mo_ta: moTa, ap_id: apId ? Number(apId) : null, dia_chi: diaChi, vi_do: vi, kinh_do: kinh,
        gio_mo_cua: gio, lien_he: lienHe, cong_khai_lien_he: dongY, anh_bia: anhBia, nguon,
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
        <O id="moTa" nhan="Mô tả, giới thiệu">
          <textarea id="bm-moTa" rows={5} value={moTa} onChange={(e) => setMoTa(e.target.value)} />
        </O>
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
        <O id="gio" nhan="Giờ mở cửa"><input id="bm-gio" value={gio} onChange={(e) => setGio(e.target.value)} maxLength={200} placeholder="Ví dụ: 7:00 - 17:00 hằng ngày" /></O>
      </fieldset>
      <fieldset>
        <legend>Liên hệ và nguồn</legend>
        <O id="lienHe" nhan="Liên hệ" goiY="Chỉ công khai khi chủ cơ sở đồng ý (Luật Bảo vệ dữ liệu cá nhân).">
          <input id="bm-lienHe" value={lienHe} onChange={(e) => setLienHe(e.target.value)} maxLength={300} />
        </O>
        <label className="o-chon"><input type="checkbox" checked={dongY} onChange={(e) => setDongY(e.target.checked)} /> Chủ cơ sở đã đồng ý công khai thông tin liên hệ</label>
        <ChonAnh nhan="Ảnh đại diện" giaTri={anhBia} onDoi={setAnhBia} goiY="Ảnh chụp thật tại nơi; hệ thống tự thu nhỏ trước khi tải lên." />
        <O id="nguon" nhan="Nguồn thông tin"><input id="bm-nguon" value={nguon} onChange={(e) => setNguon(e.target.value)} maxLength={2000} /></O>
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
