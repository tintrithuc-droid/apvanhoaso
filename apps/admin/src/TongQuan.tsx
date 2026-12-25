import { useEffect, useState } from 'react';
import { TG } from './CauHinhContext';
import { useUngDung } from './ApContext';
import { BieuTuong } from './BieuTuong';
import { BaoLoi, DangTai, DauTrang, NhanTrangThai, Rong, TheSo } from './ThanhPhan';
import { so, truoc, ngay, type DongTongQuan, type HoSoAp, type TongQuan, type TrangThai } from './kieu';

/** Mức hoàn thiện dữ liệu của một ấp theo 5 tiêu chí, dùng để xã theo dõi tiến độ tạo lập dữ liệu đầu kỳ. */
export function tieuChi(a: DongTongQuan) {
  return [
    { ten: `Có giới thiệu ${TG.coSo}`, dat: a.co_gioi_thieu },
    { ten: 'Có vị trí Nhà văn hóa', dat: a.co_vi_tri },
    { ten: 'Có bài viết đã đăng', dat: a.noi_dung_da_dang > 0 },
    { ten: 'Có điểm trên bản đồ', dat: a.diem_da_dang > 0 },
    { ten: 'Có sản phẩm đặc trưng', dat: a.san_pham_da_dang > 0 },
  ];
}
function MucHoanThien({ a }: { a: DongTongQuan }) {
  const tc = tieuChi(a);
  const dat = tc.filter((t) => t.dat).length;
  return (
    <div className="muc-ht">
      <meter min={0} max={5} value={dat} low={2} high={4} optimum={5} aria-label={`Hoàn thiện ${dat} trên 5 tiêu chí`} />
      <span className="nho-chu" title={tc.map((t) => `${t.dat ? '✓' : '✗'} ${t.ten}`).join('\n')}>{dat}/5</span>
    </div>
  );
}

export function TongQuanXa() {
  const { api } = useUngDung();
  const [tq, setTq] = useState<TongQuan | null>(null);
  const [loi, setLoi] = useState('');
  useEffect(() => { api.tongQuan().then(setTq).catch((e) => setLoi((e as Error).message)); }, [api]);
  if (loi) return <BaoLoi loi={loi} />;
  if (!tq?.tong) return <DangTai />;
  const t = tq.tong;
  const choLau = t.cho_lau_nhat ? (Date.now() - new Date(t.cho_lau_nhat).getTime()) / 86400000 : 0;
  const daDu = tq.ap.filter((a) => tieuChi(a).every((c) => c.dat)).length;
  return (
    <section aria-labelledby="tieu-de-trang">
      <DauTrang tieuDe={`Tổng quan toàn ${TG.capTren}`} moTa={`Cập nhật lúc ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} · ${tq.ap.length} ${TG.coSo}`} />
      <div className="luoi-so">
        <TheSo nhan="Chờ duyệt" gia={so(t.cho_duyet)} bieuTuong="hangCho" mau="o2" href="#/hang-cho"
          phu={t.cho_duyet ? `Chờ lâu nhất ${truoc(t.cho_lau_nhat)}${choLau > 2 ? ' – cần xử lý' : ''}` : 'Không có việc tồn'} />
        <TheSo nhan="Bài viết đang hiển thị" gia={so(t.noi_dung_da_dang - t.sach_da_dang)} bieuTuong="noiDung" mau="o1" href="#/noi-dung" phu={`${so(t.noi_dung_chung)} mục dùng chung toàn ${TG.capTren}`} />
        <TheSo nhan="Sách điện tử" gia={so(t.sach_da_dang)} bieuTuong="sach" mau="o3" href="#/sach" />
        <TheSo nhan="Điểm trên bản đồ" gia={so(t.diem_da_dang)} bieuTuong="diem" mau="o5" href="#/diem" />
        <TheSo nhan="Sản phẩm" gia={so(t.san_pham_da_dang)} bieuTuong="sanPham" mau="o6" href="#/san-pham" phu={`${so(t.ocop_da_dang)} sản phẩm OCOP`} />
      </div>

      <div className="the khung-bang" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang được">
        <div className="the-dau">
          <h2>Tình hình dữ liệu theo {TG.coSo}</h2>
          <p className="phu">{daDu}/{tq.ap.length} {TG.coSo} đạt đủ 5 tiêu chí hoàn thiện dữ liệu. Bấm tên {TG.coSo} để xem hồ sơ.</p>
        </div>
        <table className="bang">
          <caption className="an">Số liệu theo {TG.coSo}</caption>
          <thead>
            <tr>
              <th scope="col">{TG.CoSo}</th><th scope="col">Hoàn thiện</th><th scope="col" className="so">Bài viết</th>
              <th scope="col" className="so">Điểm</th><th scope="col" className="so">Sản phẩm</th>
              <th scope="col" className="so">Chờ duyệt</th><th scope="col" className="so">Bị trả lại</th><th scope="col">Cập nhật cuối</th>
            </tr>
          </thead>
          <tbody>
            {tq.ap.map((a) => (
              <tr key={a.id}>
                <th scope="row"><a href={`#/ap/${a.id}`}>{a.ten}</a></th>
                <td><MucHoanThien a={a} /></td>
                <td className="so">{a.noi_dung_da_dang}</td>
                <td className="so">{a.diem_da_dang}</td>
                <td className="so">{a.san_pham_da_dang}</td>
                <td className="so">{a.cho_duyet ? <span className="dem-nho cam">{a.cho_duyet}</span> : 0}</td>
                <td className="so">{a.tra_lai ? <span className="dem-nho do">{a.tra_lai}</span> : 0}</td>
                <td className="nho-chu">{a.cap_nhat_cuoi ? ngay(a.cap_nhat_cuoi) : <span className="phu">Chưa có</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Cắt đoạn đầu cho gọn, không để thừa dấu câu trước dấu ba chấm. */
export function rutGon(t: string, toiDa: number): string {
  const dau = t.split('\n')[0]!;
  return dau.length <= toiDa ? dau : `${dau.slice(0, toiDa).replace(/[\s.,;:]+\S*$/, '')}…`;
}

interface Viec { kieu: string; duong: string; ten: string; tt: TrangThai; ly_do: string | null; ngay_sua: string }

export function ApCuaToi() {
  const { api, toi } = useUngDung();
  const [hs, setHs] = useState<HoSoAp | null>(null);
  const [tq, setTq] = useState<DongTongQuan | null>(null);
  const [viec, setViec] = useState<Viec[] | null>(null);
  const [loi, setLoi] = useState('');
  useEffect(() => {
    if (!toi.ap_id) return;
    (async () => {
      try {
        const [h, t, n, d, s] = await Promise.all([
          api.hoSoAp(toi.ap_id!), api.tongQuan(), api.noiDung.ds({ so_luong: 100 }), api.diem.ds({ so_luong: 100 }), api.sanPham.ds({ so_luong: 100 }),
        ]);
        setHs(h); setTq(t.ap[0] ?? null);
        const gom: Viec[] = [
          ...n.muc.map((x) => ({ kieu: x.loai === 'sach' ? 'Sách' : 'Bài viết', duong: x.loai === 'sach' ? 'sach' : 'noi-dung', ten: x.tieu_de, tt: x.trang_thai, ly_do: x.ly_do, ngay_sua: x.ngay_sua })),
          ...d.muc.map((x) => ({ kieu: 'Điểm', duong: 'diem', ten: x.ten, tt: x.trang_thai, ly_do: x.ly_do, ngay_sua: x.ngay_sua })),
          ...s.muc.map((x) => ({ kieu: 'Sản phẩm', duong: 'san-pham', ten: x.ten, tt: x.trang_thai, ly_do: x.ly_do, ngay_sua: x.ngay_sua })),
        ];
        setViec(gom.filter((v) => ['tra_lai', 'nhap', 'cho_duyet'].includes(v.tt)));
      } catch (e) { setLoi((e as Error).message); }
    })();
  }, [api, toi.ap_id]);
  if (!toi.ap_id) return <Rong tieuDe={`Tài khoản chưa được gắn với ${TG.coSo} nào.`} moTa={`Liên hệ quản trị ${TG.capTren} để được phân công ${TG.coSo}.`} />;
  if (loi) return <BaoLoi loi={loi} />;
  if (!hs || !tq || !viec) return <DangTai />;
  const nhom: [TrangThai, string, string][] = [
    ['tra_lai', 'Cần sửa theo góp ý', 'Người duyệt đã trả lại kèm lý do. Sửa rồi gửi duyệt lại.'],
    ['nhap', 'Bản nháp chưa gửi', `Soạn xong thì bấm Gửi duyệt để ${TG.capTren} xem xét.`],
    ['cho_duyet', `Đang chờ ${TG.capTren} duyệt`, 'Không cần làm gì thêm. Kết quả sẽ hiện ở đây.'],
  ];
  const tc = tieuChi(tq);
  return (
    <section aria-labelledby="tieu-de-trang">
      <div className="anh-dau-ap" style={hs.anh_bia ? { backgroundImage: `linear-gradient(90deg, rgb(11 63 72 / 92%) 30%, rgb(11 63 72 / 30%)), url(${hs.anh_bia})` } : undefined}>
        <p className="nho-chu">Trang của {TG.coSo}</p>
        <h1 id="tieu-de-trang">{hs.ten}</h1>
        <p>{hs.gioi_thieu ? rutGon(hs.gioi_thieu, 220) : `Chưa có giới thiệu ${TG.coSo}. Đề nghị ${TG.capTren} cập nhật hồ sơ ${TG.coSo}.`}</p>
      </div>
      <div className="luoi-so">
        <TheSo nhan="Bài viết đang hiển thị" gia={tq.noi_dung_da_dang} bieuTuong="noiDung" mau="o1" href="#/noi-dung" />
        <TheSo nhan="Điểm trên bản đồ" gia={tq.diem_da_dang} bieuTuong="diem" mau="o5" href="#/diem" />
        <TheSo nhan="Sản phẩm" gia={tq.san_pham_da_dang} bieuTuong="sanPham" mau="o6" href="#/san-pham" />
        <TheSo nhan={`Đang chờ ${TG.capTren} duyệt`} gia={tq.cho_duyet} bieuTuong="hangCho" mau="o2" />
      </div>
      <div className="hai-cot-lon">
        <div className="the">
          <div className="the-dau"><h2>Việc cần làm</h2></div>
          {viec.length === 0 && <p className="phu">Không có việc tồn. Hãy bổ sung bài viết mới về hoạt động của {TG.coSo}.</p>}
          {nhom.map(([tt, tieuDe, moTa]) => {
            const ds = viec.filter((v) => v.tt === tt);
            if (!ds.length) return null;
            return (
              <div key={tt} className="nhom-viec">
                <h3>{tieuDe} <span className="dem-nho">{ds.length}</span></h3>
                <p className="phu nho-chu">{moTa}</p>
                <ul className="ds-viec">
                  {ds.map((v, k) => (
                    <li key={k}>
                      <span className="nhan-kieu">{v.kieu}</span>
                      <a href={`#/${v.duong}`}>{v.ten}</a>
                      <NhanTrangThai tt={v.tt} />
                      {v.ly_do && <p className="ly-do"><BieuTuong ten="traLai" co={14} /> {v.ly_do}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
        <div className="the">
          <div className="the-dau"><h2>Mức hoàn thiện dữ liệu</h2></div>
          <ul className="ds-tieu-chi">
            {tc.map((c) => <li key={c.ten} className={c.dat ? 'dat' : 'chua'}><span aria-hidden="true">{c.dat ? '✓' : '○'}</span> {c.ten}<span className="an">{c.dat ? ': đã đạt' : ': chưa đạt'}</span></li>)}
          </ul>
          <div className="the-dau"><h2>Thêm nhanh</h2></div>
          <div className="o-nut doc">
            <a className="nut phu-nut" href="#/noi-dung"><BieuTuong ten="noiDung" /> Viết bài về hoạt động {TG.coSo}</a>
            <a className="nut phu-nut" href="#/diem"><BieuTuong ten="diem" /> Đề xuất điểm lên bản đồ</a>
            <a className="nut phu-nut" href="#/san-pham"><BieuTuong ten="sanPham" /> Đề xuất sản phẩm của {TG.coSo}</a>
          </div>
        </div>
      </div>
    </section>
  );
}
