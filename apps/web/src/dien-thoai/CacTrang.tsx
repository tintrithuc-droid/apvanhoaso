import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { api, ghiSuKien } from '../api';
import { dieuHuong, Lien } from '../dinh-tuyen';
import { TEN_LOAI_DIEM, type Diem, type DonVi, type LoaiDiem, type LoaiNoiDung, type NoiDung, type SanPham, type TrangSach } from '../kieu';
import { DocSach, KeSach } from '@apvhs/sach';
import { useNgonNgu } from '../ngon-ngu';
import { ghiBiaVuaChon, giongSach, layBiaVuaChon } from '../sach';
import { TG } from '../ten-goi';
import { Anh, BieuTuong, KhungTai, NhanSao, useDangDoc, useTai, type TenBieuTuong } from '../thanh-phan';
import {
  bangGio, chuChimBay, chuGioSuKien, chuMoCua, chuNgaySuKien, coTheDoc, docTo, doanVan, dongNoiBat, dsAnhDiem, dungDoc, khoaDangDoc, khoangCachM, ngayVN, suKienCon, suKienDangDien,
  thuVN, timVideo, trangThaiMoCua,
} from '../tien-ich';
import { useViTri } from '../vi-tri';
import { BaoViTri, ChuCach, khoangCachToi, NutViTri } from './ChiDuong';
import { taiLich } from './MangVe';

const BanDo = lazy(() => import('../BanDo').then((m) => ({ default: m.BanDo })));

const TEN_LOAI_ND: Record<LoaiNoiDung, [string, string]> = {
  tin: ['Tin tức', 'News'], lich_su: ['Lịch sử, truyền thống', 'History'], sach: ['Sách điện tử', 'E-books'],
  anh: ['Album ảnh', 'Photos'], video: ['Video', 'Videos'], su_kien: ['Lịch sắp tới', 'Events'],
};
const KHOA_AP = 'apvhs.ap';
const apDaChon = () => { try { return localStorage.getItem(KHOA_AP); } catch { return null; } };

export function DauTrang({ tieuDe, phu, quayLai = true, them }: { tieuDe: string; phu?: string; quayLai?: boolean; them?: ReactNode }) {
  const { t } = useNgonNgu();
  useEffect(() => { document.title = `${tieuDe} – ${TG.donVi || 'Ấp văn hóa số'}`; }, [tieuDe]);
  return (
    <header className="dt-dau">
      {quayLai && (
        <button type="button" className="nut-tron" aria-label={t('quayLai')}
          onClick={() => (window.history.length > 1 ? window.history.back() : dieuHuong('/'))}><BieuTuong ten="trai" /></button>
      )}
      <div className="dt-dau-chu">{phu && <div className="phu">{phu}</div>}<h1>{tieuDe}</h1></div>
      {them}
    </header>
  );
}

export function NutNgonNgu() {
  const { n, t, doi } = useNgonNgu();
  return <button type="button" className="nut-tron nut-chu" onClick={doi} aria-label={t('doiNgonNgu')} lang={n === 'vi' ? 'en' : 'vi'}>{n === 'vi' ? 'EN' : 'VI'}</button>;
}

export function NutChiaSe({ tieuDe }: { tieuDe: string }) {
  const { t } = useNgonNgu();
  const [daChep, setDaChep] = useState(false);
  async function chia() {
    const url = window.location.href.replace(/[?&]qr=1/, '');
    try {
      if (navigator.share) { await navigator.share({ title: tieuDe, url }); return; }
      await navigator.clipboard.writeText(url); setDaChep(true); setTimeout(() => setDaChep(false), 2500);
    } catch { /* người dùng hủy */ }
  }
  return (
    <>
      <button type="button" className="nut-tron" onClick={chia} aria-label={t('chiaSe')}><BieuTuong ten="chiaSe" /></button>
      {daChep && <span className="an" role="status">Đã chép đường dẫn</span>}
    </>
  );
}

export function NutNghe({ vanBan, id }: { vanBan: string; id: number }) {
  const { t } = useNgonNgu();
  const khoa = `nghe-${id}`;
  const dang = useDangDoc() === khoa;
  useEffect(() => () => { if (khoaDangDoc() === khoa) dungDoc(); }, [khoa]);
  if (!coTheDoc()) return null;
  return (
    <button type="button" className={`nut ${dang ? 'nut-phu' : 'nut-chinh'}`} aria-pressed={dang}
      onClick={() => {
        if (dang) { dungDoc(); return; }
        if (docTo(vanBan, 1, undefined, khoa)) ghiSuKien('nghe_doc', id);
      }}>
      <BieuTuong ten={dang ? 'dung' : 'loa'} co={20} /> {dang ? t('dungDoc') : t('ngheDoc')}
    </button>
  );
}

// ======================= Trang chủ =======================
const LOI_TAT: { loai: LoaiNoiDung; khoa: 'tinTuc' | 'lichSu' | 'sach' | 'anhVideo'; bt: TenBieuTuong; o: number }[] = [
  { loai: 'tin', khoa: 'tinTuc', bt: 'tin', o: 1 },
  { loai: 'lich_su', khoa: 'lichSu', bt: 'lichSu', o: 2 },
  { loai: 'sach', khoa: 'sach', bt: 'sach', o: 3 },
  { loai: 'video', khoa: 'anhVideo', bt: 'video', o: 4 },
];

export function TrangChu({ dv }: { dv: DonVi }) {
  const { t, n } = useNgonNgu();
  const ap = apDaChon();
  const dsAp = useTai(() => api.dsAp(), []);
  const tin = useTai(() => api.noiDung({ ap: ap ?? undefined, loai: 'tin', so_luong: 6 }), [ap]);
  const suKien = useTai(() => api.noiDung({ ap: ap ?? undefined, loai: 'su_kien', so_luong: 3 }), [ap]);
  const sp = useTai(() => api.sanPham({ ap: ap ?? undefined }), [ap]);
  const diem = useTai(() => api.diem(), []);
  const tenAp = dsAp.du?.find((a) => a.ma === ap)?.ten;
  useEffect(() => { document.title = dv.ten; }, [dv.ten]);
  const [q, setQ] = useState('');
  const noiBat = tin.du?.find((n) => n.anh_bia) ?? tin.du?.[0];
  return (
    <div className="dt-trang dt-trang-chu">
      <header className="dt-dau">
        <div className="dt-dau-chu">
          <div className="phu">{tenAp ? dv.ten : dv.tinh ?? ''}</div>
          <h1>{tenAp ? `${TG.CoSo} ${tenAp.replace(new RegExp(`^${TG.coSo}\\s+`, 'i'), '')}` : dv.ten}</h1>
        </div>
        <NutNgonNgu />
      </header>
      <form role="search" className="o-tim" onSubmit={(e: FormEvent) => { e.preventDefault(); if (q.trim()) dieuHuong(`/tim?q=${encodeURIComponent(q.trim())}`); }}>
        <BieuTuong ten="tim" co={20} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('goiYTim')} aria-label={t('timKiem')} enterKeyHint="search" />
        <Lien href="/hoi" className="nut-micro" aria-label="Hỏi bằng giọng nói"><BieuTuong ten="micro" co={22} /></Lien>
      </form>
      {/* Giữ chỗ cho thẻ tin nổi bật khi đang tải: các khối bên dưới không bị đẩy xuống khi người dân đang đọc/chạm. */}
      {tin.du === undefined && !tin.loi && <div className="the-noi-bat the-giu-cho" aria-hidden="true" />}
      {noiBat && (
        <Lien href={`/noi-dung/${noiBat.id}`} className="the-noi-bat">
          <Anh src={noiBat.anh_bia} alt="" className="anh-phu-kin" />
          <div className="the-noi-bat-chu">
            <span className="nhan nhan-cam">{t('tinNoiBat')}</span>
            <strong>{noiBat.tieu_de}</strong>
          </div>
        </Lien>
      )}
      {suKien.du && suKien.du.length > 0 && (
        <section aria-labelledby="h-tuan-nay" className="tuan-nay">
          <div className="hang-tieu-de"><h2 id="h-tuan-nay"><BieuTuong ten="lich" co={22} /> {n === 'en' ? 'Coming up' : `Sắp tới ở ${TG.coSo}`}</h2><Lien href="/tin?loai=su_kien">{t('xemTatCa')}</Lien></div>
          <DsNoiDung ds={suKien.du} />
        </section>
      )}
      <div className="luoi-loi-tat">
        {LOI_TAT.map((l) => (
          <Lien key={l.loai} href={`/tin?loai=${l.loai}`} className="loi-tat">
            <span className="o-mau" style={{ background: `var(--o${l.o}-nen)`, color: `var(--o${l.o}-chu)` }}><BieuTuong ten={l.bt} co={28} /></span>
            {t(l.khoa)}
          </Lien>
        ))}
      </div>
      <section aria-labelledby="h-dac-san">
        <div className="hang-tieu-de"><h2 id="h-dac-san">{t('dacSan')}</h2><Lien href="/san-pham">{t('xemTatCa')}</Lien></div>
        <KhungTai tai={sp} giuCho={196}>{(ds) => ds.length === 0 ? <p className="phu">{t('khongCo')}</p> : (
          <ul className="cuon-ngang">
            {ds.slice(0, 10).map((s) => (
              <li key={s.id}><Lien href={`/san-pham/${s.id}`} className="the-sp-nho">
                <Anh src={s.anh_bia} alt="" className="anh-sp-nho" />
                <span className="the-sp-nho-chu"><strong>{s.ten}</strong><NhanSao n={s.hang_sao} /></span>
              </Lien></li>
            ))}
          </ul>
        )}</KhungTai>
      </section>
      <Lien href="/ban-do" className="the-ban-do">
        <span className="o-mau" style={{ background: 'var(--o4-nen)', color: 'var(--o4-chu)' }}><BieuTuong ten="banDo" /></span>
        <span className="the-ban-do-chu"><strong>{t('khamPhaBanDo')}</strong>
          <span>{diem.du?.length ?? '…'} {t('diemDen')} · {sp.du?.length ?? '…'} {t('sanPham')}</span></span>
        <BieuTuong ten="phai" co={20} />
      </Lien>
      <section aria-labelledby="h-tin">
        <div className="hang-tieu-de"><h2 id="h-tin">{t('tinTuc')}</h2><Lien href="/tin">{t('xemTatCa')}</Lien></div>
        <KhungTai tai={tin} giuCho={330}>{(ds) => <DsNoiDung ds={ds.filter((n) => n.id !== noiBat?.id).slice(0, 4)} />}</KhungTai>
      </section>
      <section aria-labelledby="h-ap">
        <h2 id="h-ap">{`${TG.CoSo === 'Ấp' ? t('cacAp') : `Các ${TG.coSo}`}`}</h2>
        <KhungTai tai={dsAp}>{(ds) => (
          <ul className="ds-chip">
            {ds.map((a) => <li key={a.ma}><Lien href={`/ap/${a.ma}`} className={`chip${a.ma === ap ? ' chip-chon' : ''}`}>{a.ten}</Lien></li>)}
          </ul>
        )}</KhungTai>
      </section>
      <footer className="dt-chan">
        <p><Lien href="/huong-dan" className="lien-hd"><BieuTuong ten="hoiDap" co={18} /> {t('huongDan')}</Lien></p>
        <p>{dv.ten}{dv.tinh ? `, ${dv.tinh}` : ''}</p>
      </footer>
    </div>
  );
}

function DsNoiDung({ ds }: { ds: NoiDung[] }) {
  const { t, n } = useNgonNgu();
  if (ds.length === 0) return <p className="phu">{t('khongCo')}</p>;
  return (
    <ul className="ds-the">
      {ds.map((d) => (
        <li key={d.id}><Lien href={`/noi-dung/${d.id}`} className="the-dong">
          {d.loai === 'su_kien' && d.bat_dau
            ? <span className={`o-ngay${suKienDangDien(d) ? ' dang' : ''}`} aria-hidden="true"><b>{ngayVN(d.bat_dau).slice(0, 2)}</b>Th {ngayVN(d.bat_dau).slice(3, 5)}</span>
            : <Anh src={d.anh_bia} alt="" className="anh-dong" />}
          <span className="the-dong-chu">
            <strong>{d.tieu_de}</strong>
            {d.loai === 'su_kien' && d.bat_dau
              ? <span className="phu">{suKienDangDien(d) ? 'Đang diễn ra' : chuNgaySuKien(d.bat_dau)} · {chuGioSuKien(d)}{d.dia_diem ? ` · ${d.dia_diem}` : ''}</span>
              : <span className="phu">{TEN_LOAI_ND[d.loai][n === 'en' ? 1 : 0]}{d.ngay_duyet ? ` · ${ngayVN(d.ngay_duyet, 'ngan', n)}` : ''}{d.so_trang ? ` · ${d.so_trang} ${t('trang').toLowerCase()}` : ''}</span>}
          </span>
        </Lien></li>
      ))}
    </ul>
  );
}

// ======================= Ấp =======================
export function TrangAp({ ma }: { ma: string }) {
  const { t } = useNgonNgu();
  const hs = useTai(() => api.ap(ma), [ma]);
  const nd = useTai(() => api.noiDung({ ap: ma, so_luong: 10 }), [ma]);
  const sp = useTai(() => api.sanPham({ ap: ma }), [ma]);
  const diem = useTai(() => api.diem({ ap: ma }), [ma]);
  useEffect(() => { try { localStorage.setItem(KHOA_AP, ma); } catch { /* bỏ qua */ } }, [ma]);
  return (
    <div className="dt-trang">
      <KhungTai tai={hs}>{(a) => (
        <>
          <DauTrang tieuDe={a.ten} phu={TG.donVi} them={<NutChiaSe tieuDe={a.ten} />} />
          <Anh src={a.anh_bia} alt={`${t('duLieuMinhHoa')}: ${a.ten}`} className="anh-dau" />
          {(a.so_ho || a.so_dan) && (
            <p className="hang-so">{a.so_ho ? <span><strong>{a.so_ho.toLocaleString('vi-VN')}</strong> {t('soHo')}</span> : null}
              {a.so_dan ? <span><strong>{a.so_dan.toLocaleString('vi-VN')}</strong> {t('soDan')}</span> : null}</p>
          )}
          {a.gioi_thieu && <section aria-labelledby="h-gt"><h2 id="h-gt">{t('gioiThieu')}</h2>{doanVan(a.gioi_thieu).map((d, k) => <p key={k}>{d}</p>)}</section>}
          {a.dia_chi_nvh && <p className="dong-bt"><BieuTuong ten="dinhVi" co={20} /> {a.dia_chi_nvh}</p>}
        </>
      )}</KhungTai>
      <section aria-labelledby="h-nd"><h2 id="h-nd">{t('tinTuc')}</h2><KhungTai tai={nd}>{(ds) => <DsNoiDung ds={ds} />}</KhungTai></section>
      <section aria-labelledby="h-sp"><h2 id="h-sp">{t('dacSan')}</h2><KhungTai tai={sp}>{(ds) => <DsSanPham ds={ds} />}</KhungTai></section>
      <section aria-labelledby="h-bd">
        <div className="hang-tieu-de"><h2 id="h-bd">{t('banDo')}</h2><Lien href={`/ban-do?ap=${ma}`}>{t('xemTrenBanDo')}</Lien></div>
        <KhungTai tai={diem}>{(ds) => <DsDiem ds={ds} />}</KhungTai>
      </section>
    </div>
  );
}

// ======================= Danh sách, chi tiết nội dung =======================
export function DanhSachNoiDung({ loai, ap }: { loai: string | null; ap: string | null }) {
  const { t, n } = useNgonNgu();
  const l = (loai && loai in TEN_LOAI_ND ? loai : undefined) as LoaiNoiDung | undefined;
  const [trang, setTrang] = useState(1);
  const [tich, setTich] = useState<NoiDung[]>([]);
  const tai = useTai(() => (l === 'sach' ? Promise.resolve([]) : api.noiDung({ loai: l, ap: ap ?? undefined, trang, so_luong: 20 })), [l, ap, trang]);
  useEffect(() => { setTrang(1); setTich([]); }, [l, ap]);
  useEffect(() => { if (tai.du) setTich((c) => (trang === 1 ? tai.du! : [...c, ...tai.du!.filter((x) => !c.some((y) => y.id === x.id))])); }, [tai.du, trang]);
  const tieuDe = l ? TEN_LOAI_ND[l][n === 'en' ? 1 : 0] : t('tinTuc');
  return (
    <div className="dt-trang">
      <DauTrang tieuDe={tieuDe} phu={TG.donVi} />
      <ul className="ds-chip" aria-label="Lọc theo loại">
        <li><Lien href="/tin" className={`chip${!l ? ' chip-chon' : ''}`} aria-current={!l ? 'true' : undefined}>{t('tatCa')}</Lien></li>
        {(Object.keys(TEN_LOAI_ND) as LoaiNoiDung[]).map((k) => (
          <li key={k}><Lien href={`/tin?loai=${k}`} className={`chip${l === k ? ' chip-chon' : ''}`} aria-current={l === k ? 'true' : undefined}>{TEN_LOAI_ND[k][n === 'en' ? 1 : 0]}</Lien></li>
        ))}
      </ul>
      {l === 'sach' ? <TuSachDt ap={ap} /> : trang === 1 ? <KhungTai tai={tai}>{() => <DsNoiDung ds={tich} />}</KhungTai> : <DsNoiDung ds={tich} />}
      {l !== 'sach' && tai.du && tai.du.length === 20 && <button type="button" className="nut nut-phu rong" onClick={() => setTrang((x) => x + 1)} disabled={tai.dang}>{tai.dang ? t('dangTai') : 'Xem thêm'}</button>}
    </div>
  );
}

/** Tủ sách trên điện thoại: kệ gỗ, tìm không dấu; chạm sách thì mở (bìa bay ra rồi lật). */
function TuSachDt({ ap }: { ap: string | null }) {
  const tai = useTai(() => api.tuSach(ap ?? undefined), [ap]);
  const tim = new URLSearchParams(window.location.search).get('tim') ?? '';
  return (
    <KhungTai tai={tai}>{(du) => (
      <KeSach ke={du.ke} sach={du.sach} tuDau={tim}
        onTim={(tu) => { const u = new URL(window.location.href); if (tu.trim()) u.searchParams.set('tim', tu); else u.searchParams.delete('tim'); window.history.replaceState(null, '', u.pathname + u.search); }}
        onMo={(s, r) => { ghiBiaVuaChon(s.id, r); dieuHuong(`/noi-dung/${s.id}`, false, { tuKe: true }); }} />
    )}</KhungTai>
  );
}

/** Đọc sách trên điện thoại: phủ kín màn hình; ngang màn hình rộng thì mở đôi 2 trang. */
function DocSachDt({ d, trang }: { d: NoiDung; trang: TrangSach[] }) {
  const tim = new URLSearchParams(window.location.search);
  const trangDau = Number(tim.get('trang')) || undefined;
  const [bia] = useState(() => layBiaVuaChon(d.id));
  const rong = typeof window !== 'undefined' && window.innerWidth >= 900 && window.innerWidth > window.innerHeight;
  const giong = useMemo(() => giongSach(() => 1, `sach-${d.id}`), [d.id]);
  useEffect(() => {
    document.documentElement.classList.add('dt-dang-doc-sach');
    return () => { document.documentElement.classList.remove('dt-dang-doc-sach'); dungDoc(); };
  }, []);
  const ve = () => {
    // Mở từ kệ thì quay lại kệ (giữ từ khóa tìm); mở từ mã QR, liên kết chia sẻ thì về tủ sách.
    if (window.history.state?.tuKe) window.history.back(); else dieuHuong('/tin?loai=sach');
  };
  return (
    <div className="dt-doc-sach">
      <DocSach sach={{ ...d, trang }} haiTrang={rong} choDoiKieu={rong} trangDau={trangDau} giong={giong} tuBia={bia}
        chanBiaSau={`Tủ sách số · ${TG.donVi || 'Ấp văn hóa số'}`} onDong={ve} onNghe={() => ghiSuKien('nghe_doc', d.id)}
        loiGiong="Điện thoại này chưa có giọng đọc tiếng Việt." />
    </div>
  );
}

export function ChiTietNoiDung({ id }: { id: number }) {
  const { n } = useNgonNgu();
  const tai = useTai(() => api.motNoiDung(id), [id]);
  const trang = useTai(() => (tai.du?.loai === 'sach' ? api.trangSach(id) : Promise.resolve(null)), [id, tai.du?.loai]);
  useEffect(() => { if (tai.du) ghiSuKien('xem_noi_dung', id, tai.du.ap_ma ?? undefined); }, [tai.du, id]);
  return (
    <div className="dt-trang">
      <KhungTai tai={tai}>{(d) => {
        const video = d.loai === 'video' ? timVideo(d.than_bai) : {};
        const vanBan = [d.tieu_de, d.tom_tat, d.than_bai].filter(Boolean).join('. ');
        return (
          <article className="bai-viet">
            <DauTrang tieuDe={d.tieu_de} phu={`${TEN_LOAI_ND[d.loai][n === 'en' ? 1 : 0]}${d.ngay_duyet ? ` · ${ngayVN(d.ngay_duyet, 'ngan', n)}` : ''}`}
              them={<NutChiaSe tieuDe={d.tieu_de} />} />
            {d.loai === 'sach'
              ? <KhungTai tai={trang}>{(ds) => ds && <DocSachDt d={d} trang={ds} />}</KhungTai>
              : (
                <>
                  {video.tep ? <video src={video.tep} controls preload="metadata" className="video" poster={d.anh_bia ?? undefined} />
                    : d.anh_bia && <Anh src={d.anh_bia} alt="" className="anh-dau" />}
                  {d.loai === 'su_kien' && d.bat_dau && (
                    <div className={`the-lich${suKienDangDien(d) ? ' dang' : ''}`}>
                      <p><BieuTuong ten="lich" co={22} /><span><strong>{chuNgaySuKien(d.bat_dau)}, {ngayVN(d.bat_dau, 'ngan', n)}</strong>{chuGioSuKien(d)}{suKienDangDien(d) ? ' · Đang diễn ra' : !suKienCon(d) ? ' · Đã kết thúc' : ''}</span></p>
                      {d.dia_diem && <p><BieuTuong ten="dinhVi" co={22} /><span><strong>{d.dia_diem}</strong>Địa điểm</span></p>}
                      {suKienCon(d) && <button type="button" className="nut nut-chinh" onClick={() => taiLich(d)}><BieuTuong ten="lich" co={20} /> Thêm vào lịch điện thoại</button>}
                    </div>
                  )}
                  <div className="hang-nut"><NutNghe vanBan={vanBan} id={d.id} /></div>
                  {d.tom_tat && <p className="tom-tat">{d.tom_tat}</p>}
                  {doanVan(d.than_bai).map((p, k) => <p key={k}>{p}</p>)}
                  {video.lien && <p><a href={video.lien} target="_blank" rel="noopener noreferrer" className="nut nut-chinh">Mở video</a></p>}
                </>
              )}
          </article>
        );
      }}</KhungTai>
    </div>
  );
}

// ======================= Sản phẩm =======================
export function DsSanPham({ ds }: { ds: SanPham[] }) {
  const { t } = useNgonNgu();
  if (ds.length === 0) return <p className="phu">{t('khongCo')}</p>;
  return (
    <ul className="luoi-sp">
      {ds.map((s) => (
        <li key={s.id}><Lien href={`/san-pham/${s.id}`} className="the-sp">
          <Anh src={s.anh_bia} alt="" className="anh-sp" />
          <span className="the-sp-chu"><strong>{s.ten}</strong><NhanSao n={s.hang_sao} /><span className="phu">{s.ap_ten ?? TG.donVi}</span></span>
        </Lien></li>
      ))}
    </ul>
  );
}

export function DanhSachSanPham({ ap }: { ap: string | null }) {
  const { t } = useNgonNgu();
  const [loc, setLoc] = useState<'tat' | 'ocop' | 'dac'>('tat');
  const tai = useTai(() => api.sanPham({ ap: ap ?? undefined }), [ap]);
  return (
    <div className="dt-trang">
      <DauTrang tieuDe={t('dacSan')} phu={TG.donVi} quayLai={false} them={<NutNgonNgu />} />
      <div className="ds-chip" role="group" aria-label="Lọc sản phẩm">
        {([['tat', t('tatCa')], ['ocop', 'OCOP'], ['dac', t('sanPhamDacTrung')]] as const).map(([k, ten]) => (
          <button key={k} type="button" className={`chip${loc === k ? ' chip-chon' : ''}`} aria-pressed={loc === k} onClick={() => setLoc(k)}>{ten}</button>
        ))}
      </div>
      <KhungTai tai={tai}>{(ds) => <DsSanPham ds={ds.filter((s) => (loc === 'tat' ? true : loc === 'ocop' ? !!s.hang_sao : !s.hang_sao))} />}</KhungTai>
    </div>
  );
}

function OThongTin({ nhan, giaTri, mau }: { nhan: string; giaTri: string; mau: string }) {
  if (!giaTri) return null;
  return <div className="o-thong-tin" style={{ background: mau }}><span>{nhan}</span><strong>{giaTri}</strong></div>;
}

export function ChiTietSanPham({ id }: { id: number }) {
  const { t } = useNgonNgu();
  const tai = useTai(() => api.motSanPham(id), [id]);
  const noiSx = useTai(() => (tai.du?.diem_id ? api.motDiem(tai.du.diem_id) : Promise.resolve(null)), [tai.du?.diem_id]);
  useEffect(() => { if (tai.du) ghiSuKien('xem_san_pham', id, tai.du.ap_ma ?? undefined); }, [tai.du, id]);
  return (
    <div className="dt-trang dt-chi-tiet">
      <KhungTai tai={tai}>{(s) => (
        <article>
          <div className="anh-lon-khung">
            <Anh src={s.anh_bia} alt={s.ten} className="anh-lon" />
            <div className="nut-noi">
              <button type="button" className="nut-tron" aria-label={t('quayLai')} onClick={() => (window.history.length > 1 ? window.history.back() : dieuHuong('/san-pham'))}><BieuTuong ten="trai" /></button>
              <NutChiaSe tieuDe={s.ten} />
            </div>
          </div>
          <div className="the-noi-dung">
            <div className="hang-nhan"><NhanSao n={s.hang_sao} />{s.nam_cong_nhan ? <span className="nhan nhan-ngoc">Công nhận {s.nam_cong_nhan}</span> : null}</div>
            <h1>{s.ten}</h1>
            <p className="dong-bt"><BieuTuong ten="nguoi" co={20} /> <span><strong>{s.chu_the}</strong>{s.ap_ten ? ` · ${s.ap_ten}` : ''}</span></p>
            <div className="luoi-thong-tin">
              <OThongTin nhan={t('muaVu')} giaTri={s.mua_vu} mau="var(--nen)" />
              <OThongTin nhan={t('gia')} giaTri={s.gia_tham_khao} mau="#FFF4E0" />
            </div>
            {doanVan(s.mo_ta).map((p, k) => <p key={k}>{p}</p>)}
            {noiSx.du && (
              <Lien href={`/diem/${noiSx.du.id}`} className="the-dong">
                <span className="o-mau" style={{ background: TEN_LOAI_DIEM[noiSx.du.loai].mau, color: '#fff' }}><BieuTuong ten="dinhVi" /></span>
                <span className="the-dong-chu"><span className="phu">{t('noiSanXuat')}</span><strong>{noiSx.du.ten}</strong></span>
              </Lien>
            )}
          </div>
          <div className="thanh-hanh-dong">
            {s.lien_he && <a className="nut nut-phu" href={`tel:${s.lien_he.replace(/[^\d+]/g, '')}`}><BieuTuong ten="dienThoai" co={20} /> {t('goiDien')}</a>}
            {noiSx.du && <Lien className="nut nut-chinh" href={`/chi-duong/${noiSx.du.id}`}><BieuTuong ten="dieuHuong" co={20} /> {t('chiDuong')}</Lien>}
          </div>
        </article>
      )}</KhungTai>
    </div>
  );
}

// ======================= Điểm, bản đồ, tuyến =======================
function DsDiem({ ds, onChon, chon, cach }: { ds: Diem[]; onChon?: (id: number) => void; chon?: number | null; cach?: Map<number, number> }) {
  const { t, n } = useNgonNgu();
  if (ds.length === 0) return <p className="phu">{t('khongCo')}</p>;
  const phu = (d: Diem) => {
    const m = cach?.get(d.id);
    return <span className="phu">{m != null ? <><b className="cach"><ChuCach m={m} n={n} /></b> · </> : null}{TEN_LOAI_DIEM[d.loai][n]}{d.ap_ten ? ` · ${d.ap_ten}` : ''}</span>;
  };
  return (
    <ul className="ds-the">
      {ds.map((d) => (
        <li key={d.id}>
          {onChon ? (
            <button type="button" className={`the-dong${chon === d.id ? ' the-chon' : ''}`} aria-pressed={chon === d.id} onClick={() => onChon(d.id)}>
              <span className="cham" style={{ background: TEN_LOAI_DIEM[d.loai].mau }} aria-hidden="true" />
              <span className="the-dong-chu"><strong>{d.ten}</strong>{phu(d)}</span>
            </button>
          ) : (
            <Lien href={`/diem/${d.id}`} className="the-dong">
              <span className="cham" style={{ background: TEN_LOAI_DIEM[d.loai].mau }} aria-hidden="true" />
              <span className="the-dong-chu"><strong>{d.ten}</strong>{phu(d)}</span>
            </Lien>
          )}
        </li>
      ))}
    </ul>
  );
}

export function TrangBanDo({ ap, diemChon }: { ap: string | null; diemChon: number | null }) {
  const { t, n } = useNgonNgu();
  const tai = useTai(() => api.diem({ ap: ap ?? undefined }), [ap]);
  const tuyen = useTai(() => api.tuyen(), []);
  const v = useViTri();
  const [lop, setLop] = useState<LoaiDiem | null>(null);
  const [chon, setChon] = useState<number | null>(diemChon);
  const [dem, setDem] = useState(0);
  // Có vị trí thì tính khoảng cách và xếp điểm gần nhất lên đầu.
  const cach = useMemo(() => {
    const m = new Map<number, number>();
    for (const d of tai.du ?? []) { const c = khoangCachToi(v, d); if (c != null) m.set(d.id, c); }
    return m;
  }, [tai.du, v]);
  const ds = useMemo(() => {
    const loc = (tai.du ?? []).filter((d) => !lop || d.loai === lop);
    return cach.size ? [...loc].sort((a, b) => cach.get(a.id)! - cach.get(b.id)!) : loc;
  }, [tai.du, lop, cach]);
  const coLop = useMemo(() => [...new Set((tai.du ?? []).map((d) => d.loai))], [tai.du]);
  const dangChon = ds.find((d) => d.id === chon);
  const cachChon = dangChon ? cach.get(dangChon.id) : undefined;
  const tt = dangChon ? trangThaiMoCua(dangChon.gio_theo_ngay) : null;
  return (
    <div className="dt-trang dt-ban-do">
      <DauTrang tieuDe={t('banDo')} phu={TG.donVi} quayLai={false} them={<NutNgonNgu />} />
      <div className="ds-chip" role="group" aria-label="Lớp bản đồ">
        <button type="button" className={`chip${!lop ? ' chip-chon' : ''}`} aria-pressed={!lop} onClick={() => setLop(null)}>{t('tatCa')}</button>
        {coLop.map((k) => (
          <button key={k} type="button" className={`chip${lop === k ? ' chip-chon' : ''}`} aria-pressed={lop === k} onClick={() => setLop(k)}>
            <span className="cham" style={{ background: TEN_LOAI_DIEM[k].mau }} aria-hidden="true" />{TEN_LOAI_DIEM[k][n]}
          </button>
        ))}
      </div>
      <div className="ban-do-boc">
        <Suspense fallback={<div className="ban-do-khung"><div className="ban-do dang-tai">{t('dangTai')}</div></div>}>
          <BanDo diem={ds} chon={chon} onChon={setChon} nhan={`${t('banDo')} ${TG.donVi}`} viTri={v.loai === 'co' ? v.toa_do : null} dem={dem} />
        </Suspense>
        <div className="ban-do-nut-vi-tri"><NutViTri onCo={() => setDem((x) => x + 1)} /></div>
      </div>
      <BaoViTri />
      {dangChon && (
        <div className="the-noi" role="region" aria-label={dangChon.ten}>
          <Anh src={dangChon.anh_bia} alt="" className="anh-dong" />
          <div className="the-dong-chu">
            <strong>{dangChon.ten}</strong>
            <span className="phu">{cachChon != null ? <><b className="cach"><ChuCach m={cachChon} n={n} /></b> · </> : null}{TEN_LOAI_DIEM[dangChon.loai][n]}</span>
            {tt && <span className={`mo-cua mo-cua-${chuMoCua(tt, n).mau}`}>{chuMoCua(tt, n).chu}</span>}
          </div>
          <div className="the-noi-nut">
            <Lien href={`/chi-duong/${dangChon.id}`} className="nut nut-chinh nho" aria-label={`${t('chiDuong')}: ${dangChon.ten}`}><BieuTuong ten="dieuHuong" co={18} /> {t('chiDuong')}</Lien>
            <Lien href={`/diem/${dangChon.id}`} className="nut nut-phu nho">Xem</Lien>
          </div>
        </div>
      )}
      {tuyen.du && tuyen.du.length > 0 && (
        <section aria-labelledby="h-tuyen">
          <h2 id="h-tuyen">{t('tuyenThamQuan')}</h2>
          <ul className="ds-the">{tuyen.du.map((x) => (
            <li key={x.id}><Lien href={`/tuyen/${x.id}`} className="the-dong">
              <span className="o-mau" style={{ background: 'var(--o2-nen)', color: 'var(--o2-chu)' }}><BieuTuong ten="la" /></span>
              <span className="the-dong-chu"><strong>{x.ten}</strong><span className="phu">{x.diem.length} {t('diem')}{x.thoi_luong ? ` · ${x.thoi_luong}` : ''}</span></span>
            </Lien></li>
          ))}</ul>
        </section>
      )}
      <section aria-labelledby="h-ds-diem"><h2 id="h-ds-diem">{cach.size ? t('ganBanNhat') : t('danhSach')}</h2>
        <KhungTai tai={tai}>{() => <DsDiem ds={ds} cach={cach} onChon={(id) => { setChon(id); window.scrollTo({ top: 0, behavior: 'smooth' }); }} chon={chon} />}</KhungTai>
      </section>
    </div>
  );
}

export function TrangTuyen({ id }: { id: number }) {
  const { t, n } = useNgonNgu();
  const tai = useTai(() => api.motTuyen(id), [id]);
  const [chon, setChon] = useState<number | null>(null);
  return (
    <div className="dt-trang dt-ban-do">
      <KhungTai tai={tai}>{(x) => (
        <>
          <DauTrang tieuDe={x.ten} phu={`${t('tuyenThamQuan')} · ${x.diem.length} ${t('diem')}${x.thoi_luong ? ` · ${x.thoi_luong}` : ''}`} them={<NutChiaSe tieuDe={x.ten} />} />
          <Suspense fallback={<div className="ban-do-khung"><div className="ban-do dang-tai">{t('dangTai')}</div></div>}>
            <BanDo diem={x.diem} duongTuyen={x.diem.map((d) => [d.kinh_do, d.vi_do])} chon={chon} onChon={setChon} nhan={x.ten} />
          </Suspense>
          {x.mo_ta && doanVan(x.mo_ta).map((p, k) => <p key={k}>{p}</p>)}
          <ol className="ds-tuyen">
            {x.diem.map((d, k) => (
              <li key={d.id}><Lien href={`/diem/${d.id}`} className="the-dong">
                <span className="so-thu-tu" aria-hidden="true">{k + 1}</span>
                <span className="the-dong-chu"><strong>{d.ten}</strong><span className="phu">{TEN_LOAI_DIEM[d.loai][n]}</span></span>
              </Lien></li>
            ))}
          </ol>
        </>
      )}</KhungTai>
    </div>
  );
}

/** Ảnh của điểm: vuốt ngang, có số thứ tự và chú thích, tác giả. */
function BoAnh({ d }: { d: Diem }) {
  const { t } = useNgonNgu();
  const ds = dsAnhDiem(d);
  const [dang, setDang] = useState(0);
  if (ds.length <= 1) return <Anh src={ds[0]?.anh ?? null} alt={d.ten} className="anh-lon" />;
  return (
    <div className="bo-anh">
      <ul className="bo-anh-cuon" aria-label={`${t('moTaAnh')} ${d.ten}`}
        onScroll={(e) => { const el = e.currentTarget; setDang(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))); }}>
        {ds.map((a, k) => (
          <li key={a.anh}>
            <figure>
              <Anh src={a.anh} alt={a.chu_thich || `${d.ten} – ${t('anhThu')} ${k + 1}`} className="anh-lon" />
              {(a.chu_thich || a.tac_gia) && <figcaption>{a.chu_thich}{a.tac_gia ? <span> · {a.tac_gia}</span> : null}</figcaption>}
            </figure>
          </li>
        ))}
      </ul>
      <span className="bo-anh-so" aria-hidden="true">{Math.min(dang, ds.length - 1) + 1}/{ds.length}</span>
    </div>
  );
}

const TEN_XE_LAN = { co: 'xeLanCo', mot_phan: 'xeLanMotPhan', khong: 'xeLanKhong' } as const;

export function ChiTietDiem({ id }: { id: number }) {
  const { t, n } = useNgonNgu();
  const tai = useTai(() => api.motDiem(id), [id]);
  const sp = useTai(() => api.sanPham(), []);
  const tatCa = useTai(() => api.diem(), []);
  const v = useViTri();
  useEffect(() => { if (tai.du) ghiSuKien('xem_diem', id, tai.du.ap_ma ?? undefined); }, [tai.du, id]);
  return (
    <div className="dt-trang dt-chi-tiet">
      <KhungTai tai={tai}>{(d) => {
        const spTai = (sp.du ?? []).filter((s) => s.diem_id === d.id);
        const tt = trangThaiMoCua(d.gio_theo_ngay);
        const mc = tt ? chuMoCua(tt, n) : null;
        const gio = bangGio(d.gio_theo_ngay, n);
        const noiBat = dongNoiBat(d.noi_bat);
        const cach = khoangCachToi(v, d);
        const ganDay = (tatCa.du ?? []).filter((x) => x.id !== d.id)
          .map((x) => ({ x, m: khoangCachM([d.kinh_do, d.vi_do], [x.kinh_do, x.vi_do]) }))
          .filter((o) => o.m < 15_000).sort((a, b) => a.m - b.m).slice(0, 3);
        const vanBan = [d.ten, noiBat.join('. '), d.mo_ta].filter(Boolean).join('. ');
        return (
          <article>
            <div className="anh-lon-khung">
              <BoAnh d={d} />
              <div className="nut-noi">
                <button type="button" className="nut-tron" aria-label={t('quayLai')} onClick={() => (window.history.length > 1 ? window.history.back() : dieuHuong('/ban-do'))}><BieuTuong ten="trai" /></button>
                <NutChiaSe tieuDe={d.ten} />
              </div>
            </div>
            <div className="the-noi-dung">
              <div className="hang-nhan">
                <span className="nhan" style={{ background: TEN_LOAI_DIEM[d.loai].mau, color: '#fff' }}>{TEN_LOAI_DIEM[d.loai][n]}</span>
                {mc && <span className={`mo-cua mo-cua-${mc.mau}`}>{mc.chu}</span>}
              </div>
              <h1>{d.ten}</h1>
              {d.dia_chi && <p className="dong-bt"><BieuTuong ten="dinhVi" co={20} /> {d.dia_chi}</p>}
              <div className="luoi-nhanh" aria-label={t('thongTinNhanh')}>
                <div className="o-nhanh">
                  <BieuTuong ten="dieuHuong" co={20} />
                  <span>{t('cachBan')}</span>
                  {cach != null ? <strong><ChuCach m={cach} n={n} /></strong> : <NutViTri />}
                </div>
                {(gio.length > 0 || d.gio_mo_cua) && (
                  <div className="o-nhanh"><BieuTuong ten="dongHo" co={20} /><span>{t('gioMoCua')}</span>
                    <strong>{gio.length ? gio.find((g) => g.thu === thuVN(new Date()))?.gio : d.gio_mo_cua}</strong></div>
                )}
                {d.phi_tham_quan && <div className="o-nhanh"><BieuTuong ten="tien" co={20} /><span>{t('phiThamQuan')}</span><strong>{d.phi_tham_quan}</strong></div>}
                {d.gui_xe && <div className="o-nhanh"><BieuTuong ten="xe" co={20} /><span>{t('guiXe')}</span><strong>{d.gui_xe}</strong></div>}
                {d.loi_xe_lan && d.loi_xe_lan !== 'chua_ro' && (
                  <div className="o-nhanh"><BieuTuong ten="xeLan" co={20} /><span>{t('xeLan')}</span><strong>{t(TEN_XE_LAN[d.loi_xe_lan])}</strong></div>
                )}
              </div>
              <BaoViTri />
              <div className="hang-nut"><NutNghe vanBan={vanBan} id={d.id} /></div>
              {noiBat.length > 0 && (
                <section aria-labelledby="h-noi-bat"><h2 id="h-noi-bat">{t('noiBat')}</h2>
                  <ul className="ds-noi-bat">{noiBat.map((x, k) => <li key={k}>{x}</li>)}</ul>
                </section>
              )}
              {d.mo_ta && <section aria-labelledby="h-gt-diem"><h2 id="h-gt-diem">{t('gioiThieu')}</h2>{doanVan(d.mo_ta).map((p, k) => <p key={k}>{p}</p>)}</section>}
              {gio.length > 0 && (
                <details className="bang-gio">
                  <summary>{t('xemGioCaTuan')}</summary>
                  <table><tbody>{gio.map((g) => (
                    <tr key={g.thu} className={g.thu === thuVN(new Date()) ? 'hom-nay' : undefined}><th scope="row">{g.ten}</th><td>{g.gio}</td></tr>
                  ))}</tbody></table>
                </details>
              )}
              {d.duong_vao && (
                <section className="the-duong-vao" aria-labelledby="h-dv-diem">
                  <h2 id="h-dv-diem"><BieuTuong ten="co" co={20} /> {t('duongVao')}</h2>
                  {doanVan(d.duong_vao).map((p, k) => <p key={k}>{p}</p>)}
                </section>
              )}
              {spTai.length > 0 && <section aria-labelledby="h-sp-tai"><h2 id="h-sp-tai">{t('dacSan')}</h2><DsSanPham ds={spTai} /></section>}
              {ganDay.length > 0 && (
                <section aria-labelledby="h-gan-day"><h2 id="h-gan-day">{t('ganDay')}</h2>
                  <ul className="ds-the">{ganDay.map(({ x, m }) => (
                    <li key={x.id}><Lien href={`/diem/${x.id}`} className="the-dong">
                      <Anh src={x.anh_bia} alt="" className="anh-dong" />
                      <span className="the-dong-chu"><strong>{x.ten}</strong><span className="phu">{chuChimBay(m, n)} · {TEN_LOAI_DIEM[x.loai][n]}</span></span>
                    </Lien></li>
                  ))}</ul>
                </section>
              )}
              <p><Lien className="lien-cham" href={`/ban-do?diem=${d.id}${d.ap_ma ? `&ap=${d.ap_ma}` : ''}`}>{t('xemTrenBanDo')}</Lien></p>
              {(d.nguon || d.ngay_cap_nhat) && (
                <p className="phu nguon-cap-nhat">
                  {d.nguon ? `${t('nguon')}: ${d.nguon}` : ''}{d.nguon && d.ngay_cap_nhat ? ' · ' : ''}{d.ngay_cap_nhat ? `${t('capNhat')} ${ngayVN(d.ngay_cap_nhat, 'ngan', n)}` : ''}
                </p>
              )}
            </div>
            <div className="thanh-hanh-dong">
              {d.lien_he && <a className="nut nut-phu" href={`tel:${d.lien_he.replace(/[^\d+]/g, '')}`}><BieuTuong ten="dienThoai" co={20} /> {t('goiDien')}</a>}
              <Lien className="nut nut-chinh" href={`/chi-duong/${d.id}`}><BieuTuong ten="dieuHuong" co={20} /> {t('chiDuong')}</Lien>
            </div>
          </article>
        );
      }}</KhungTai>
    </div>
  );
}

// ======================= Tìm kiếm =======================
/** Bỏ dấu để tìm "nga sau" vẫn ra "Ngã Sáu". */
export const boDau = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

export function TimKiem({ q }: { q: string }) {
  const { t } = useNgonNgu();
  const [o, setO] = useState(q);
  useEffect(() => setO(q), [q]);
  const nd = useTai(() => api.noiDung({ so_luong: 50 }), []);
  const diem = useTai(() => api.diem(), []);
  const sp = useTai(() => api.sanPham(), []);
  const k = boDau(q.trim());
  const co = (...s: (string | null | undefined)[]) => s.some((x) => x && boDau(x).includes(k));
  const kqNd = k ? (nd.du ?? []).filter((x) => co(x.tieu_de, x.tom_tat)) : [];
  const kqDiem = k ? (diem.du ?? []).filter((x) => co(x.ten, x.mo_ta, x.dia_chi)) : [];
  const kqSp = k ? (sp.du ?? []).filter((x) => co(x.ten, x.chu_the, x.mo_ta)) : [];
  const tong = kqNd.length + kqDiem.length + kqSp.length;
  const dangTai = nd.dang || diem.dang || sp.dang;
  return (
    <div className="dt-trang">
      <DauTrang tieuDe={t('timKiem')} phu={TG.donVi} />
      <form role="search" className="o-tim" onSubmit={(e) => { e.preventDefault(); dieuHuong(`/tim?q=${encodeURIComponent(o.trim())}`, true); }}>
        <BieuTuong ten="tim" co={20} />
        <input type="search" value={o} onChange={(e) => setO(e.target.value)} placeholder={t('goiYTim')} aria-label={t('timKiem')} autoFocus enterKeyHint="search" />
        <Lien href={o.trim() ? `/hoi?q=${encodeURIComponent(o.trim())}` : '/hoi'} className="nut-micro" aria-label="Hỏi bằng giọng nói"><BieuTuong ten="micro" co={22} /></Lien>
      </form>
      {k && !dangTai && <p className="phu" role="status">{tong ? `${tong} ${t('ketQua')}` : t('khongThay')}</p>}
      {kqSp.length > 0 && <section aria-labelledby="h-k-sp"><h2 id="h-k-sp">{t('dacSan')}</h2><DsSanPham ds={kqSp} /></section>}
      {kqDiem.length > 0 && <section aria-labelledby="h-k-d"><h2 id="h-k-d">{t('banDo')}</h2><DsDiem ds={kqDiem} /></section>}
      {kqNd.length > 0 && <section aria-labelledby="h-k-n"><h2 id="h-k-n">{t('tinTuc')}</h2><DsNoiDung ds={kqNd} /></section>}
    </div>
  );
}

export function KhongTimThay() {
  return (
    <div className="dt-trang">
      <DauTrang tieuDe="Không tìm thấy trang" />
      <p>Đường dẫn không đúng hoặc nội dung đã được gỡ.</p>
      <p><Lien href="/" className="nut nut-chinh">Về trang chủ</Lien></p>
    </div>
  );
}
