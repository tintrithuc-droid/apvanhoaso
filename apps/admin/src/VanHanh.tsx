import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useUngDung } from './ApContext';
import { NutBieuMau, O, useBieuMau } from './BieuMau';
import { BieuTuong } from './BieuTuong';
import { TG } from './CauHinhContext';
import { ChonAnh } from './ChonAnh';
import { HopThoai } from './HopThoai';
import { BangKhoangCach } from './BangKhoangCach';
import { GIAO_DIEN as BO_GIAO_DIEN } from '@apvhs/ui-tokens';
import {
  TEN_LENH, TEN_LOAI_THONG_KE, TEN_TRUONG, TUONG_TAC_MAC_DINH, laNguoiDuyet, ngayGio, so, truoc,
  type Ap, type CauHinhManHinh, type CauHinhTuongTac, type DeNghi, type DongLenh, type LenhManHinh, type LichPhat, type LichPhatVao, type ManHinh,
  type MucCuaToi, type NoiDung, type ThongKe, type Tuyen, type TuyenVao,
} from './kieu';
import { BaoLoi, DangTai, DauTrang, NhanTrangThai, Rong, TheSo, ThongBao } from './ThanhPhan';

// Lấy từ bộ token chung để mẫu màu ở trang quản trị khớp đúng màn hình tại ấp và điện thoại.
const GIAO_DIEN = (['A', 'B', 'C', 'O'] as const).map((ma) => {
  const t = BO_GIAO_DIEN[ma];
  return { ma, ten: `${ma === 'O' ? '' : `${ma} – `}${t.ten}`, moTa: t.moTa, mau: [t.nen, t.oMau[0]!.nen, t.oMau[1]!.nen] as const };
});
const tenGiaoDien = (ma: string | null) => GIAO_DIEN.find((g) => g.ma === ma)?.ten ?? 'Theo cấp trên';
const THU = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];

function useAp() {
  const { api } = useUngDung();
  const [ds, setDs] = useState<Ap[]>([]);
  useEffect(() => { api.dsAp().then(setDs).catch(() => undefined); }, [api]);
  return ds;
}

async function luuTep(blob: Blob, ten: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = ten; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ======================= Màn hình tại ấp =======================
const NHAN_KET_NOI: Record<ManHinh['ket_noi'], { chu: string; lop: string; kh: string }> = {
  truc_tuyen: { chu: 'Đang hoạt động', lop: 'tt-da_duyet', kh: '●' },
  mat_ket_noi: { chu: 'Mất kết nối', lop: 'tt-tra_lai', kh: '○' },
  cho_kich_hoat: { chu: 'Chờ kích hoạt', lop: 'tt-cho_duyet', kh: '⏳' },
  vo_hieu: { chu: 'Đã vô hiệu', lop: 'tt-go', kh: '⊘' },
};

export function TrangManHinh() {
  const { api, toi } = useUngDung();
  const dsAp = useAp();
  const [ds, setDs] = useState<ManHinh[] | null>(null);
  const [loi, setLoi] = useState('');
  const [tb, setTb] = useState('');
  const [them, setThem] = useState(false);
  const [ma, setMa] = useState<{ ten: string; ma: string } | null>(null);
  const [chon, setChon] = useState<ManHinh | null>(null);
  const quanLy = toi.vai_tro.includes('quan_tri_xa') || toi.vai_tro.includes('ky_thuat');
  const tai = () => api.manHinh().then(setDs).catch((e) => setLoi((e as Error).message));
  useEffect(() => { tai(); const t = setInterval(tai, 30_000); return () => clearInterval(t); }, [api]); // eslint-disable-line react-hooks/exhaustive-deps
  const dem = (k: ManHinh['ket_noi']) => ds?.filter((m) => m.ket_noi === k).length ?? 0;

  return (
    <section>
      <DauTrang tieuDe={`Màn hình tại ${TG.coSo}`} moTa={`Tình trạng, cấu hình nhận biết người đến và lệnh từ xa cho màn hình cảm ứng ở nhà văn hóa ${TG.coSo}. Tự làm mới mỗi 30 giây.`}>
        {quanLy && <button type="button" className="nut chinh" onClick={() => setThem(true)}><BieuTuong ten="them" /> Thêm màn hình</button>}
      </DauTrang>
      <ThongBao tb={tb} />
      <BaoLoi loi={loi} />
      {!ds && !loi && <DangTai />}
      {ds && ds.length === 0 && <Rong tieuDe="Chưa có màn hình nào." moTa={quanLy ? 'Bấm Thêm màn hình, rồi nhập mã kích hoạt trên ứng dụng của màn hình.' : undefined} />}
      {ds && ds.length > 0 && (
        <>
          <div className="luoi-so">
            <TheSo nhan="Đang hoạt động" gia={dem('truc_tuyen')} bieuTuong="manHinh" mau="o3" />
            <TheSo nhan="Mất kết nối" gia={dem('mat_ket_noi')} bieuTuong="canhBao" mau="o2" />
            <TheSo nhan="Chờ kích hoạt" gia={dem('cho_kich_hoat')} bieuTuong="hangCho" mau="o1" />
          </div>
          <div className="the khung-bang" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang được">
            <table className="bang">
              <caption className="an">Danh sách màn hình</caption>
              <thead><tr><th scope="col">Màn hình</th><th scope="col">Tình trạng</th><th scope="col">Cảm biến</th><th scope="col">Phiên bản</th><th scope="col">Báo gần nhất</th><th scope="col"><span className="an">Thao tác</span></th></tr></thead>
              <tbody>
                {ds.map((m) => {
                  const kn = NHAN_KET_NOI[m.ket_noi];
                  const cb = m.tinh_trang.cam_bien;
                  return (
                    <tr key={m.id}>
                      <td><strong>{m.ten}</strong><p className="phu nho-chu">{m.ap_ten ?? `Toàn ${TG.capTren}`}</p></td>
                      <td><span className={`nhan-tt ${kn.lop}`}><span aria-hidden="true">{kn.kh}</span> {kn.chu}</span>
                        {m.tinh_trang.man_hinh_bat === false && <p className="phu nho-chu">Đang tắt theo giờ</p>}</td>
                      <td className="nho-chu">{m.cau_hinh.nhan_biet.nguon === 'tat' ? 'Đã tắt' : `${m.cau_hinh.nhan_biet.nguon === 'radar' ? 'Radar' : 'Camera'} ${cb ? (cb.ket_noi ? '· đã kết nối' : '· chưa kết nối') : ''}`}
                        {cb?.mo_ta && <p className="phu">{cb.mo_ta}</p>}
                        {cb?.loi && <p className="canh-bao-chu">{cb.loi}</p>}</td>
                      <td className="nho-chu">{m.tinh_trang.phien_ban_ung_dung ?? m.thiet_bi.phien_ban_ung_dung ?? '—'}</td>
                      <td className="nho-chu">{m.lan_bao_cuoi ? truoc(m.lan_bao_cuoi) : '—'}</td>
                      <td>{quanLy && <button type="button" className="nut phu-nut nho" onClick={() => setChon(m)}>Chi tiết</button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      <HopThemManHinh mo={them} dsAp={dsAp} onDong={() => setThem(false)} onXong={(t, m) => { setThem(false); setMa({ ten: t, ma: m }); tai(); }} />
      <HopThoai mo={!!ma} tieuDe="Mã kích hoạt màn hình" onDong={() => setMa(null)}>
        {ma && (
          <div>
            <p>Mở ứng dụng trên màn hình <strong>{ma.ten}</strong>, chọn <em>Kích hoạt</em> và nhập mã:</p>
            <p className="ma-kich-hoat" aria-label={`Mã ${ma.ma.split('').join(' ')}`}>{ma.ma}</p>
            <p className="phu">Mã dùng một lần, hết hạn sau 7 ngày. Mã chỉ hiện lúc này; nếu quên, bấm Cấp lại mã trong chi tiết màn hình.</p>
            <div className="hang-nut"><button type="button" className="nut chinh" onClick={() => setMa(null)}>Đã ghi lại</button></div>
          </div>
        )}
      </HopThoai>
      {chon && <ChiTietManHinh mh={chon} dsAp={dsAp} onDong={() => setChon(null)} onDoi={(t, maMoi) => { setTb(t); if (maMoi) setMa({ ten: chon.ten, ma: maMoi }); setChon(null); tai(); }} />}
    </section>
  );
}

function HopThemManHinh(p: { mo: boolean; dsAp: Ap[]; onDong: () => void; onXong: (ten: string, ma: string) => void }) {
  const { api } = useUngDung();
  const bm = useBieuMau();
  const [ten, setTen] = useState('');
  const [apId, setApId] = useState('');
  async function gui(e: FormEvent) {
    e.preventDefault();
    if (!bm.kiem({ ...(ten.trim().length < 2 ? { ten: 'Nhập tên màn hình' } : {}) })) return;
    await bm.luu(async () => {
      const r = await api.themManHinh({ ten: ten.trim(), ap_id: apId ? Number(apId) : null });
      setTen(''); setApId('');
      p.onXong(r.ten, r.ma_kich_hoat);
    });
  }
  return (
    <HopThoai mo={p.mo} tieuDe="Thêm màn hình" onDong={p.onDong}>
      <form onSubmit={gui} noValidate>
        {bm.baoLoi('chung')}
        <O id="ten" nhan="Tên màn hình" batBuoc goiY={`Ví dụ: Nhà văn hóa ${TG.coSo} Ngã Sáu`} baoLoi={bm.baoLoi('ten')}>
          <input id="bm-ten" value={ten} maxLength={120} onChange={(e) => setTen(e.target.value)} {...bm.aria('ten')} />
        </O>
        <O id="ap" nhan={`Đặt tại ${TG.coSo}`}>
          <select id="bm-ap" value={apId} onChange={(e) => setApId(e.target.value)}>
            <option value="">Trụ sở {TG.capTren} (toàn {TG.capTren})</option>
            {p.dsAp.map((a) => <option key={a.id} value={a.id}>{a.ten}</option>)}
          </select>
        </O>
        <NutBieuMau dangLuu={bm.dangLuu} onHuy={p.onDong} nhan="Thêm và lấy mã kích hoạt" />
      </form>
    </HopThoai>
  );
}

function ChiTietManHinh(p: { mh: ManHinh; dsAp: Ap[]; onDong: () => void; onDoi: (tb: string, maMoi?: string) => void }) {
  const { api } = useUngDung();
  const bm = useBieuMau();
  const [ch, setCh] = useState<CauHinhManHinh>(p.mh.cau_hinh);
  const [ten, setTen] = useState(p.mh.ten);
  const [apId, setApId] = useState(p.mh.ap_id ? String(p.mh.ap_id) : '');
  const [lenh, setLenh] = useState<DongLenh[]>([]);
  const [hoi, setHoi] = useState<'' | 'ma' | 'vo_hieu'>('');
  const nb = ch.nhan_biet;
  useEffect(() => { api.dsLenh(p.mh.id).then(setLenh).catch(() => undefined); }, [api, p.mh.id]);
  const doiNb = (m: Partial<CauHinhManHinh['nhan_biet']>) => setCh({ ...ch, nhan_biet: { ...nb, ...m } });
  const tt: CauHinhTuongTac = { ...TUONG_TAC_MAC_DINH, ...(ch.tuong_tac ?? {}) };
  const doiTt = (m: Partial<CauHinhTuongTac>) => setCh({ ...ch, tuong_tac: { ...tt, ...m } });
  const daLuuNhatKy = !!p.mh.cau_hinh.tuong_tac?.nhat_ky_thu;
  async function luu(e: FormEvent) {
    e.preventDefault();
    if (!bm.kiem({ ...(ch.gio_tat <= ch.gio_bat ? { gio_tat: 'Giờ tắt phải sau giờ bật' } : {}),
      ...(tt.bat && tt.vung_gan_m >= tt.vung_xa_m ? { vung_gan: 'Vùng gần phải nhỏ hơn vùng xa' } : {}), ...(ten.trim().length < 2 ? { tenmh: 'Nhập tên' } : {}), ...(ch.nhan_biet.nguon === 'radar' ? loiKetNoiRadar(ch.nhan_biet) : {}) })) return;
    await bm.luu(async () => {
      await api.suaManHinh(p.mh.id, { ten: ten.trim(), ap_id: apId ? Number(apId) : null, cau_hinh: ch });
      p.onDoi('Đã lưu cấu hình. Màn hình nhận cấu hình mới ở lần báo tình trạng tiếp theo (trong khoảng 1 phút).');
    });
  }
  async function gui(l: LenhManHinh) {
    await bm.luu(async () => { await api.guiLenh(p.mh.id, l); setLenh(await api.dsLenh(p.mh.id)); });
  }
  const hoatDong = p.mh.trang_thai === 'hoat_dong';
  return (
    <HopThoai mo rong tieuDe={p.mh.ten} onDong={p.onDong}>
      {bm.baoLoi('chung')}
      <div className="hai-cot-lon">
        <form onSubmit={luu} noValidate>
          <h3>Cấu hình</h3>
          <O id="tenmh" nhan="Tên màn hình" batBuoc baoLoi={bm.baoLoi('tenmh')}><input id="bm-tenmh" value={ten} maxLength={120} onChange={(e) => setTen(e.target.value)} /></O>
          <O id="apmh" nhan={`Đặt tại ${TG.coSo}`}>
            <select id="bm-apmh" value={apId} onChange={(e) => setApId(e.target.value)}>
              <option value="">Trụ sở {TG.capTren}</option>
              {p.dsAp.map((a) => <option key={a.id} value={a.id}>{a.ten}</option>)}
            </select>
          </O>
          <fieldset className="nhom-o">
            <legend>Nhận biết người đến</legend>
            <div className="nhom-chip" role="radiogroup" aria-label="Nguồn nhận biết">
              {(['radar', 'camera', 'tat'] as const).map((n) => (
                <label key={n} className="chip"><input type="radio" name="nguon" checked={nb.nguon === n} onChange={() => doiNb({ nguon: n })} /> {n === 'radar' ? 'Radar (mặc định)' : n === 'camera' ? 'Camera' : 'Tắt, chạm để bật'}</label>
              ))}
            </div>
            {nb.nguon === 'radar' && (
              <p className="goi-y">Muốn xem trước màn hình phản ứng thế nào khi có người đến (lời chào, bật tắt, đếm lượt) với các thông số này?{' '}
                <a href={`/thu-radar?${new URLSearchParams({ ...(apId ? { ap_id: apId } : {}), kc: String(nb.khoang_cach_m), dn: String(nb.do_nhay), giu: String(nb.giu_giay), cho: String(ch.cho_sau_giay), doc: ch.doc_tu_dong ? '1' : '0' })}`} target="_blank" rel="noopener">Mở môi trường thử radar</a> (giả lập, không cần radar thật).</p>
            )}
            {nb.nguon === 'camera' && <p className="goi-y">Camera chỉ xử lý trên máy để biết có người đứng trước màn hình, không lưu và không gửi hình ảnh.</p>}
            {nb.nguon === 'radar' && tt.bat && (
              <div className="hai-cot">
                <O id="dn" nhan={`Độ nhạy: ${nb.do_nhay}/9`}><input id="bm-dn" type="range" min={1} max={9} value={nb.do_nhay} onChange={(e) => doiNb({ do_nhay: Number(e.target.value) })} /></O>
                <p className="goi-y">Khoảng cách và thời gian giữ đặt ở khung <strong>Tương tác 5 tầng</strong> bên dưới.</p>
              </div>
            )}
            {nb.nguon !== 'tat' && !(nb.nguon === 'radar' && tt.bat) && (
              <div className="hai-cot">
                <O id="kc" nhan={`Khoảng cách nhận biết: ${nb.khoang_cach_m.toLocaleString('vi-VN')} m`}><input id="bm-kc" type="range" min={0.5} max={5} step={0.5} value={nb.khoang_cach_m} onChange={(e) => doiNb({ khoang_cach_m: Number(e.target.value) })} /></O>
                <O id="dn" nhan={`Độ nhạy: ${nb.do_nhay}/9`}><input id="bm-dn" type="range" min={1} max={9} value={nb.do_nhay} onChange={(e) => doiNb({ do_nhay: Number(e.target.value) })} /></O>
                <O id="giu" nhan="Giữ nội dung khi người rời đi (giây)"><input id="bm-giu" type="number" min={5} max={600} value={nb.giu_giay} onChange={(e) => doiNb({ giu_giay: Number(e.target.value) })} /></O>
              </div>
            )}
            {nb.nguon === 'radar' && <KetNoiRadar nb={nb} doiNb={doiNb} baoLoi={bm.baoLoi} />}
          </fieldset>
          {nb.nguon === 'radar' && <CauHinhNamTang tt={tt} doiTt={doiTt} baoLoi={bm.baoLoi} aria={bm.aria} />}
          <div className="hai-cot">
            <O id="gio_bat" nhan="Giờ bật"><input id="bm-gio_bat" type="time" value={ch.gio_bat} onChange={(e) => setCh({ ...ch, gio_bat: e.target.value })} /></O>
            <O id="gio_tat" nhan="Giờ tắt" baoLoi={bm.baoLoi('gio_tat')}><input id="bm-gio_tat" type="time" value={ch.gio_tat} onChange={(e) => setCh({ ...ch, gio_tat: e.target.value })} {...bm.aria('gio_tat')} /></O>
            <O id="cho" nhan="Về chế độ chờ sau (giây không có ai)"><input id="bm-cho" type="number" min={15} max={1800} value={ch.cho_sau_giay} onChange={(e) => setCh({ ...ch, cho_sau_giay: Number(e.target.value) })} /></O>
            <O id="am" nhan={`Âm lượng đọc: ${ch.am_luong}%`}><input id="bm-am" type="range" min={0} max={100} step={10} value={ch.am_luong} onChange={(e) => setCh({ ...ch, am_luong: Number(e.target.value) })} /></O>
          </div>
          <label className="o-chon"><input type="checkbox" checked={ch.doc_tu_dong} onChange={(e) => setCh({ ...ch, doc_tu_dong: e.target.checked })} /> Tự đọc lời chào khi có người đến</label>
          <O id="gd" nhan="Giao diện riêng cho màn hình này">
            <select id="bm-gd" value={ch.giao_dien ?? ''} onChange={(e) => setCh({ ...ch, giao_dien: e.target.value || null })}>
              <option value="">Theo {TG.coSo}, {TG.capTren}</option>
              {GIAO_DIEN.map((g) => <option key={g.ma} value={g.ma}>{g.ten}</option>)}
            </select>
          </O>
          <NutBieuMau dangLuu={bm.dangLuu} onHuy={p.onDong} nhan="Lưu cấu hình" />
        </form>
        <div>
          <h3>Thiết bị</h3>
          <dl className="ds-thong-tin">
            <dt>Tình trạng</dt><dd>{NHAN_KET_NOI[p.mh.ket_noi].chu}</dd>
            <dt>Máy</dt><dd>{p.mh.thiet_bi.model ?? '—'}{p.mh.thiet_bi.android ? ` · Android ${p.mh.thiet_bi.android}` : ''}</dd>
            <dt>Trình duyệt hệ thống</dt><dd>{p.mh.tinh_trang.webview ?? '—'}</dd>
            <dt>Giọng đọc tiếng Việt</dt><dd className={p.mh.tinh_trang.giong_doc && !['san_sang', 'dang_khoi_dong', 'may_chu'].includes(p.mh.tinh_trang.giong_doc) ? 'chu-loi' : undefined}>{chuGiongDoc(p.mh.tinh_trang.giong_doc, p.mh.tinh_trang.phien_ban_ung_dung)}</dd>
            {p.mh.tinh_trang.loi_chinh_sach ? <><dt>Chính sách thiết bị lỗi</dt><dd className="chu-loi">{p.mh.tinh_trang.loi_chinh_sach}</dd></> : null}
            <dt>Dung lượng trống</dt><dd>{p.mh.tinh_trang.dung_luong_trong_mb != null ? `${so(p.mh.tinh_trang.dung_luong_trong_mb)} MB` : '—'}</dd>
            <dt>Đồng bộ gần nhất</dt><dd>{p.mh.lan_dong_bo_cuoi ? ngayGio(p.mh.lan_dong_bo_cuoi) : '—'}</dd>
            {p.mh.han_kich_hoat && <><dt>Mã kích hoạt hết hạn</dt><dd>{ngayGio(p.mh.han_kich_hoat)}</dd></>}
          </dl>
          {nb.nguon === 'radar' && <><h3>Khoảng cách radar trực tiếp</h3><BangKhoangCach manHinhId={p.mh.id} tt={{ ...TUONG_TAC_MAC_DINH, ...(p.mh.cau_hinh.tuong_tac ?? {}) }} dangBat={daLuuNhatKy && hoatDong} /></>}
          <h3>Lệnh từ xa</h3>
          {hoatDong ? (
            <div className="hang-nut">
              {(Object.keys(TEN_LENH) as LenhManHinh[]).map((l) => <button key={l} type="button" className="nut phu-nut nho" disabled={bm.dangLuu} onClick={() => gui(l)}>{TEN_LENH[l]}</button>)}
            </div>
          ) : <p className="phu">Màn hình cần kích hoạt trước khi nhận lệnh.</p>}
          {lenh.length > 0 && (
            <ul className="ds-lenh">
              {lenh.slice(0, 8).map((l) => <li key={l.id}><strong>{TEN_LENH[l.lenh]}</strong> · {({ cho: 'chờ màn hình nhận', da_nhan: 'đã nhận', xong: 'đã xong', loi: 'lỗi', het_han: 'hết hạn' } as Record<string, string>)[l.trang_thai] ?? l.trang_thai} <span className="phu nho-chu">{truoc(l.ngay_tao)}{l.ghi_chu ? ` · ${l.ghi_chu}` : ''}</span></li>)}
            </ul>
          )}
          <h3>Cài lại, thay máy</h3>
          <div className="hang-nut">
            <button type="button" className="nut phu-nut nho" onClick={() => setHoi('ma')}>Cấp lại mã kích hoạt</button>
            {p.mh.trang_thai !== 'vo_hieu' && <button type="button" className="nut nguy-hiem-vien nho" onClick={() => setHoi('vo_hieu')}>Vô hiệu màn hình</button>}
          </div>
          {hoi && (
            <div className="khung-goi-y" role="alertdialog" aria-label="Xác nhận">
              <p>{hoi === 'ma' ? 'Cấp mã mới sẽ làm khóa của máy đang chạy hết hiệu lực ngay. Tiếp tục?' : 'Màn hình sẽ ngừng nhận nội dung và lệnh. Dùng khi mất máy hoặc thanh lý. Tiếp tục?'}</p>
              <div className="hang-nut">
                <button type="button" className="nut phu-nut nho" onClick={() => setHoi('')}>Không</button>
                <button type="button" className={`nut ${hoi === 'vo_hieu' ? 'nguy-hiem' : 'chinh'} nho`} onClick={() => bm.luu(async () => {
                  if (hoi === 'ma') { const r = await api.capLaiMa(p.mh.id); p.onDoi('Đã cấp mã mới.', r.ma_kich_hoat); } else { await api.voHieuManHinh(p.mh.id); p.onDoi('Đã vô hiệu màn hình.'); }
                })}>Đồng ý</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </HopThoai>
  );
}

// ======================= Giao diện =======================
export function TrangGiaoDien() {
  const { api, toi } = useUngDung();
  const [gd, setGd] = useState<{ xa: string; ap: { id: number; ten: string; giao_dien: string | null }[] } | null>(null);
  const [loi, setLoi] = useState('');
  const [tb, setTb] = useState('');
  const [dangLuu, setDangLuu] = useState(false);
  const sua = toi.vai_tro.includes('quan_tri_xa');
  useEffect(() => { api.giaoDien().then(setGd).catch((e) => setLoi((e as Error).message)); }, [api]);
  if (!gd) return loi ? <BaoLoi loi={loi} /> : <DangTai />;
  async function luu() {
    setDangLuu(true); setLoi(''); setTb('');
    try { await api.luuGiaoDien({ xa: gd!.xa, ap: gd!.ap.map((a) => ({ id: a.id, giao_dien: a.giao_dien })) }); setTb('Đã lưu. Màn hình và điện thoại đổi giao diện ở lần đồng bộ tiếp theo.'); }
    catch (e) { setLoi((e as Error).message); } finally { setDangLuu(false); }
  }
  return (
    <section>
      <DauTrang tieuDe="Giao diện" moTa={`Chọn bộ màu cho cả ${TG.capTren}, hoặc riêng từng ${TG.coSo} (ví dụ ${TG.coSo} có lễ hội). Áp dụng cho màn hình và trang điện thoại.`}>
        {sua && <button type="button" className="nut chinh" disabled={dangLuu} onClick={luu}>{dangLuu ? 'Đang lưu…' : 'Lưu giao diện'}</button>}
      </DauTrang>
      <ThongBao tb={tb} />
      <BaoLoi loi={loi} />
      <h2>Cả {TG.capTren}</h2>
      <div className="luoi-giao-dien" role="radiogroup" aria-label={`Giao diện của ${TG.capTren}`}>
        {GIAO_DIEN.map((g) => (
          <label key={g.ma} className={`the-giao-dien${gd.xa === g.ma ? ' chon' : ''}`}>
            <input type="radio" name="gd-xa" value={g.ma} checked={gd.xa === g.ma} disabled={!sua} onChange={() => setGd({ ...gd, xa: g.ma })} />
            <span className="mau-thu" aria-hidden="true" style={{ background: g.mau[0] }}>
              <span style={{ background: g.mau[1] }} /><span style={{ background: g.mau[2] }} /><span style={{ background: BO_GIAO_DIEN[g.ma].nhan }} />
            </span>
            <strong>{g.ten}</strong><span className="phu nho-chu">{g.moTa}</span>
          </label>
        ))}
      </div>
      <h2>Riêng từng {TG.coSo}</h2>
      <div className="the khung-bang" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang được">
        <table className="bang">
          <thead><tr><th scope="col">{TG.CoSo}</th><th scope="col">Giao diện</th></tr></thead>
          <tbody>
            {gd.ap.map((a) => (
              <tr key={a.id}>
                <td>{a.ten}</td>
                <td>
                  <label className="an" htmlFor={`gd-ap-${a.id}`}>Giao diện của {a.ten}</label>
                  <select id={`gd-ap-${a.id}`} value={a.giao_dien ?? ''} disabled={!sua} onChange={(e) => setGd({ ...gd, ap: gd.ap.map((x) => (x.id === a.id ? { ...x, giao_dien: e.target.value || null } : x)) })}>
                    <option value="">Theo {TG.capTren} ({tenGiaoDien(gd.xa)})</option>
                    {GIAO_DIEN.map((g) => <option key={g.ma} value={g.ma}>{g.ten}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ======================= Lịch phát =======================
const LICH_TRONG: LichPhatVao = {
  ten: '', ap_id: null, tu_ngay: null, den_ngay: null, gio_bat_dau: '06:00', gio_ket_thuc: '21:00',
  ngay_trong_tuan: [1, 2, 3, 4, 5, 6, 7], noi_dung_ids: [], che_do: 'xen_ke', uu_tien: 0, bat: true,
};

export function TrangLichPhat() {
  const { api, toi } = useUngDung();
  const dsAp = useAp();
  const [ds, setDs] = useState<LichPhat[] | null>(null);
  const [loi, setLoi] = useState('');
  const [tb, setTb] = useState('');
  const [sua, setSua] = useState<LichPhat | 'moi' | null>(null);
  const [xoa, setXoa] = useState<LichPhat | null>(null);
  const duocSua = laNguoiDuyet(toi);
  const tai = () => api.lichPhat().then(setDs).catch((e) => setLoi((e as Error).message));
  useEffect(() => { tai(); }, [api]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section>
      <DauTrang tieuDe="Lịch phát" moTa={`Ưu tiên phát nội dung theo khung giờ, ngày trong tuần (ví dụ tuyên truyền bầu cử, lễ hội). Ngoài lịch, màn hình phát nội dung mới nhất của ${TG.coSo}.`}>
        {duocSua && <button type="button" className="nut chinh" onClick={() => setSua('moi')}><BieuTuong ten="them" /> Thêm lịch</button>}
      </DauTrang>
      <ThongBao tb={tb} />
      <BaoLoi loi={loi} />
      {!ds && !loi && <DangTai />}
      {ds && ds.length === 0 && <Rong tieuDe="Chưa có lịch phát nào." />}
      {ds && ds.length > 0 && (
        <div className="the khung-bang" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang được">
          <table className="bang">
            <thead><tr><th scope="col">Lịch</th><th scope="col">Phạm vi</th><th scope="col">Thời gian</th><th scope="col">Nội dung</th><th scope="col">Trạng thái</th><th scope="col"><span className="an">Thao tác</span></th></tr></thead>
            <tbody>
              {ds.map((l) => (
                <tr key={l.id}>
                  <td><strong>{l.ten}</strong><p className="phu nho-chu">{l.che_do === 'chi_phat' ? 'Chỉ phát các nội dung này' : 'Xen kẽ với nội dung thường'} · ưu tiên {l.uu_tien}{l.khung_hop ? ' · khung giờ họp' : ''}</p></td>
                  <td>{l.ap_ten ?? `Mọi ${TG.coSo}`}</td>
                  <td className="nho-chu">{l.gio_bat_dau}–{l.gio_ket_thuc}<br />{l.ngay_trong_tuan.length === 7 ? 'Hằng ngày' : l.ngay_trong_tuan.map((d) => THU[d - 1]).join(', ')}
                    {(l.tu_ngay || l.den_ngay) && <><br />{l.tu_ngay ?? '…'} → {l.den_ngay ?? '…'}</>}</td>
                  <td className="nho-chu">{l.noi_dung.map((n) => n.tieu_de + (n.da_dang ? '' : ' (chưa đăng, sẽ bỏ qua)')).join('; ')}</td>
                  <td>{l.bat ? 'Đang bật' : 'Đã tắt'}</td>
                  <td>{duocSua && <div className="o-nut">
                    <button type="button" className="nut-bt" aria-label={`Sửa ${l.ten}`} onClick={() => setSua(l)}><BieuTuong ten="sua" /></button>
                    <button type="button" className="nut-bt" aria-label={`Xóa ${l.ten}`} onClick={() => setXoa(l)}><BieuTuong ten="xoa" /></button>
                  </div>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {sua && <BieuMauLich ban={sua === 'moi' ? null : sua} dsAp={dsAp} onDong={() => setSua(null)} onXong={() => { setSua(null); setTb('Đã lưu lịch phát.'); tai(); }} />}
      <HopThoai mo={!!xoa} canhBao tieuDe="Xóa lịch phát" onDong={() => setXoa(null)}>
        <p>Xóa lịch “{xoa?.ten}”? Màn hình trở lại phát nội dung thường ở lần đồng bộ tiếp theo.</p>
        <div className="hang-nut"><button type="button" className="nut phu-nut" onClick={() => setXoa(null)}>Không</button>
          <button type="button" className="nut nguy-hiem" onClick={async () => { try { await api.xoaLichPhat(xoa!.id); setTb('Đã xóa lịch.'); tai(); } catch (e) { setLoi((e as Error).message); } setXoa(null); }}>Xóa</button></div>
      </HopThoai>
    </section>
  );
}

function BieuMauLich(p: { ban: LichPhat | null; dsAp: Ap[]; onDong: () => void; onXong: () => void }) {
  const { api } = useUngDung();
  const bm = useBieuMau();
  const [b, setB] = useState<LichPhatVao>(p.ban ? { ...LICH_TRONG, ...p.ban } : LICH_TRONG);
  const [nd, setNd] = useState<NoiDung[]>([]);
  const [chonNd, setChonNd] = useState<{ id: number; tieu_de: string }[]>(p.ban?.noi_dung ?? []);
  useEffect(() => { api.noiDung.ds({ trang_thai: 'da_duyet', so_luong: 100 }).then((d) => setNd(d.muc)).catch(() => undefined); }, [api]);
  const hopAp = useMemo(() => nd.filter((n) => b.ap_id === null || n.ap_id === null || n.ap_id === b.ap_id), [nd, b.ap_id]);
  async function gui(e: FormEvent) {
    e.preventDefault();
    const l: Record<string, string> = {};
    if (b.ten.trim().length < 3) l.ten = 'Tên lịch từ 3 ký tự';
    if (b.gio_ket_thuc <= b.gio_bat_dau) l.gio_ket_thuc = 'Giờ kết thúc phải sau giờ bắt đầu';
    if (b.tu_ngay && b.den_ngay && b.den_ngay < b.tu_ngay) l.den_ngay = 'Đến ngày phải từ ngày bắt đầu trở đi';
    if (!b.ngay_trong_tuan.length) l.thu = 'Chọn ít nhất một ngày';
    if (!chonNd.length) l.nd = 'Chọn ít nhất một nội dung';
    if (!bm.kiem(l)) return;
    await bm.luu(async () => {
      const vao = { ...b, ten: b.ten.trim(), noi_dung_ids: chonNd.map((n) => n.id) };
      if (p.ban) await api.suaLichPhat(p.ban.id, vao); else await api.themLichPhat(vao);
      p.onXong();
    });
  }
  const batThu = (d: number) => setB({ ...b, ngay_trong_tuan: b.ngay_trong_tuan.includes(d) ? b.ngay_trong_tuan.filter((x) => x !== d) : [...b.ngay_trong_tuan, d].sort() });
  return (
    <HopThoai mo rong tieuDe={p.ban ? 'Sửa lịch phát' : 'Thêm lịch phát'} onDong={p.onDong}>
      <form onSubmit={gui} noValidate>
        {bm.baoLoi('chung')}
        <O id="ten" nhan="Tên lịch" batBuoc baoLoi={bm.baoLoi('ten')}><input id="bm-ten" value={b.ten} maxLength={200} onChange={(e) => setB({ ...b, ten: e.target.value })} {...bm.aria('ten')} /></O>
        <div className="hai-cot">
          <O id="ap" nhan="Phát ở">
            <select id="bm-ap" value={b.ap_id ?? ''} onChange={(e) => setB({ ...b, ap_id: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Mọi {TG.coSo}</option>
              {p.dsAp.map((a) => <option key={a.id} value={a.id}>{a.ten}</option>)}
            </select>
          </O>
          <O id="che_do" nhan="Cách phát">
            <select id="bm-che_do" value={b.che_do} onChange={(e) => setB({ ...b, che_do: e.target.value as LichPhatVao['che_do'] })}>
              <option value="xen_ke">Xen kẽ với nội dung thường</option>
              <option value="chi_phat">Chỉ phát các nội dung này</option>
            </select>
          </O>
          <O id="gio_bat_dau" nhan="Từ giờ"><input id="bm-gio_bat_dau" type="time" value={b.gio_bat_dau} onChange={(e) => setB({ ...b, gio_bat_dau: e.target.value })} /></O>
          <O id="gio_ket_thuc" nhan="Đến giờ" baoLoi={bm.baoLoi('gio_ket_thuc')}><input id="bm-gio_ket_thuc" type="time" value={b.gio_ket_thuc} onChange={(e) => setB({ ...b, gio_ket_thuc: e.target.value })} {...bm.aria('gio_ket_thuc')} /></O>
          <O id="tu_ngay" nhan="Từ ngày (bỏ trống: ngay bây giờ)"><input id="bm-tu_ngay" type="date" value={b.tu_ngay ?? ''} onChange={(e) => setB({ ...b, tu_ngay: e.target.value || null })} /></O>
          <O id="den_ngay" nhan="Đến ngày (bỏ trống: không hạn)" baoLoi={bm.baoLoi('den_ngay')}><input id="bm-den_ngay" type="date" value={b.den_ngay ?? ''} onChange={(e) => setB({ ...b, den_ngay: e.target.value || null })} {...bm.aria('den_ngay')} /></O>
          <O id="uu_tien" nhan="Mức ưu tiên (0–100, lịch cao hơn được phát trước)"><input id="bm-uu_tien" type="number" min={0} max={100} value={b.uu_tien} onChange={(e) => setB({ ...b, uu_tien: Number(e.target.value) })} /></O>
        </div>
        <fieldset className="nhom-o">
          <legend>Ngày trong tuần</legend>
          <div className="nhom-chip">{THU.map((t, i) => <label key={t} className="chip"><input id={i === 0 ? 'bm-thu' : undefined} type="checkbox" checked={b.ngay_trong_tuan.includes(i + 1)} onChange={() => batThu(i + 1)} /> {t}</label>)}</div>
          {bm.baoLoi('thu')}
        </fieldset>
        <fieldset className="nhom-o">
          <legend>Nội dung phát ({chonNd.length} đã chọn, theo thứ tự)</legend>
          {chonNd.length > 0 && <ol className="ds-chon">{chonNd.map((n) => <li key={n.id}>{n.tieu_de} <button type="button" className="nut-lien" onClick={() => setChonNd(chonNd.filter((x) => x.id !== n.id))}>Bỏ</button></li>)}</ol>}
          <label htmlFor="bm-nd">Thêm nội dung đã đăng</label>
          <select id="bm-nd" value="" onChange={(e) => { const n = hopAp.find((x) => x.id === Number(e.target.value)); if (n && !chonNd.some((x) => x.id === n.id)) setChonNd([...chonNd, { id: n.id, tieu_de: n.tieu_de }]); }} {...bm.aria('nd')}>
            <option value="">Chọn…</option>
            {hopAp.filter((n) => !chonNd.some((x) => x.id === n.id)).map((n) => <option key={n.id} value={n.id}>{n.tieu_de}{n.ap_ten ? ` · ${n.ap_ten}` : ''}</option>)}
          </select>
          {bm.baoLoi('nd')}
        </fieldset>
        <label className="o-chon"><input type="checkbox" checked={!!b.khung_hop} onChange={(e) => setB({ ...b, khung_hop: e.target.checked })} /> Đây là khung giờ họp: màn hình tự chuyển chế độ đông người (không chào, không phát âm thanh)</label>
        <label className="o-chon"><input type="checkbox" checked={b.bat} onChange={(e) => setB({ ...b, bat: e.target.checked })} /> Bật lịch này</label>
        <NutBieuMau dangLuu={bm.dangLuu} onHuy={p.onDong} nhan="Lưu lịch" />
      </form>
    </HopThoai>
  );
}

// ======================= Thống kê =======================
const homNay = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const truNgay = (d: string, n: number) => new Date(Date.parse(d) - n * 86400000).toISOString().slice(0, 10);

export function TrangThongKe() {
  const { api, toi } = useUngDung();
  const dsAp = useAp();
  const [den, setDen] = useState(homNay());
  const [tu, setTu] = useState(truNgay(homNay(), 29));
  const [apId, setApId] = useState('');
  const [kq, setKq] = useState<ThongKe | null>(null);
  const [loi, setLoi] = useState('');
  const [taiVe, setTaiVe] = useState('');
  const capXa = laNguoiDuyet(toi) || toi.vai_tro.includes('ky_thuat');
  useEffect(() => {
    setKq(null); setLoi('');
    api.thongKe({ tu, den, ap_id: apId ? Number(apId) : undefined }).then(setKq).catch((e) => setLoi((e as Error).message));
  }, [api, tu, den, apId]);
  const tong = (loai: string) => kq?.tong.filter((t) => t.loai === loai).reduce((a, t) => a + t.so, 0) ?? 0;
  const ngay = useMemo(() => {
    if (!kq) return [];
    const m = new Map<string, number>();
    for (const r of kq.theo_ngay) if (r.loai === 'co_nguoi_den' || r.loai === 'mo_trang') m.set(r.ngay, (m.get(r.ngay) ?? 0) + r.so);
    const ds: { ngay: string; so: number }[] = [];
    for (let d = kq.tu; d <= kq.den; d = truNgay(d, -1)) ds.push({ ngay: d, so: m.get(d) ?? 0 });
    return ds;
  }, [kq]);
  const lonNhat = Math.max(1, ...ngay.map((n) => n.so));
  const theoAp = useMemo(() => {
    const m = new Map<string, Record<string, number>>();
    for (const r of kq?.theo_ap ?? []) { const k = r.ap_ten ?? `Không gắn ${TG.coSo}`; m.set(k, { ...(m.get(k) ?? {}), [r.loai]: (m.get(k)?.[r.loai] ?? 0) + r.so }); }
    return [...m.entries()];
  }, [kq]);
  async function xuat(ten: string) {
    setTaiVe(ten);
    try { const r = await api.taiTep(`/quan-tri/xuat/${ten}`); await luuTep(r.blob, ten); } catch (e) { setLoi((e as Error).message); } finally { setTaiVe(''); }
  }
  return (
    <section>
      <DauTrang tieuDe="Thống kê" moTa="Số lượt được đếm gộp theo ngày trên màn hình và điện thoại; không ghi hình ảnh, không lưu thông tin cá nhân." />
      <form className="thanh-loc" onSubmit={(e) => e.preventDefault()}>
        <div className="o-loc"><label htmlFor="tk-tu">Từ ngày</label><input id="tk-tu" type="date" value={tu} max={den} onChange={(e) => setTu(e.target.value)} /></div>
        <div className="o-loc"><label htmlFor="tk-den">Đến ngày</label><input id="tk-den" type="date" value={den} min={tu} onChange={(e) => setDen(e.target.value)} /></div>
        {capXa && <div className="o-loc"><label htmlFor="tk-ap">{TG.CoSo}</label>
          <select id="tk-ap" value={apId} onChange={(e) => setApId(e.target.value)}><option value="">Tất cả</option>{dsAp.map((a) => <option key={a.id} value={a.id}>{a.ten}</option>)}</select></div>}
        <div className="nhom-chip">{[[6, '7 ngày'], [29, '30 ngày'], [89, '90 ngày']].map(([n, t]) => <button key={t} type="button" className="chip" aria-pressed={tu === truNgay(den, n as number)} onClick={() => setTu(truNgay(den, n as number))}>{t}</button>)}</div>
      </form>
      <BaoLoi loi={loi} />
      {!kq && !loi && <DangTai />}
      {kq && (
        <>
          <div className="luoi-so">
            <TheSo nhan="Lượt có người đến màn hình" gia={so(tong('co_nguoi_den'))} bieuTuong="manHinh" mau="o1" />
            <TheSo nhan="Lượt chạm màn hình" gia={so(tong('luot_cham'))} bieuTuong="xem" mau="o2" />
            <TheSo nhan="Lượt quét QR" gia={so(tong('quet_qr'))} bieuTuong="qr" mau="o3" />
            <TheSo nhan="Lượt mở trên điện thoại" gia={so(tong('mo_trang'))} bieuTuong="ngoai" mau="o4" />
          </div>
          {(tong('dung_lai') > 0 || tong('luu_mang_ve') > 0) && (
            <div className="luoi-so" aria-label="Hiệu quả tương tác 5 tầng">
              <TheSo nhan="Lượt dừng lại xem (đứng gần)" gia={so(tong('dung_lai'))} bieuTuong="manHinh" mau="o5"
                phu={tong('co_nguoi_den') > 0 ? `${Math.round((tong('dung_lai') / tong('co_nguoi_den')) * 100)}% số lượt có người đến` : undefined} />
              <TheSo nhan="Lượt chạm sau khi dừng lại" gia={tong('dung_lai') > 0 ? `${Math.round((Math.min(tong('luot_cham'), tong('dung_lai')) / tong('dung_lai')) * 100)}%` : '—'} bieuTuong="xem" mau="o2" phu="Tỷ lệ chuyển từ Mời sang Đang dùng" />
              <TheSo nhan="Lượt lưu mang về điện thoại" gia={so(tong('luu_mang_ve'))} bieuTuong="taiVe" mau="o6" />
            </div>
          )}
          <div className="the">
            <h2>Lượt người đến và mở trang theo ngày</h2>
            <div className="bieu-do-cot" role="img" aria-label={`Biểu đồ ${ngay.length} ngày, cao nhất ${lonNhat} lượt. Số liệu chi tiết ở bảng bên dưới.`}>
              {ngay.map((n) => <span key={n.ngay} className="cot" style={{ height: `${(n.so / lonNhat) * 100}%` }} title={`${n.ngay}: ${n.so} lượt`} />)}
            </div>
            <p className="phu nho-chu">{kq.tu} → {kq.den}</p>
          </div>
          <div className="hai-cot-lon">
            <div className="the khung-bang" tabIndex={0} role="region" aria-label={`Bảng theo ${TG.coSo}, cuộn ngang được`}>
              <div className="the-dau"><h2>Theo {TG.coSo}</h2></div>
              {theoAp.length === 0 ? <p className="phu" style={{ padding: '0 20px 16px' }}>Chưa có số liệu.</p> : (
                <table className="bang">
                  <thead><tr><th scope="col">{TG.CoSo}</th><th scope="col" className="so">Người đến</th><th scope="col" className="so">Chạm</th><th scope="col" className="so">Điện thoại</th><th scope="col" className="so">QR</th></tr></thead>
                  <tbody>{theoAp.map(([ten, v]) => <tr key={ten}><td>{ten}</td><td className="so">{so(v.co_nguoi_den ?? 0)}</td><td className="so">{so(v.luot_cham ?? 0)}</td><td className="so">{so(v.mo_trang ?? 0)}</td><td className="so">{so(v.quet_qr ?? 0)}</td></tr>)}</tbody>
                </table>
              )}
            </div>
            <div className="the khung-bang" tabIndex={0} role="region" aria-label="Bảng được xem nhiều, cuộn ngang được">
              <div className="the-dau"><h2>Được xem nhiều</h2></div>
              {kq.xem_nhieu.length === 0 ? <p className="phu" style={{ padding: '0 20px 16px' }}>Chưa có số liệu.</p> : (
                <table className="bang">
                  <thead><tr><th scope="col">Mục</th><th scope="col">Loại</th><th scope="col" className="so">Lượt</th></tr></thead>
                  <tbody>{kq.xem_nhieu.map((x) => <tr key={`${x.loai}-${x.id}`}><td>{x.ten ?? `#${x.id}`}</td><td className="nho-chu">{TEN_LOAI_THONG_KE[x.loai] ?? x.loai}</td><td className="so">{so(x.so)}</td></tr>)}</tbody>
                </table>
              )}
            </div>
          </div>
          <details className="the"><summary>Bảng số liệu theo ngày</summary>
            <table className="bang"><thead><tr><th scope="col">Ngày</th><th scope="col">Loại</th><th scope="col" className="so">Lượt</th></tr></thead>
              <tbody>{kq.theo_ngay.map((r) => <tr key={`${r.ngay}-${r.loai}`}><td>{r.ngay}</td><td>{TEN_LOAI_THONG_KE[r.loai] ?? r.loai}</td><td className="so">{so(r.so)}</td></tr>)}</tbody></table>
          </details>
          {laNguoiDuyet(toi) && (
            <div className="the">
              <h2>Xuất dữ liệu đã đăng</h2>
              <p className="phu">Tệp CSV mở bằng Excel; tệp GeoJSON mở bằng QGIS hoặc các phần mềm bản đồ.</p>
              <div className="hang-nut">
                {[['diem.geojson', 'Điểm bản đồ (GeoJSON)'], ['diem.csv', 'Điểm bản đồ (CSV)'], ['san-pham.csv', 'Sản phẩm, OCOP (CSV)'], ['noi-dung.csv', 'Bài viết, sách (CSV)']].map(([t, n]) => (
                  <button key={t} type="button" className="nut phu-nut nho" disabled={!!taiVe} onClick={() => xuat(t!)}><BieuTuong ten="taiVe" /> {taiVe === t ? 'Đang tải…' : n}</button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

// ======================= Tuyến tham quan =======================
export function TrangTuyen() {
  const { api, toi } = useUngDung();
  const dsAp = useAp();
  const [ds, setDs] = useState<Tuyen[] | null>(null);
  const [loi, setLoi] = useState('');
  const [tb, setTb] = useState('');
  const [sua, setSua] = useState<Tuyen | 'moi' | null>(null);
  const duocSua = laNguoiDuyet(toi);
  const tai = () => api.tuyen().then(setDs).catch((e) => setLoi((e as Error).message));
  useEffect(() => { tai(); }, [api]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section>
      <DauTrang tieuDe="Tuyến tham quan" moTa="Nối các điểm trên bản đồ thành hành trình gợi ý cho khách; tuyến công khai hiện trên màn hình và điện thoại.">
        {duocSua && <button type="button" className="nut chinh" onClick={() => setSua('moi')}><BieuTuong ten="them" /> Thêm tuyến</button>}
      </DauTrang>
      <ThongBao tb={tb} />
      <BaoLoi loi={loi} />
      {!ds && !loi && <DangTai />}
      {ds && ds.length === 0 && <Rong tieuDe="Chưa có tuyến nào." />}
      {ds && ds.length > 0 && (
        <div className="the-ds">
          {ds.map((t) => (
            <article key={t.id} className="the">
              <div className="the-dau"><h2>{t.ten}</h2><span className={`nhan-tt ${t.cong_khai ? 'tt-da_duyet' : 'tt-nhap'}`}>{t.cong_khai ? 'Công khai' : 'Chưa công khai'}</span></div>
              <p className="phu nho-chu">{t.ap_ten ?? `Toàn ${TG.capTren}`}{t.thoi_luong ? ` · ${t.thoi_luong}` : ''}</p>
              <ol className="ds-tuyen">{t.diem.map((d) => <li key={d.id}>{d.ten}{!d.da_dang && <span className="canh-bao-chu"> (chưa đăng, sẽ ẩn)</span>}</li>)}</ol>
              {duocSua && <div className="hang-nut">
                <button type="button" className="nut phu-nut nho" onClick={() => setSua(t)}><BieuTuong ten="sua" /> Sửa</button>
                <button type="button" className="nut phu-nut nho" onClick={async () => { await api.suaTuyen(t.id, { cong_khai: !t.cong_khai }); setTb(t.cong_khai ? 'Đã ẩn tuyến.' : 'Đã công khai tuyến.'); tai(); }}>{t.cong_khai ? 'Ẩn tuyến' : 'Công khai'}</button>
              </div>}
            </article>
          ))}
        </div>
      )}
      {sua && <BieuMauTuyen ban={sua === 'moi' ? null : sua} dsAp={dsAp} onDong={() => setSua(null)} onXong={() => { setSua(null); setTb('Đã lưu tuyến.'); tai(); }} />}
    </section>
  );
}

function BieuMauTuyen(p: { ban: Tuyen | null; dsAp: Ap[]; onDong: () => void; onXong: () => void }) {
  const { api } = useUngDung();
  const bm = useBieuMau();
  const [b, setB] = useState<TuyenVao>(p.ban ?? { ten: '', mo_ta: '', ap_id: null, ds_diem: [], thoi_luong: '', cong_khai: false, thu_tu: 0 });
  const [dsDiem, setDsDiem] = useState<{ id: number; ten: string }[]>([]);
  useEffect(() => { api.diem.ds({ trang_thai: 'da_duyet', so_luong: 100 }).then((d) => setDsDiem(d.muc.map((x) => ({ id: x.id, ten: x.ten })))).catch(() => undefined); }, [api]);
  const ten = (id: number) => dsDiem.find((d) => d.id === id)?.ten ?? p.ban?.diem.find((d) => Number(d.id) === id)?.ten ?? `#${id}`;
  const doiCho = (i: number, j: number) => { const ds = [...b.ds_diem]; [ds[i], ds[j]] = [ds[j]!, ds[i]!]; setB({ ...b, ds_diem: ds }); };
  async function gui(e: FormEvent) {
    e.preventDefault();
    if (!bm.kiem({ ...(b.ten.trim().length < 3 ? { ten: 'Tên tuyến từ 3 ký tự' } : {}), ...(b.ds_diem.length < 2 ? { diem: 'Tuyến cần ít nhất 2 điểm' } : {}) })) return;
    await bm.luu(async () => {
      const vao = { ...b, ten: b.ten.trim(), ds_diem: b.ds_diem.map(Number) };
      if (p.ban) await api.suaTuyen(p.ban.id, vao); else await api.themTuyen(vao);
      p.onXong();
    });
  }
  return (
    <HopThoai mo rong tieuDe={p.ban ? 'Sửa tuyến' : 'Thêm tuyến'} onDong={p.onDong}>
      <form onSubmit={gui} noValidate>
        {bm.baoLoi('chung')}
        <O id="ten" nhan="Tên tuyến" batBuoc baoLoi={bm.baoLoi('ten')}><input id="bm-ten" value={b.ten} maxLength={200} onChange={(e) => setB({ ...b, ten: e.target.value })} {...bm.aria('ten')} /></O>
        <O id="mo_ta" nhan="Giới thiệu"><textarea id="bm-mo_ta" rows={3} value={b.mo_ta} maxLength={5000} onChange={(e) => setB({ ...b, mo_ta: e.target.value })} /></O>
        <div className="hai-cot">
          <O id="ap" nhan={TG.CoSo}><select id="bm-ap" value={b.ap_id ?? ''} onChange={(e) => setB({ ...b, ap_id: e.target.value ? Number(e.target.value) : null })}><option value="">Toàn {TG.capTren}</option>{p.dsAp.map((a) => <option key={a.id} value={a.id}>{a.ten}</option>)}</select></O>
          <O id="tl" nhan="Thời lượng gợi ý"><input id="bm-tl" value={b.thoi_luong} maxLength={100} placeholder="Ví dụ: nửa ngày" onChange={(e) => setB({ ...b, thoi_luong: e.target.value })} /></O>
        </div>
        <fieldset className="nhom-o">
          <legend>Các điểm theo thứ tự đi ({b.ds_diem.length})</legend>
          <ol className="ds-chon">
            {b.ds_diem.map((id, i) => (
              <li key={`${id}-${i}`}>{ten(Number(id))}
                <span className="o-nut">
                  <button type="button" className="nut-bt" aria-label="Lên" disabled={i === 0} onClick={() => doiCho(i, i - 1)}><BieuTuong ten="len" /></button>
                  <button type="button" className="nut-bt" aria-label="Xuống" disabled={i === b.ds_diem.length - 1} onClick={() => doiCho(i, i + 1)}><BieuTuong ten="xuong" /></button>
                  <button type="button" className="nut-bt" aria-label="Bỏ điểm" onClick={() => setB({ ...b, ds_diem: b.ds_diem.filter((_, k) => k !== i) })}><BieuTuong ten="xoa" /></button>
                </span>
              </li>
            ))}
          </ol>
          <label htmlFor="bm-diem">Thêm điểm đã đăng</label>
          <select id="bm-diem" value="" onChange={(e) => e.target.value && setB({ ...b, ds_diem: [...b.ds_diem, Number(e.target.value)] })} {...bm.aria('diem')}>
            <option value="">Chọn…</option>
            {dsDiem.filter((d) => !b.ds_diem.map(Number).includes(d.id)).map((d) => <option key={d.id} value={d.id}>{d.ten}</option>)}
          </select>
          {bm.baoLoi('diem')}
        </fieldset>
        <label className="o-chon"><input type="checkbox" checked={b.cong_khai} onChange={(e) => setB({ ...b, cong_khai: e.target.checked })} /> Công khai trên màn hình và điện thoại</label>
        <NutBieuMau dangLuu={bm.dangLuu} onHuy={p.onDong} nhan="Lưu tuyến" />
      </form>
    </HopThoai>
  );
}

// ======================= Đề nghị cập nhật của chủ thể OCOP =======================
const hienGiaTri = (v: unknown, k = '') => (k === 'anh_bia' && typeof v === 'string' && v
  ? <img src={v} alt="Ảnh" className="anh-xem-truoc" />
  : v === true ? 'Có' : v === false ? 'Không' : v == null || v === '' ? '(trống)' : String(v));

export function TrangDeNghi() {
  const { api } = useUngDung();
  const [loc, setLoc] = useState('cho_duyet');
  const [ds, setDs] = useState<DeNghi[] | null>(null);
  const [loi, setLoi] = useState('');
  const [tb, setTb] = useState('');
  const [tuChoi, setTuChoi] = useState<DeNghi | null>(null);
  const [lyDo, setLyDo] = useState('');
  const tai = () => { setDs(null); api.deNghi(loc || undefined).then(setDs).catch((e) => setLoi((e as Error).message)); };
  useEffect(tai, [api, loc]); // eslint-disable-line react-hooks/exhaustive-deps
  async function xuLy(d: DeNghi, dongY: boolean, ly?: string) {
    try { await api.xuLyDeNghi(d.id, dongY, ly); setTb(dongY ? `Đã áp dụng đề nghị cho “${d.ten}”.` : 'Đã từ chối và gửi lý do cho chủ thể.'); tai(); }
    catch (e) { setLoi((e as Error).message); }
  }
  return (
    <section>
      <DauTrang tieuDe="Đề nghị của chủ thể OCOP" moTa="Chủ cơ sở, chủ sản phẩm đề nghị cập nhật giá, mùa vụ, giờ mở cửa, liên hệ… Áp dụng thì thông tin mới hiện ngay." />
      <div className="nhom-chip" role="group" aria-label="Lọc">
        {[['cho_duyet', 'Đang chờ'], ['da_ap_dung', 'Đã áp dụng'], ['tu_choi', 'Đã từ chối'], ['', 'Tất cả']].map(([k, t]) => <button key={t} type="button" className="chip" aria-pressed={loc === k} onClick={() => setLoc(k!)}>{t}</button>)}
      </div>
      <ThongBao tb={tb} />
      <BaoLoi loi={loi} />
      {!ds && !loi && <DangTai />}
      {ds && ds.length === 0 && <Rong tieuDe="Không có đề nghị nào." />}
      {ds?.map((d) => (
        <article key={d.id} className="the">
          <div className="the-dau"><h2>{d.ten}</h2><span className="phu nho-chu">{d.doi_tuong === 'diem' ? 'Điểm bản đồ' : 'Sản phẩm'} · {d.nguoi_gui_ten ?? '—'} · {truoc(d.ngay_tao)}</span></div>
          {d.ghi_chu && <p>“{d.ghi_chu}”</p>}
          <table className="bang">
            <thead><tr><th scope="col">Thông tin</th><th scope="col">Hiện tại</th><th scope="col">Đề nghị</th></tr></thead>
            <tbody>{Object.entries(d.du_lieu_moi).map(([k, v]) => <tr key={k}><th scope="row">{TEN_TRUONG[k] ?? k}</th><td className="nho-chu">{hienGiaTri(d.hien_tai?.[k], k)}</td><td><strong>{hienGiaTri(v, k)}</strong></td></tr>)}</tbody>
          </table>
          {d.trang_thai === 'cho_duyet' ? (
            <div className="hang-nut">
              <button type="button" className="nut chinh nho" onClick={() => xuLy(d, true)}><BieuTuong ten="duyet" /> Áp dụng</button>
              <button type="button" className="nut phu-nut nho" onClick={() => { setTuChoi(d); setLyDo(''); }}><BieuTuong ten="traLai" /> Từ chối</button>
            </div>
          ) : <p className="phu nho-chu">{d.trang_thai === 'da_ap_dung' ? 'Đã áp dụng' : 'Đã từ chối'}{d.nguoi_xu_ly_ten ? ` bởi ${d.nguoi_xu_ly_ten}` : ''}{d.ngay_xu_ly ? `, ${ngayGio(d.ngay_xu_ly)}` : ''}{d.ly_do ? `. Lý do: ${d.ly_do}` : ''}</p>}
        </article>
      ))}
      <HopThoai mo={!!tuChoi} tieuDe="Từ chối đề nghị" onDong={() => setTuChoi(null)}>
        <form onSubmit={(e) => { e.preventDefault(); if (lyDo.trim().length >= 5) { void xuLy(tuChoi!, false, lyDo.trim()); setTuChoi(null); } }}>
          <O id="lydo" nhan="Lý do (chủ thể sẽ thấy)" batBuoc goiY="Ít nhất 5 ký tự"><textarea id="bm-lydo" rows={3} value={lyDo} maxLength={1000} onChange={(e) => setLyDo(e.target.value)} /></O>
          <div className="hang-nut chan-bieu-mau"><button type="button" className="nut phu-nut" onClick={() => setTuChoi(null)}>Hủy</button><button type="submit" className="nut chinh" disabled={lyDo.trim().length < 5}>Từ chối</button></div>
        </form>
      </HopThoai>
    </section>
  );
}

/** Trang của chủ thể OCOP: xem mục của mình, gửi đề nghị cập nhật. */
export function TrangCuaToi() {
  const { api } = useUngDung();
  const [kq, setKq] = useState<{ diem: MucCuaToi[]; san_pham: MucCuaToi[] } | null>(null);
  const [loi, setLoi] = useState('');
  const [tb, setTb] = useState('');
  const [sua, setSua] = useState<{ kieu: 'diem' | 'san_pham'; muc: MucCuaToi } | null>(null);
  const tai = () => api.cuaToi().then(setKq).catch((e) => setLoi((e as Error).message));
  useEffect(() => { tai(); }, [api]); // eslint-disable-line react-hooks/exhaustive-deps
  const the = (kieu: 'diem' | 'san_pham', m: MucCuaToi) => {
    const dn = m.de_nghi_cuoi;
    return (
      <article key={`${kieu}-${m.id}`} className="the">
        <div className="the-dau"><h3>{m.ten}</h3><NhanTrangThai tt={m.trang_thai} /></div>
        <dl className="ds-thong-tin">
          {kieu === 'san_pham' ? <><dt>Giá tham khảo</dt><dd>{m.gia_tham_khao || '—'}</dd><dt>Mùa vụ</dt><dd>{m.mua_vu || '—'}</dd></> : <><dt>Địa chỉ</dt><dd>{m.dia_chi || '—'}</dd><dt>Giờ mở cửa</dt><dd>{m.gio_mo_cua || '—'}</dd></>}
          <dt>Liên hệ</dt><dd>{m.lien_he || '—'} {m.cong_khai_lien_he ? '(công khai)' : '(không công khai)'}</dd>
        </dl>
        {dn && <p className="phu nho-chu">Đề nghị gần nhất: {({ cho_duyet: 'đang chờ xử lý', da_ap_dung: 'đã áp dụng', tu_choi: 'bị từ chối', huy: 'đã hủy' } as Record<string, string>)[dn.trang_thai]} ({truoc(dn.ngay_tao)}){dn.ly_do ? `. Lý do: ${dn.ly_do}` : ''}</p>}
        <button type="button" className="nut phu-nut nho" disabled={dn?.trang_thai === 'cho_duyet'} onClick={() => setSua({ kieu, muc: m })}><BieuTuong ten="sua" /> Đề nghị cập nhật</button>
      </article>
    );
  };
  return (
    <section>
      <DauTrang tieuDe="Cơ sở, sản phẩm của tôi" moTa={`Thông tin đang hiện trên màn hình ${TG.coSo} và điện thoại. Khi cần thay đổi, gửi đề nghị để ${TG.capTren} xem và áp dụng.`} />
      <ThongBao tb={tb} />
      <BaoLoi loi={loi} />
      {!kq && !loi && <DangTai />}
      {kq && kq.diem.length + kq.san_pham.length === 0 && <Rong tieuDe="Tài khoản chưa được gắn với cơ sở, sản phẩm nào." moTa={`Liên hệ quản trị ${TG.capTren} để được gắn.`} />}
      {kq && kq.san_pham.length > 0 && <><h2>Sản phẩm</h2><div className="the-ds">{kq.san_pham.map((m) => the('san_pham', m))}</div></>}
      {kq && kq.diem.length > 0 && <><h2>Cơ sở, điểm trên bản đồ</h2><div className="the-ds">{kq.diem.map((m) => the('diem', m))}</div></>}
      {sua && <BieuMauDeNghi kieu={sua.kieu} muc={sua.muc} onDong={() => setSua(null)} onXong={() => { setSua(null); setTb('Đã gửi đề nghị. Bạn sẽ thấy kết quả tại đây.'); tai(); }} />}
    </section>
  );
}

function BieuMauDeNghi(p: { kieu: 'diem' | 'san_pham'; muc: MucCuaToi; onDong: () => void; onXong: () => void }) {
  const { api } = useUngDung();
  const bm = useBieuMau();
  const truong = p.kieu === 'diem'
    ? ['dia_chi', 'gio_mo_cua', 'phi_tham_quan', 'gui_xe', 'lien_he', 'mo_ta', 'noi_bat', 'duong_vao'] : ['gia_tham_khao', 'mua_vu', 'lien_he', 'mo_ta'];
  const [b, setB] = useState<Record<string, string | boolean | null>>(() => Object.fromEntries([...truong, 'cong_khai_lien_he', 'anh_bia'].map((t) => [t, (p.muc as unknown as Record<string, string | boolean | null>)[t] ?? (t === 'anh_bia' ? null : '')])));
  const [ghiChu, setGhiChu] = useState('');
  async function gui(e: FormEvent) {
    e.preventDefault();
    const doi = Object.fromEntries(Object.entries(b).filter(([k, v]) => v !== ((p.muc as unknown as Record<string, unknown>)[k] ?? (k === 'anh_bia' ? null : ''))));
    if (!bm.kiem(Object.keys(doi).length ? {} : { chung: 'Chưa có thông tin nào thay đổi' })) return;
    await bm.luu(async () => { await api.guiDeNghi({ doi_tuong: p.kieu, id: p.muc.id, du_lieu_moi: doi, ghi_chu: ghiChu.trim() || undefined }); p.onXong(); });
  }
  return (
    <HopThoai mo tieuDe={`Đề nghị cập nhật: ${p.muc.ten}`} onDong={p.onDong}>
      <form onSubmit={gui} noValidate>
        {bm.baoLoi('chung')}
        {truong.map((t) => (
          <O key={t} id={t} nhan={TEN_TRUONG[t]!}>
            {t === 'mo_ta' || t === 'noi_bat' || t === 'duong_vao' ? <textarea id={`bm-${t}`} rows={t === 'mo_ta' ? 4 : 3} value={String(b[t] ?? '')} onChange={(e) => setB({ ...b, [t]: e.target.value })} />
              : <input id={`bm-${t}`} value={String(b[t] ?? '')} onChange={(e) => setB({ ...b, [t]: e.target.value })} />}
          </O>
        ))}
        <ChonAnh nhan="Ảnh đại diện" giaTri={(b.anh_bia as string | null) ?? null} onDoi={(anh) => setB({ ...b, anh_bia: anh })} goiY="Ảnh mới chỉ hiện ra sau khi cán bộ duyệt." />
        <label className="o-chon"><input type="checkbox" checked={!!b.cong_khai_lien_he} onChange={(e) => setB({ ...b, cong_khai_lien_he: e.target.checked })} /> Đồng ý công khai số liên hệ</label>
        <O id="ghichu" nhan="Ghi chú cho cán bộ"><input id="bm-ghichu" value={ghiChu} maxLength={1000} onChange={(e) => setGhiChu(e.target.value)} /></O>
        <NutBieuMau dangLuu={bm.dangLuu} onHuy={p.onDong} nhan="Gửi đề nghị" />
      </form>
    </HopThoai>
  );
}

// ======================= Nút mã QR dùng ở trang điểm, sản phẩm, ấp =======================
export function NutQr({ kieu, id, ten }: { kieu: 'diem' | 'san-pham' | 'noi-dung' | 'ap'; id: string | number; ten: string }) {
  const { api } = useUngDung();
  const [anh, setAnh] = useState<{ url: string; duong: string | null } | null>(null);
  const [loi, setLoi] = useState('');
  async function mo() {
    try { const r = await api.taiTep(`/quan-tri/qr/${kieu}/${id}`); setAnh({ url: URL.createObjectURL(r.blob), duong: r.duongDan }); }
    catch (e) { setLoi((e as Error).message); }
  }
  return (
    <>
      <button type="button" className="nut-bt" aria-label={`Mã QR của ${ten}`} title="Mã QR" onClick={mo}><BieuTuong ten="qr" /></button>
      {loi && <span className="an" role="alert">{loi}</span>}
      <HopThoai mo={!!anh} tieuDe={`Mã QR: ${ten}`} onDong={() => { if (anh) URL.revokeObjectURL(anh.url); setAnh(null); }}>
        {anh && (
          <div className="khung-qr">
            <img src={anh.url} alt={`Mã QR dẫn tới ${ten}`} width={280} height={280} />
            <p className="nho-chu">{anh.duong}</p>
            <p className="phu">In và dán tại điểm, quầy sản phẩm hoặc nhà văn hóa. Người dân quét bằng camera điện thoại để mở trang.</p>
            <div className="hang-nut">
              <a className="nut chinh" href={anh.url} download={`qr-${kieu}-${id}.svg`}><BieuTuong ten="taiVe" /> Tải tệp để in</a>
            </div>
          </div>
        )}
      </HopThoai>
    </>
  );
}

// ======================= Giao điểm, sản phẩm cho chủ thể OCOP tự đề nghị cập nhật =======================
export function NutChuThe({ kieu, id, ten, hienTai, onXong }: {
  kieu: 'diem' | 'san-pham'; id: number; ten: string; hienTai: { id: string | null; ten: string | null }; onXong: () => void;
}) {
  const { api } = useUngDung();
  const [mo, setMo] = useState(false);
  const [ds, setDs] = useState<{ id: string; ho_ten: string; ap_ten: string | null }[] | null>(null);
  const [chon, setChon] = useState(hienTai.id ?? '');
  const [loiTai, setLoiTai] = useState('');
  const bm = useBieuMau();
  useEffect(() => {
    if (!mo) return;
    setChon(hienTai.id ?? '');
    setDs(null); setLoiTai('');
    api.nguoiDung('chu_the_ocop').then(setDs).catch((e) => setLoiTai((e as Error).message));
  }, [mo, api, hienTai.id]);
  async function luu(e: FormEvent) {
    e.preventDefault();
    await bm.luu(async () => { await api.ganChuThe(kieu, id, chon || null); setMo(false); onXong(); });
  }
  return (
    <>
      <button type="button" className="nut nho phu-nut" onClick={() => setMo(true)}>
        Chủ thể{hienTai.ten ? `: ${hienTai.ten}` : ''}<span className="an"> của {ten}</span>
      </button>
      <HopThoai mo={mo} tieuDe={`Tài khoản chủ thể: ${ten}`} onDong={() => setMo(false)}>
        <form onSubmit={luu} noValidate>
          <BaoLoi loi={loiTai || bm.loi.chung || ''} />
          <p className="phu">Chủ thể được giao có thể tự gửi đề nghị cập nhật mô tả, giờ mở cửa, giá, liên hệ, ảnh. Mọi đề nghị đều qua cán bộ duyệt trước khi hiện ra.</p>
          {ds === null ? (!loiTai && <DangTai />) : ds.length === 0
            ? <p className="canh-bao-chu">Chưa có tài khoản chủ thể OCOP. Nhờ kỹ thuật tạo tài khoản với vai trò “Chủ thể OCOP”, người đó đăng nhập một lần rồi mới giao được.</p>
            : (
              <O id="chuthe" nhan="Tài khoản chủ thể">
                <select id="bm-chuthe" value={chon} onChange={(e) => setChon(e.target.value)}>
                  <option value="">Chưa giao</option>
                  {ds.map((u) => <option key={u.id} value={u.id}>{u.ho_ten}{u.ap_ten ? ` (${u.ap_ten})` : ''}</option>)}
                </select>
              </O>
            )}
          <NutBieuMau dangLuu={bm.dangLuu} onHuy={() => setMo(false)} nhan="Lưu" />
        </form>
      </HopThoai>
    </>
  );
}

const BAUD = [9600, 19200, 38400, 57600, 115200, 230400, 256000, 460800];
const LA_HEX = (s: string) => /^ *([0-9A-Fa-f]{2} *)*$/.test(s);
/** Cổng serial hợp lệ (trùng quy tắc của máy chủ); không nhận cổng gỡ lỗi hệ thống như ttyFIQ. */
const LA_CONG = (s: string) => /^\/dev\/tty(S|ACM|USB|WCH|GS|HS|AMA|MSM)[0-9]{1,3}$/.test(s);

/** Kết nối radar (kỹ thuật): cổng serial trên bo hoặc USB, tốc độ, giao thức, lệnh hỏi và mẫu trả lời dạng hex. */
function KetNoiRadar({ nb, doiNb, baoLoi }: {
  nb: CauHinhManHinh['nhan_biet']; doiNb: (m: Partial<CauHinhManHinh['nhan_biet']>) => void; baoLoi: (k: string) => ReactNode;
}) {
  const cong = nb.cong ?? '';
  const loaiCong = cong === '' ? '' : cong === 'usb' ? 'usb' : 'bo_mach';
  return (
    <details className="khung-goi-y" open={!!cong || !!nb.baud || (nb.giao_thuc ?? 'tu_dong') !== 'tu_dong' || !!nb.lenh_hoi_hex || !!nb.mau_co_hex || !!nb.mau_khong_hex || Object.keys(loiKetNoiRadar(nb)).length > 0}>
      <summary>Kết nối radar (kỹ thuật viên)</summary>
      <p className="goi-y">Để Tự dò thì màn hình thử lần lượt các cổng serial trên bo mạch, rồi bộ chuyển USB, ở tốc độ 9600, 115200, 256000 (nhận LD2410 hoặc mẫu hex đã khai báo). Trên cổng bo mạch, màn hình gửi lệnh hỏi đã khai báo, để trống thì gửi F0; trên USB chỉ gửi khi có khai báo lệnh hỏi. Kỹ thuật viên cũng thử và lưu được ngay trên màn hình (Cài đặt › Thử cổng radar); ô nào điền ở đây thì ô đó được ưu tiên hơn giá trị lưu trên màn hình.</p>
      <div className="hai-cot">
        <O id="cong" nhan="Cổng">
          <select id="bm-cong" value={loaiCong} onChange={(e) => doiNb({ cong: e.target.value === '' ? '' : e.target.value === 'usb' ? 'usb' : '/dev/ttyS3' })}>
            <option value="">Tự dò</option>
            <option value="bo_mach">Cổng serial trên bo mạch</option>
            <option value="usb">Bộ chuyển USB–UART</option>
          </select>
        </O>
        {loaiCong === 'bo_mach' && (
          <O id="duong-cong" nhan="Đường dẫn cổng" goiY="Theo vị trí cáp trên bo, ví dụ /dev/ttyS3 (COMA–COMD trên công cụ của hãng)." baoLoi={baoLoi('duong-cong')}>
            <input id="bm-duong-cong" value={cong} maxLength={30} onChange={(e) => doiNb({ cong: e.target.value.trim() })} />
          </O>
        )}
        <O id="baud" nhan="Tốc độ (baud)">
          <select id="bm-baud" value={nb.baud ?? 0} onChange={(e) => doiNb({ baud: Number(e.target.value) })}>
            <option value={0}>Tự dò</option>
            {BAUD.map((b) => <option key={b} value={b}>{b.toLocaleString('vi-VN')}</option>)}
          </select>
        </O>
        <O id="giao-thuc" nhan="Giao thức">
          <select id="bm-giao-thuc" value={nb.giao_thuc ?? 'tu_dong'} onChange={(e) => doiNb({ giao_thuc: e.target.value as CauHinhManHinh['nhan_biet']['giao_thuc'] })}>
            <option value="tu_dong">Tự dò</option>
            <option value="ld2410">HLK-LD2410 (khung nhị phân)</option>
            <option value="dong_chu">Dòng chữ (ON/OFF, 1/0…)</option>
            <option value="mau_hex">Theo mẫu hex bên dưới</option>
          </select>
        </O>
        <O id="lenh-hoi" nhan="Lệnh hỏi định kỳ (hex)" goiY={!cong && nb.lenh_hoi_hex?.trim() ? 'Cổng đang để Tự dò: lệnh chỉ được gửi nếu màn hình đã lưu cổng; nên chọn cổng.' : 'Chỉ điền khi module phải được hỏi mới trả lời, ví dụ F0.'} baoLoi={baoLoi('lenh-hoi')}>
          <input id="bm-lenh-hoi" value={nb.lenh_hoi_hex ?? ''} maxLength={120} placeholder="F0" onChange={(e) => doiNb({ lenh_hoi_hex: e.target.value.toUpperCase() })} />
        </O>
        <O id="chu-ky" nhan="Chu kỳ hỏi (ms)" goiY="Từ 200 đến 10.000; để trống là 1.000." baoLoi={baoLoi('chu-ky')}>
          <input id="bm-chu-ky" type="number" min={200} max={10000} step={100} value={nb.chu_ky_hoi_ms ?? ''} placeholder="1000" onChange={(e) => doiNb({ chu_ky_hoi_ms: e.target.value === '' ? undefined : Number(e.target.value) })} />
        </O>
        <O id="mau-co" nhan="Mẫu trả lời khi CÓ người (hex)" goiY="Nhiều mẫu cách nhau dấu |" baoLoi={baoLoi('mau-co')}>
          <input id="bm-mau-co" value={nb.mau_co_hex ?? ''} maxLength={200} onChange={(e) => doiNb({ mau_co_hex: e.target.value.toUpperCase() })} />
        </O>
        <O id="mau-khong" nhan="Mẫu trả lời khi KHÔNG có người (hex)" baoLoi={baoLoi('mau-khong')}>
          <input id="bm-mau-khong" value={nb.mau_khong_hex ?? ''} maxLength={200} onChange={(e) => doiNb({ mau_khong_hex: e.target.value.toUpperCase() })} />
        </O>
      </div>
    </details>
  );
}

/** Kiểm tra các ô kết nối radar trước khi lưu; trả về lỗi theo id ô. */
export function loiKetNoiRadar(nb: CauHinhManHinh['nhan_biet']): Record<string, string> {
  const loi: Record<string, string> = {};
  if (nb.cong && nb.cong !== 'usb' && !LA_CONG(nb.cong)) loi['duong-cong'] = 'Đường dẫn dạng /dev/ttyS3 (ttyS, ttyACM, ttyUSB…).';
  const ck = nb.chu_ky_hoi_ms ?? 1000;
  if (!Number.isInteger(ck) || ck < 200 || ck > 10000) loi['chu-ky'] = 'Chu kỳ từ 200 đến 10.000 ms.';
  if (nb.lenh_hoi_hex && !LA_HEX(nb.lenh_hoi_hex)) loi['lenh-hoi'] = 'Chỉ gồm cặp chữ số hex, ví dụ F0 hoặc FD FC 01.';
  for (const [k, v] of [['mau-co', nb.mau_co_hex], ['mau-khong', nb.mau_khong_hex]] as const) {
    if (v && !v.split('|').every((m) => LA_HEX(m.trim()))) loi[k] = 'Mỗi mẫu gồm cặp chữ số hex, các mẫu cách nhau dấu |.';
  }
  return loi;
}

/** Cấu hình thang tương tác 5 tầng: vùng xa, vùng gần, thời gian chuyển tầng, chế độ đông người, thử nghiệm. */
function CauHinhNamTang({ tt, doiTt, baoLoi, aria }: {
  tt: CauHinhTuongTac; doiTt: (m: Partial<CauHinhTuongTac>) => void; baoLoi: (k: string) => ReactNode; aria: (k: string) => Record<string, unknown>;
}) {
  const soO = (id: keyof CauHinhTuongTac, nhan: string, min: number, max: number, goiY?: string) => (
    <O id={id} nhan={nhan} goiY={goiY}><input id={`bm-${id}`} type="number" min={min} max={max} value={tt[id] as number}
      onChange={(e) => doiTt({ [id]: Math.min(max, Math.max(min, Number(e.target.value))) } as Partial<CauHinhTuongTac>)} /></O>
  );
  return (
    <fieldset className="nhom-o">
      <legend>Tương tác 5 tầng</legend>
      <label className="o-chon"><input type="checkbox" checked={tt.bat} onChange={(e) => doiTt({ bat: e.target.checked })} /> Dùng thang 5 tầng: Nghỉ → Thu hút → Mời → Đang dùng → Tạm biệt</label>
      {tt.bat ? (
        <>
          <p className="goi-y">Ở <strong>vùng xa</strong> màn hình sáng lên, hiện nội dung chữ to (Thu hút). Đến <strong>vùng gần</strong> và đứng yên
            vài giây thì chào và mời chạm (Mời). Cần ứng dụng màn hình 1.3.0 trở lên; bản cũ hơn vẫn chạy theo cách cũ (có người là chào).</p>
          <div className="hai-cot">
            <O id="vung_xa_m" nhan={`Vùng xa: ${tt.vung_xa_m.toLocaleString('vi-VN')} m`}>
              <input id="bm-vung_xa_m" type="range" min={1} max={6} step={0.5} value={tt.vung_xa_m} onChange={(e) => doiTt({ vung_xa_m: Number(e.target.value) })} />
            </O>
            <O id="vung_gan" nhan={`Vùng gần: ${tt.vung_gan_m.toLocaleString('vi-VN')} m`} baoLoi={baoLoi('vung_gan')}>
              <input id="bm-vung_gan" type="range" min={0.3} max={3} step={0.1} value={tt.vung_gan_m} onChange={(e) => doiTt({ vung_gan_m: Number(e.target.value) })} {...aria('vung_gan')} />
            </O>
            {soO('o_yen_giay', 'Đứng yên bao lâu thì mời (giây)', 0, 10)}
            {soO('giu_sau_roi_giay', 'Giữ nội dung khi người rời đi (giây)', 3, 120)}
            {soO('tam_biet_giay', 'Không chạm bao lâu thì tạm biệt (giây)', 10, 600)}
            {soO('nghi_sau_giay', 'Vắng bao lâu thì về tầng Nghỉ (giây)', 10, 1800)}
            {soO('chao_cach_phut', 'Không chào lặp trong (phút)', 0, 60, '0: lần nào có người đến gần cũng chào.')}
            {soO('dong_nguoi_phut', 'Có người liên tục bao lâu thì coi là đông người (phút)', 0, 120, '0: không tự bật, chỉ bật theo lịch họp hoặc giữ góc 5 giây.')}
            {soO('het_dong_nguoi_phut', 'Vắng bao lâu thì hết chế độ đông người (phút)', 1, 120)}
          </div>
          <label className="o-chon"><input type="checkbox" checked={tt.giam_sang} onChange={(e) => doiTt({ giam_sang: e.target.checked })} /> Giảm sáng đèn nền ở tầng Nghỉ (tiết kiệm điện, đỡ chói ban tối)</label>
          <label className="o-chon"><input type="checkbox" checked={tt.luan_phien_cho} onChange={(e) => doiTt({ luan_phien_cho: e.target.checked })} /> Luân phiên nội dung chờ theo ngày (A: lịch và tin · B: OCOP, điểm đến · C: dịch vụ, giờ mở cửa) để so sánh lượt dừng lại</label>
          <label className="o-chon"><input type="checkbox" checked={tt.nhat_ky_thu} onChange={(e) => doiTt({ nhat_ky_thu: e.target.checked })} /> Ghi nhật ký thử nghiệm (thời điểm, tầng, khoảng cách; không có hình ảnh; tự xóa sau 30 ngày)</label>
        </>
      ) : <p className="goi-y">Đang dùng cách cũ: có người trong khoảng cách nhận biết là chào, vắng thì về chờ sau thời gian chờ.</p>}
    </fieldset>
  );
}

/** Tình trạng đọc thành tiếng của màn hình (ứng dụng Android 1.4.0 trở lên báo về). */
function chuGiongDoc(tt: string | undefined, phienBan: string | undefined) {
  switch (tt) {
    case 'san_sang': return 'Sẵn sàng';
    case 'dang_khoi_dong': return 'Đang khởi động';
    case 'may_chu': return 'Máy chưa có giọng tiếng Việt, đang nhờ máy chủ đọc';
    case 'khong_co_giong_viet': return 'Chưa có giọng tiếng Việt: cài "Dịch vụ lời nói của Google" và tải giọng Tiếng Việt';
    case 'khong_co_bo_doc': return 'Máy chưa có bộ đọc văn bản: cài "Dịch vụ lời nói của Google"';
    case 'trinh_duyet': return 'Dùng giọng của trình duyệt';
    case undefined: return phienBan?.startsWith('android-') ? 'Ứng dụng bản cũ chưa đọc được: cập nhật lên 1.4.0' : '—';
    default: return tt?.startsWith('may_chu_loi:') ? `Đang nhờ máy chủ đọc nhưng màn hình phát lỗi (${tt.slice(12)})` : tt;
  }
}
