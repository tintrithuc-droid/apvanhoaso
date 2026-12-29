import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { Lien } from '../dinh-tuyen';
import { TEN_LOAI_DIEM, type NoiDung } from '../kieu';
import { TG } from '../ten-goi';
import { Anh, BieuTuong, type TenBieuTuong } from '../thanh-phan';
import { chuGioSuKien, chuNgaySuKien } from '../tien-ich';
import { DauTrang } from './CacTrang';

/**
 * "Mang về điện thoại": bà con bấm Lưu ở nhiều mục trên màn hình tại ấp, quét một mã QR là mở trang này với cả danh sách.
 * Danh sách được giữ trên chính điện thoại (localStorage) để mở lại sau; không gửi lên máy chủ, không cần đăng nhập.
 */
const KHOA = 'apvhs.mang-ve';
const TOI_DA = 30;
type Ma = string; // n<id> | s<id> | d<id>
const hopLe = (m: string) => /^[nsd]\d{1,15}$/.test(m);

function docDaLuu(): Ma[] {
  try { const v = JSON.parse(localStorage.getItem(KHOA) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && hopLe(x)) : []; } catch { return []; }
}
function ghiDaLuu(ds: Ma[]) { try { localStorage.setItem(KHOA, JSON.stringify(ds.slice(0, TOI_DA))); } catch { /* chế độ riêng tư: bỏ qua */ } }

interface Muc { ma: Ma; href: string; ten: string; phu: string; anh: string | null; bt: TenBieuTuong }
async function taiMuc(ma: Ma): Promise<Muc | null> {
  const id = Number(ma.slice(1));
  try {
    if (ma[0] === 'n') {
      const n = await api.motNoiDung(id);
      const phu = n.loai === 'su_kien' && n.bat_dau ? `${chuNgaySuKien(n.bat_dau)} · ${chuGioSuKien(n)}${n.dia_diem ? ` · ${n.dia_diem}` : ''}` : n.tom_tat;
      return { ma, href: `/noi-dung/${id}`, ten: n.tieu_de, phu, anh: n.anh_bia, bt: n.loai === 'su_kien' ? 'lich' : 'tin' };
    }
    if (ma[0] === 's') { const s = await api.motSanPham(id); return { ma, href: `/san-pham/${id}`, ten: s.ten, phu: s.chu_the, anh: s.anh_bia, bt: 'sao' }; }
    const d = await api.motDiem(id);
    return { ma, href: `/diem/${id}`, ten: d.ten, phu: `${TEN_LOAI_DIEM[d.loai].vi}${d.dia_chi ? ` · ${d.dia_chi}` : ''}`, anh: d.anh_bia, bt: 'dinhVi' };
  } catch { return null; } // đã gỡ: bỏ khỏi danh sách
}

export function TrangMangVe({ ds }: { ds: string }) {
  const moi = useMemo(() => [...new Set(ds.split('.').filter(hopLe))], [ds]);
  const [danhSach, setDanhSach] = useState<Ma[]>(() => {
    const gop = [...moi, ...docDaLuu().filter((m) => !moi.includes(m))].slice(0, TOI_DA);
    ghiDaLuu(gop);
    return gop;
  });
  const [muc, setMuc] = useState<Record<Ma, Muc | null>>({});
  useEffect(() => {
    let huy = false;
    void Promise.all(danhSach.filter((m) => !(m in muc)).map(async (m) => [m, await taiMuc(m)] as const)).then((kq) => {
      if (huy || !kq.length) return;
      setMuc((c) => ({ ...c, ...Object.fromEntries(kq) }));
    });
    return () => { huy = true; };
  }, [danhSach]); // eslint-disable-line react-hooks/exhaustive-deps
  const bo = (m: Ma) => setDanhSach((d) => { const s = d.filter((x) => x !== m); ghiDaLuu(s); return s; });
  const xoaHet = () => { setDanhSach([]); ghiDaLuu([]); };
  const dangTai = danhSach.some((m) => !(m in muc));
  const hien = danhSach.map((m) => muc[m]).filter((x): x is Muc => !!x);
  const moiSet = new Set(moi);
  return (
    <div className="dt-trang">
      <DauTrang tieuDe="Đã mang về" phu={TG.donVi} quayLai={false} />
      <p className="phu">Các mục bà con lưu từ màn hình tại {TG.coSo} được giữ trên điện thoại này để xem lại khi cần. Không cần đăng nhập, không gửi thông tin của bà con đi đâu.</p>
      {dangTai && hien.length === 0 && <p className="phu">Đang tải…</p>}
      {!dangTai && hien.length === 0 && <p className="phu">Chưa có mục nào. Trên màn hình tại {TG.coSo}, bấm “Lưu mang về” rồi quét mã QR.</p>}
      <ul className="ds-the">
        {hien.map((x) => (
          <li key={x.ma} className="dong-mang-ve">
            <Lien href={x.href} className="the-dong">
              <Anh src={x.anh} alt="" className="anh-dong" thay={x.bt} />
              <span className="the-dong-chu"><strong>{x.ten}</strong>{moiSet.has(x.ma) && <span className="nhan nhan-ngoc">Vừa lưu</span>}<span className="phu">{x.phu}</span></span>
            </Lien>
            <button type="button" className="nut-tron" aria-label={`Bỏ ${x.ten}`} onClick={() => bo(x.ma)}><BieuTuong ten="dong" co={18} /></button>
          </li>
        ))}
      </ul>
      {hien.length > 0 && <button type="button" className="nut nut-phu rong" onClick={xoaHet}>Xóa cả danh sách trên điện thoại này</button>}
    </div>
  );
}

/** Thêm sự kiện vào lịch của điện thoại (tệp .ics mở bằng ứng dụng Lịch), nhắc trước 1 giờ. */
export function taiLich(n: Pick<NoiDung, 'id' | 'tieu_de' | 'tom_tat' | 'bat_dau' | 'ket_thuc' | 'dia_diem'>) {
  if (!n.bat_dau) return;
  const dinh = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const thoat = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const ket = n.ket_thuc ?? new Date(new Date(n.bat_dau).getTime() + 2 * 3600_000).toISOString();
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ap van hoa so//VI', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:su-kien-${n.id}@${window.location.host}`, `DTSTAMP:${dinh(new Date().toISOString())}`,
    `DTSTART:${dinh(n.bat_dau)}`, `DTEND:${dinh(ket)}`, `SUMMARY:${thoat(n.tieu_de)}`,
    ...(n.dia_diem ? [`LOCATION:${thoat(n.dia_diem)}`] : []),
    `DESCRIPTION:${thoat(`${n.tom_tat ? `${n.tom_tat}\n` : ''}${window.location.origin}/noi-dung/${n.id}`)}`,
    'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', `DESCRIPTION:${thoat(n.tieu_de)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = `lich-${n.id}.ics`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
