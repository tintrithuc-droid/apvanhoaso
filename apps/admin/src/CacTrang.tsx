import { useState } from 'react';
import { TG } from './CauHinhContext';
import { useUngDung } from './ApContext';
import { BieuMauDiem, BieuMauNoiDung, BieuMauSanPham } from './CacBieuMau';
import { BieuTuong } from './BieuTuong';
import { HopThoai } from './HopThoai';
import { QuanLyKe, useKeSach } from './QuanLyKe';
import { SoanSach } from './SoanSach';
import { Sao } from './ThanhPhan';
import { TrangQuyTrinh } from './TrangQuyTrinh';
import { NutChuThe, NutQr } from './VanHanh';
import { TEN_LOAI, TEN_LOAI_DIEM, type Diem, type NoiDung, type SanPham } from './kieu';

const phamVi = (d: { ap_ten?: string | null }) => d.ap_ten ?? `Toàn ${TG.capTren}`;

/** Mã QR (chỉ khi đã đăng) và giao cho chủ thể OCOP (quản trị xã). */
function thaoTacBanDo(kieu: 'diem' | 'san-pham', laQuanTri: boolean) {
  return (d: Diem | SanPham, taiLai: () => void) => (
    <>
      {d.trang_thai === 'da_duyet' && <NutQr kieu={kieu} id={d.id} ten={d.ten} />}
      {laQuanTri && <NutChuThe kieu={kieu} id={d.id} ten={d.ten} hienTai={{ id: d.chu_so_huu ?? null, ten: d.chu_so_huu_ten ?? null }} onXong={taiLai} />}
    </>
  );
}

export function TrangNoiDung() {
  const { api } = useUngDung();
  return (
    <TrangQuyTrinh<NoiDung>
      tieuDe="Tin tức, bài viết" moTa={`Tin tức, lịch sử truyền thống, album ảnh, video hiển thị trên màn hình ${TG.coSo} và điện thoại.`}
      tenMuc="bài viết" nutTao="Viết bài mới" bo={api.noiDung} locCoDinh={{ la_sach: false }} ten={(d) => d.tieu_de}
      boLocThem={{ nhan: 'Loại', khoa: 'loai', lua: Object.entries(TEN_LOAI).filter(([k]) => k !== 'sach') }}
      cot={[
        { tieuDe: 'Tiêu đề', rong: '38%', hien: (d) => <strong>{d.tieu_de}</strong> },
        { tieuDe: 'Loại', hien: (d) => TEN_LOAI[d.loai] },
        { tieuDe: 'Phạm vi', hien: phamVi },
      ]}
      bieuMau={(cu, xong, huy) => <BieuMauNoiDung cu={cu} onXong={xong} onHuy={huy} />}
    />
  );
}

export function TrangSachDienTu() {
  const { api, toi } = useUngDung();
  const [soan, setSoan] = useState<{ sach: NoiDung; taiLai: () => void } | null>(null);
  const [moKe, setMoKe] = useState(false);
  const { ke, taiLai: taiKe } = useKeSach();
  const tenKe = (id: number | null | undefined) => (id ? ke?.find((k) => k.id === id)?.ten ?? 'Sách khác' : 'Sách khác');
  return (
    <>
      {toi.vai_tro.includes('quan_tri_xa') && (
        <div className="thanh-ke-sach">
          <span><BieuTuong ten="sach" co={18} /> Tủ sách có {ke ? ke.length : '…'} kệ{ke?.length ? `: ${ke.map((k) => k.ten).join(', ')}` : ''}</span>
          <button type="button" className="nut nho phu-nut" onClick={() => setMoKe(true)}>Quản lý kệ sách</button>
        </div>
      )}
      <TrangQuyTrinh<NoiDung>
        tieuDe="Sách điện tử" moTa="Tủ sách lật trang về lịch sử, văn hóa, kiến thức: soạn từng trang có chữ và ảnh, hoặc tải nguyên cuốn từ tệp PDF."
        tenMuc="sách" nutTao="Tạo sách mới" bo={api.noiDung} locCoDinh={{ la_sach: true }} ten={(d) => d.tieu_de}
        cot={[
          { tieuDe: 'Tên sách', rong: '34%', hien: (d) => (
            <span className="o-anh">{d.anh_bia && <img src={d.anh_bia} alt="" className="anh-nho" />}<span><strong>{d.tieu_de}</strong>{d.tac_gia && <span className="phu nho-chu"><br />{d.tac_gia}</span>}</span></span>) },
          { tieuDe: 'Kệ', hien: (d) => tenKe(d.ke_id) },
          { tieuDe: 'Số trang', hien: (d) => (d.so_trang ? `${d.so_trang} trang${d.kieu_sach === 'anh' ? ' (PDF)' : ''}` : <span className="canh-bao-chu">Chưa có trang</span>) },
          { tieuDe: 'Phạm vi', hien: phamVi },
        ]}
        thaoTacThem={(d, taiLai) => (
          <button type="button" className="nut nho phu-nut" onClick={() => setSoan({ sach: d, taiLai })}>
            <BieuTuong ten="sach" co={16} /> Soạn trang<span className="an"> {d.tieu_de}</span>
          </button>
        )}
        bieuMau={(cu, xong, huy) => <BieuMauNoiDung cu={cu} laSach onXong={xong} onHuy={huy} />}
      />
      <HopThoai mo={!!soan} rong tieuDe={soan ? `Trang sách: ${soan.sach.tieu_de}` : ''} onDong={() => setSoan(null)}>
        {soan && <SoanSach sach={soan.sach} onDong={(daLuu) => { if (daLuu) soan.taiLai(); setSoan(null); }} />}
      </HopThoai>
      <HopThoai mo={moKe} tieuDe="Kệ sách của tủ sách" onDong={() => setMoKe(false)}>
        {moKe && <QuanLyKe onDoi={taiKe} />}
      </HopThoai>
    </>
  );
}

export function TrangDiem() {
  const { api, toi } = useUngDung();
  return (
    <TrangQuyTrinh<Diem>
      tieuDe="Điểm trên bản đồ" moTa={`Di tích, điểm văn hóa, du lịch, cơ sở sản xuất của các ${TG.coSo}; mỗi điểm có tọa độ để hiện trên bản đồ số.`}
      tenMuc="điểm" nutTao="Thêm điểm" bo={api.diem} ten={(d) => d.ten}
      boLocThem={{ nhan: 'Lớp bản đồ', khoa: 'loai', lua: Object.entries(TEN_LOAI_DIEM) }}
      cot={[
        { tieuDe: 'Tên điểm', rong: '34%', hien: (d) => <strong>{d.ten}</strong> },
        { tieuDe: 'Lớp', hien: (d) => TEN_LOAI_DIEM[d.loai] },
        { tieuDe: TG.CoSo, hien: phamVi },
        { tieuDe: 'Vị trí', hien: (d) => (
          <a href={`https://www.openstreetmap.org/?mlat=${d.vi_do}&mlon=${d.kinh_do}#map=17/${d.vi_do}/${d.kinh_do}`} target="_blank" rel="noopener noreferrer" className="nho-chu">
            {d.vi_do.toFixed(4)}, {d.kinh_do.toFixed(4)}<span className="an"> (mở bản đồ trong thẻ mới)</span></a>) },
      ]}
      thaoTacThem={thaoTacBanDo('diem', toi.vai_tro.includes('quan_tri_xa'))}
      bieuMau={(cu, xong, huy) => <BieuMauDiem cu={cu} onXong={xong} onHuy={huy} />}
    />
  );
}

export function TrangSanPham() {
  const { api, toi } = useUngDung();
  return (
    <TrangQuyTrinh<SanPham>
      tieuDe="Sản phẩm OCOP, đặc trưng" moTa={`Sản phẩm OCOP có hạng sao và sản phẩm đặc trưng của các ${TG.coSo}, gắn với nơi sản xuất trên bản đồ.`}
      tenMuc="sản phẩm" nutTao="Thêm sản phẩm" bo={api.sanPham} ten={(d) => d.ten}
      boLocThem={{ nhan: 'Nhóm', khoa: 'ocop', lua: [['true', 'Sản phẩm OCOP'], ['false', 'Sản phẩm đặc trưng']] }}
      cot={[
        { tieuDe: 'Sản phẩm', rong: '30%', hien: (d) => <strong>{d.ten}</strong> },
        { tieuDe: 'Chủ thể', hien: (d) => d.chu_the },
        { tieuDe: 'OCOP', hien: (d) => <Sao n={d.hang_sao} /> },
        { tieuDe: TG.CoSo, hien: phamVi },
      ]}
      thaoTacThem={thaoTacBanDo('san-pham', toi.vai_tro.includes('quan_tri_xa'))}
      bieuMau={(cu, xong, huy) => <BieuMauSanPham cu={cu} onXong={xong} onHuy={huy} />}
    />
  );
}
