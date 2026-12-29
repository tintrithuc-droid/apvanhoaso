import { useEffect, useMemo, useRef, useState } from 'react';
import { useUngDung } from './ApContext';
import type { CauHinhTuongTac, DongCamBien } from './kieu';

/** Tên tầng theo thang tương tác 5 tầng (đánh số 0–4 như màn hình gửi lên). */
export const TEN_TANG = ['Nghỉ', 'Thu hút', 'Mời', 'Đang dùng', 'Tạm biệt'] as const;
const MAU_TANG = ['#9AA5A6', '#2E7DD7', '#E3832F', '#1E8A5A', '#B4469B'];
const TEN_SU_KIEN: Record<string, string> = {
  doi_tang: 'Đổi tầng', chao: 'Hiện lời chào', cham: 'Chạm màn hình', dong_nguoi_bat: 'Bật chế độ đông người', dong_nguoi_tat: 'Tắt chế độ đông người',
};
const PHUT = 10;
const gioGiay = (iso: string) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });

/**
 * Bảng khoảng cách radar trực tiếp (chế độ thử nghiệm): đọc nhật ký cảm biến màn hình gửi lên 2 giây một lần,
 * vẽ khoảng cách 10 phút gần nhất cùng vùng xa, vùng gần và tầng đang hiện. Không có hình ảnh, chỉ số đo.
 */
export function BangKhoangCach({ manHinhId, tt, dangBat }: { manHinhId: number; tt: CauHinhTuongTac; dangBat: boolean }) {
  const { api } = useUngDung();
  const [ds, setDs] = useState<DongCamBien[]>([]);
  const [loi, setLoi] = useState<string | null>(null);
  const [bay, setBay] = useState(() => Date.now());
  const sau = useRef(0);
  useEffect(() => {
    if (!dangBat) return;
    let huy = false;
    const tai = async () => {
      try {
        const r = await api.nhatKyCamBien(manHinhId, sau.current, PHUT);
        if (huy) return;
        if (r.su_kien.length) {
          sau.current = r.su_kien[r.su_kien.length - 1]!.id;
          const moc = Date.now() - PHUT * 60_000;
          setDs((d) => [...d, ...r.su_kien].filter((x) => Date.parse(x.luc) >= moc).slice(-3000));
        }
        setLoi(null);
      } catch (e) { if (!huy) setLoi((e as Error).message); }
      if (!huy) setBay(Date.now());
    };
    void tai();
    const t = setInterval(tai, 2000);
    return () => { huy = true; clearInterval(t); };
  }, [api, manHinhId, dangBat]);

  const cuoi = ds[ds.length - 1];
  const doCuoi = useMemo(() => [...ds].reverse().find((x) => x.su_kien === 'doc' || x.su_kien === 'vang'), [ds]);
  const suKien = useMemo(() => ds.filter((x) => x.su_kien !== 'doc' && x.su_kien !== 'vang').slice(-8).reverse(), [ds]);

  if (!dangBat) {
    return (
      <p className="phu nho-chu">Bật <strong>Ghi nhật ký thử nghiệm</strong> ở phần cấu hình rồi lưu, bảng này sẽ hiện khoảng cách radar trực tiếp
        (2 giây cập nhật một lần) để căn vùng xa, vùng gần ngay tại ấp. Nhật ký chỉ có thời điểm, tầng và khoảng cách, không có hình ảnh, tự xóa sau 30 ngày.</p>
    );
  }
  // Biểu đồ: trục ngang 10 phút gần nhất, trục dọc 0–6 m (gần màn hình ở dưới).
  const R = 560, C = 220, TRAI = 34, DUOI = 22, TREN = 8;
  const MAX_M = Math.max(6, Math.ceil(tt.vung_xa_m + 1));
  const x = (luc: string) => TRAI + ((Date.parse(luc) - (bay - PHUT * 60_000)) / (PHUT * 60_000)) * (R - TRAI - 6);
  const y = (m: number) => C - DUOI - (Math.min(m, MAX_M) / MAX_M) * (C - DUOI - TREN);
  const diem = ds.filter((d) => (d.su_kien === 'doc' || d.su_kien === 'vang'));
  // Nối các điểm có người liên tiếp; lúc vắng thì ngắt đoạn.
  const doan: string[] = [];
  let hien = '';
  for (const d of diem) {
    if (d.su_kien === 'doc' && d.khoang_cach_m != null) hien += `${hien ? 'L' : 'M'}${x(d.luc).toFixed(1)},${y(d.khoang_cach_m).toFixed(1)}`;
    else if (hien) { doan.push(hien); hien = ''; }
  }
  if (hien) doan.push(hien);
  // Dải tầng dưới đáy biểu đồ.
  const dai: { tu: number; den: number; tang: number }[] = [];
  for (const d of ds) {
    if (d.tang == null) continue;
    const xx = Math.max(TRAI, x(d.luc));
    const tr = dai[dai.length - 1];
    if (tr && tr.tang === d.tang) tr.den = xx; else { if (tr) tr.den = xx; dai.push({ tu: xx, den: xx, tang: d.tang }); }
  }
  if (dai.length) dai[dai.length - 1]!.den = R - 6;

  return (
    <div className="bang-kc" aria-label="Khoảng cách radar trực tiếp">
      <div className="bang-kc-so">
        <span><span className="phu nho-chu">Khoảng cách</span><strong>{doCuoi?.su_kien === 'doc' && doCuoi.khoang_cach_m != null ? `${doCuoi.khoang_cach_m.toLocaleString('vi-VN')} m` : 'Không có ai'}</strong></span>
        <span><span className="phu nho-chu">Tầng</span><strong style={{ color: cuoi?.tang != null ? MAU_TANG[cuoi.tang] : undefined }}>{cuoi?.tang != null ? `${cuoi.tang} · ${TEN_TANG[cuoi.tang]}` : '—'}</strong></span>
        <span><span className="phu nho-chu">Cập nhật</span><strong>{cuoi ? gioGiay(cuoi.luc) : 'chưa có'}</strong></span>
      </div>
      {loi && <p className="chu-loi nho-chu" role="alert">{loi}</p>}
      <svg viewBox={`0 0 ${R} ${C}`} role="img" aria-label={`Khoảng cách ${PHUT} phút gần nhất`} className="bang-kc-do">
        <rect x={TRAI} y={y(tt.vung_xa_m)} width={R - TRAI - 6} height={y(0) - y(tt.vung_xa_m)} fill="#2E7DD7" opacity="0.08" />
        <rect x={TRAI} y={y(tt.vung_gan_m)} width={R - TRAI - 6} height={y(0) - y(tt.vung_gan_m)} fill="#E3832F" opacity="0.14" />
        {[0, 1, 2, 3, 4, 5, 6].filter((m) => m <= MAX_M).map((m) => (
          <g key={m}><line x1={TRAI} x2={R - 6} y1={y(m)} y2={y(m)} stroke="currentColor" opacity="0.08" /><text x={TRAI - 6} y={y(m) + 4} textAnchor="end" fontSize="10" fill="currentColor" opacity="0.6">{m} m</text></g>
        ))}
        <text x={R - 10} y={y(tt.vung_xa_m) + 12} textAnchor="end" fontSize="10" fill="#2E7DD7">Vùng xa {tt.vung_xa_m.toLocaleString('vi-VN')} m</text>
        <text x={R - 10} y={y(tt.vung_gan_m) + 12} textAnchor="end" fontSize="10" fill="#B86318">Vùng gần {tt.vung_gan_m.toLocaleString('vi-VN')} m</text>
        {doan.map((d, i) => <path key={i} d={d} fill="none" stroke="#0B6E79" strokeWidth="2" strokeLinejoin="round" />)}
        {dai.map((d, i) => <rect key={i} x={d.tu} y={C - 14} width={Math.max(1, d.den - d.tu)} height={8} fill={MAU_TANG[d.tang]} />)}
        <text x={TRAI} y={C - 1} fontSize="10" fill="currentColor" opacity="0.6">{PHUT} phút trước</text>
        <text x={R - 6} y={C - 1} textAnchor="end" fontSize="10" fill="currentColor" opacity="0.6">bây giờ</text>
      </svg>
      <ul className="bang-kc-chu" aria-label="Chú thích tầng">{TEN_TANG.map((t, i) => <li key={t}><span style={{ background: MAU_TANG[i] }} />{i} · {t}</li>)}</ul>
      {suKien.length > 0 ? (
        <ol className="ds-lenh">
          {suKien.map((s) => <li key={s.id}><strong>{s.su_kien === 'doi_tang' && s.tang != null ? `Sang tầng ${s.tang} · ${TEN_TANG[s.tang]}` : TEN_SU_KIEN[s.su_kien] ?? s.su_kien}</strong> <span className="phu nho-chu">{gioGiay(s.luc)}{s.khoang_cach_m != null ? ` · ${s.khoang_cach_m.toLocaleString('vi-VN')} m` : ''}</span></li>)}
        </ol>
      ) : <p className="phu nho-chu">{ds.length ? 'Chưa có sự kiện đổi tầng trong 10 phút qua.' : 'Đang chờ màn hình gửi số đo (cần ứng dụng 1.3.0 trở lên, màn hình đã nhận cấu hình mới).'}</p>}
    </div>
  );
}
