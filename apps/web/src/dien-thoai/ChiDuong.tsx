import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { api, LoiTai } from '../api';
import { TEN_LOAI_DIEM, type Diem, type KetQuaChiDuong, type KieuDi, type LoaiBuoc } from '../kieu';
import { useNgonNgu } from '../ngon-ngu';
import { BieuTuong, KhungTai, useTai, type TenBieuTuong } from '../thanh-phan';
import { chuKhoangCach, chuThoiGian, doanVan, duongChiDuong, khoangCachM, uocTinhGiay } from '../tien-ich';
import { layNeuDaChoPhep, layViTri, theoDoiViTri, useViTri, type ViTri } from '../vi-tri';
import { DauTrang, NutChiaSe } from './CacTrang';

const BanDo = lazy(() => import('../BanDo').then((m) => ({ default: m.BanDo })));

const KHOA_KIEU = 'apvhs.kieu-di';
export const kieuDaChon = (): KieuDi => { try { return localStorage.getItem(KHOA_KIEU) === 'di_bo' ? 'di_bo' : 'xe_may'; } catch { return 'xe_may'; } };
const luuKieu = (k: KieuDi) => { try { localStorage.setItem(KHOA_KIEU, k); } catch { /* chế độ riêng tư */ } };

export const BT_BUOC: Record<LoaiBuoc, TenBieuTuong> = {
  xuat_phat: 'dinhVi', di_thang: 'diThang', re_trai: 'reTrai', re_phai: 'rePhai', cheo_trai: 'reTrai', cheo_phai: 'rePhai',
  quay_dau: 'quayDau', vong_xuyen: 'vongXuyen', qua_pha: 'la', den_noi: 'co',
};

/** Khoảng cách và thời gian ước tính (đường chim bay × 1,3) từ vị trí người dùng đến điểm; dùng cho danh sách và thẻ. */
export function khoangCachToi(v: ViTri, d: Pick<Diem, 'vi_do' | 'kinh_do'>): number | null {
  return v.loai === 'co' ? khoangCachM(v.toa_do, [d.kinh_do, d.vi_do]) : null;
}
export function ChuCach({ m, n }: { m: number; n: 'vi' | 'en' }) {
  const kieu = kieuDaChon();
  return <>{chuKhoangCach(m, n)} · ~{chuThoiGian(uocTinhGiay(m, kieu), n)} {kieu === 'di_bo' ? (n === 'vi' ? 'đi bộ' : 'walk') : (n === 'vi' ? 'xe máy' : 'by bike')}</>;
}

/** Nút "Vị trí của tôi": chỉ hỏi quyền vị trí khi người dùng bấm. */
export function NutViTri({ onCo, gon = false }: { onCo?: () => void; gon?: boolean }) {
  const { t } = useNgonNgu();
  const v = useViTri();
  return (
    <button type="button" className={`nut ${gon ? 'nut-tron' : 'nut-phu nho'} nut-vi-tri${v.loai === 'co' ? ' dang-bat' : ''}`}
      aria-label={t('viTriCuaToi')} aria-busy={v.loai === 'dang'}
      onClick={async () => { const kq = await layViTri(); if (kq.loai === 'co') onCo?.(); }}>
      <BieuTuong ten="viTri" co={20} />{!gon && (v.loai === 'dang' ? t('dangLayViTri') : t('viTriCuaToi'))}
    </button>
  );
}

/** Thông báo khi không lấy được vị trí (để người dùng biết cách xử lý). */
export function BaoViTri() {
  const { t } = useNgonNgu();
  const v = useViTri();
  const chu = v.loai === 'tu_choi' ? t('viTriTuChoi') : v.loai === 'loi' ? t('viTriLoi') : v.loai === 'khong_ho_tro' ? t('viTriKhongHoTro') : null;
  return chu ? <p className="bao bao-vang" role="status">{chu}</p> : null;
}

export function ChonKieuDi({ kieu, doi }: { kieu: KieuDi; doi: (k: KieuDi) => void }) {
  const { t } = useNgonNgu();
  return (
    <div className="chon-kieu" role="radiogroup" aria-label={t('kieuDi')}>
      {(['xe_may', 'di_bo'] as const).map((k) => (
        <button key={k} type="button" role="radio" aria-checked={kieu === k} className={kieu === k ? 'chon' : ''} onClick={() => doi(k)}>
          <BieuTuong ten={k === 'xe_may' ? 'xeMay' : 'diBo'} co={20} />{t(k === 'xe_may' ? 'xeMay' : 'diBo')}
        </button>
      ))}
    </div>
  );
}

export function DsBuoc({ kq }: { kq: KetQuaChiDuong }) {
  const { n } = useNgonNgu();
  return (
    <ol className="ds-buoc">
      {kq.buoc.map((b, k) => (
        <li key={k}>
          <span className="buoc-bt" aria-hidden="true"><BieuTuong ten={BT_BUOC[b.loai] ?? 'diThang'} co={20} /></span>
          <span className="buoc-chu">{b.chi_dan}</span>
          {b.quang_duong_m > 0 && b.loai !== 'den_noi' && <span className="buoc-m">{chuKhoangCach(b.quang_duong_m, n)}</span>}
        </li>
      ))}
    </ol>
  );
}

type TrangThaiTim = { dang: true } | { dang: false; kq: KetQuaChiDuong } | { dang: false; loi: LoiTai | Error };

export function TrangChiDuong({ id, tuAp }: { id: number; tuAp: string | null }) {
  const { t, n } = useNgonNgu();
  const den = useTai(() => api.motDiem(id), [id]);
  const dsAp = useTai(() => (tuAp ? api.dsAp() : Promise.resolve([])), [tuAp]);
  const [kieu, setKieu] = useState<KieuDi>(kieuDaChon);
  // Xuất phát: nhà văn hóa (khi mở từ mã QR trên màn hình tại ấp) hoặc vị trí của người dùng.
  const [nguon, setNguon] = useState<'ap' | 'toi'>(tuAp ? 'ap' : 'toi');
  const v = useViTri();
  const [diemDau, setDiemDau] = useState<[number, number] | null>(null);
  const [tim, setTim] = useState<TrangThaiTim | null>(null);
  const [dem, setDem] = useState(0);

  useEffect(() => { if (nguon === 'toi') void layNeuDaChoPhep(); }, [nguon]);
  useEffect(() => { if (nguon === 'toi' && !diemDau && v.loai === 'co') setDiemDau(v.toa_do); }, [nguon, diemDau, v]);
  // Chấm xanh đi theo người dùng khi đang xem đường đi.
  useEffect(() => (nguon === 'toi' && diemDau ? theoDoiViTri() : undefined), [nguon, diemDau]);

  useEffect(() => {
    if (nguon === 'toi' && !diemDau) { setTim(null); return; }
    let huy = false;
    setTim({ dang: true });
    api.chiDuong(nguon === 'ap'
      ? { den_diem: id, kieu, tu_ap: tuAp! }
      : { den_diem: id, kieu, tu: { vi_do: diemDau![1], kinh_do: diemDau![0] } })
      .then((kq) => { if (!huy) { setTim({ dang: false, kq }); setDem((x) => x + 1); } })
      .catch((e: Error) => { if (!huy) setTim({ dang: false, loi: e }); });
    return () => { huy = true; };
  }, [id, kieu, nguon, tuAp, diemDau]);

  const kq = tim && !tim.dang && 'kq' in tim ? tim.kq : null;
  const loi = tim && !tim.dang && 'loi' in tim ? tim.loi : null;
  const tenAp = dsAp.du?.find((a) => a.ma === tuAp)?.ten;
  const daDiXa = nguon === 'toi' && diemDau && v.loai === 'co' && khoangCachM(diemDau, v.toa_do) > 150;
  const doiKieu = (k: KieuDi) => { setKieu(k); luuKieu(k); };
  const viTriTren: [number, number] | null = nguon === 'toi' ? (v.loai === 'co' ? v.toa_do : null) : (kq?.tu ?? null);
  const duongDi = useMemo(() => kq?.toa_do ?? null, [kq]);

  return (
    <div className="dt-trang dt-chi-duong">
      <KhungTai tai={den}>{(d) => (
        <>
          <DauTrang tieuDe={d.ten} phu={`${t('chiDuong')} · ${TEN_LOAI_DIEM[d.loai][n]}`} them={<NutChiaSe tieuDe={`${t('chiDuong')}: ${d.ten}`} />} />
          <div className="hang-nguon">
            <span className="dong-bt"><BieuTuong ten={nguon === 'ap' ? 'nha' : 'viTri'} co={20} />
              {nguon === 'ap' ? `${t('tuNhaVanHoa')}${tenAp ? ` ${tenAp}` : ''}` : t('tuViTriCuaBan')}</span>
            {nguon === 'ap' && <button type="button" className="lien-cham nut-chu-don" onClick={() => { setNguon('toi'); void layViTri(); }}>{t('diTuViTriToi')}</button>}
          </div>
          <ChonKieuDi kieu={kieu} doi={doiKieu} />
          <Suspense fallback={<div className="ban-do-khung"><div className="ban-do dang-tai">{t('dangTai')}</div></div>}>
            <BanDo diem={[d]} chon={d.id} onChon={() => undefined} nhan={`${t('daCoDuong')}: ${d.ten}`}
              viTri={viTriTren} nhanViTri={nguon === 'ap' ? t('tuNhaVanHoa') : undefined}
              duongDi={duongDi} duongThang={kq?.nguon === 'duong_thang'} dem={dem} />
          </Suspense>

          {nguon === 'toi' && !diemDau && (
            <div className="the-moi-vi-tri">
              <p>{t('dungViTriDeChiDuong')}</p>
              <button type="button" className="nut nut-chinh rong" onClick={() => void layViTri()} aria-busy={v.loai === 'dang'}>
                <BieuTuong ten="viTri" co={20} /> {v.loai === 'dang' ? t('dangLayViTri') : t('dungViTri')}
              </button>
              <BaoViTri />
            </div>
          )}
          {tim?.dang && <p className="phu" role="status">{t('dangTimDuong')}</p>}
          {loi && (
            <p className="bao bao-vang" role="alert">
              {loi instanceof LoiTai && loi.ma === 'qua_xa' ? t('quaXa') : loi instanceof LoiTai && loi.status === 0 ? loi.message : `${t('khongTimDuoc')} ${loi.message}`}
            </p>
          )}
          {kq && (
            <section className="the-tom-tat" aria-live="polite">
              <div className="tom-tat-so">
                <strong>{chuThoiGian(kq.thoi_gian_giay, n)}</strong>
                <span>{chuKhoangCach(kq.quang_duong_m, n)}{kq.doan_cuoi_m >= 30 ? ` + ${chuKhoangCach(kq.doan_cuoi_m, n)} ${t('doanCuoi')}` : ''}</span>
              </div>
              {kq.nguon === 'duong_thang' && <p className="bao bao-vang">{t('duongThangGhiChu')}</p>}
              {daDiXa && (
                <button type="button" className="nut nut-phu nho" onClick={() => setDiemDau(v.loai === 'co' ? v.toa_do : null)}>
                  <BieuTuong ten="viTri" co={18} /> {t('timLai')}
                </button>
              )}
            </section>
          )}
          {d.duong_vao && (
            <section className="the-duong-vao" aria-labelledby="h-duong-vao">
              <h2 id="h-duong-vao"><BieuTuong ten="co" co={20} /> {t('duongVao')}</h2>
              {doanVan(d.duong_vao).map((p, k) => <p key={k}>{p}</p>)}
              <p className="phu">{t('duongVaoGhiChu')}</p>
            </section>
          )}
          {kq && kq.buoc.length > 0 && (
            <section aria-labelledby="h-buoc">
              <h2 id="h-buoc">{t('cacBuoc')}</h2>
              <DsBuoc kq={kq} />
            </section>
          )}
          <div className="thanh-hanh-dong">
            <a className="nut nut-chinh" href={duongChiDuong(d.vi_do, d.kinh_do, kieu)} target="_blank" rel="noopener noreferrer">
              <BieuTuong ten="dieuHuong" co={20} /> {t('moGoogleMapsNgan')}
            </a>
          </div>
          <p className="phu can-giua">{t('moGoogleMaps')}</p>
        </>
      )}</KhungTai>
    </div>
  );
}
