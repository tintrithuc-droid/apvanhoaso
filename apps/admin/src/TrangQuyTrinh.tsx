import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { TG } from './CauHinhContext';
import { useUngDung } from './ApContext';
import { BieuTuong } from './BieuTuong';
import { HopThoai } from './HopThoai';
import { BaoLoi, DangTai, DauTrang, NhanMau, NhanTrangThai, Rong, ThongBao } from './ThanhPhan';
import { TEN_TRANG_THAI, laNguoiDuyet, ngayGio, type TrangThai } from './kieu';

export interface DongQuyTrinh {
  id: number; ap_id: number | null; ap_ten?: string | null; trang_thai: TrangThai; ly_do: string | null; ngay_sua: string;
  du_lieu_mau: boolean;
}
interface BoThaoTac<T> {
  ds: (loc: Record<string, string | number | boolean | undefined>) => Promise<{ tong: number; muc: T[] }>;
  xoa: (id: number) => Promise<void>; guiDuyet: (id: number) => Promise<T>; go: (id: number, ly_do: string) => Promise<T>;
}
export interface Cot<T> { tieuDe: string; hien: (d: T) => ReactNode; rong?: string }

const SO_MOI_TRANG = 20;

/** Trang danh sách dùng chung cho dữ liệu đi qua quy trình duyệt: lọc, tìm, phân trang, thao tác theo trạng thái. */
export function TrangQuyTrinh<T extends DongQuyTrinh>(p: {
  tieuDe: string; moTa: string; tenMuc: string; nutTao: string;
  bo: BoThaoTac<T>; locCoDinh?: Record<string, string | number | boolean>;
  cot: Cot<T>[]; ten: (d: T) => string;
  boLocThem?: { nhan: string; khoa: string; lua: [string, string][] };
  bieuMau: (cu: T | null, xong: (d: T) => void, huy: () => void) => ReactNode;
  thaoTacThem?: (d: T, taiLai: () => void) => ReactNode;
}) {
  const { toi } = useUngDung();
  const duyet = laNguoiDuyet(toi);
  const [loc, setLoc] = useState<TrangThai | ''>('');
  const [locThem, setLocThem] = useState('');
  const [q, setQ] = useState('');
  const [tim, setTim] = useState('');
  const [trang, setTrang] = useState(1);
  const [kq, setKq] = useState<{ tong: number; muc: T[] } | null>(null);
  const [loi, setLoi] = useState('');
  const [tb, setTb] = useState('');
  const [sua, setSua] = useState<T | 'moi' | null>(null);
  const [xoa, setXoa] = useState<T | null>(null);
  const [go, setGo] = useState<T | null>(null);
  const [lyDo, setLyDo] = useState('');
  const [loiLyDo, setLoiLyDo] = useState('');

  const { bo, locCoDinh } = p;
  const khoaLoc = JSON.stringify(locCoDinh ?? {});
  const tai = useCallback(async () => {
    setLoi('');
    try {
      setKq(await bo.ds({ ...JSON.parse(khoaLoc), trang_thai: loc || undefined, q: tim || undefined, trang,
        ...(p.boLocThem && locThem ? { [p.boLocThem.khoa]: locThem } : {}) }));
    } catch (e) { setLoi((e as Error).message); setKq({ tong: 0, muc: [] }); }
  }, [bo, khoaLoc, loc, tim, trang, locThem, p.boLocThem]);
  useEffect(() => { void tai(); }, [tai]);

  const lam = async (viec: () => Promise<unknown>, thongBao: string) => {
    setLoi('');
    try { await viec(); setTb(thongBao); await tai(); } catch (e) { setLoi((e as Error).message); }
  };
  const duocSua = (d: T) => d.trang_thai === 'nhap' || d.trang_thai === 'tra_lai' || (duyet && d.trang_thai === 'go');
  const soTrang = kq ? Math.max(1, Math.ceil(kq.tong / SO_MOI_TRANG)) : 1;

  return (
    <section aria-labelledby="tieu-de-trang">
      <DauTrang tieuDe={p.tieuDe} moTa={p.moTa}>
        <button type="button" className="nut chinh" onClick={() => setSua('moi')}><BieuTuong ten="them" /> {p.nutTao}</button>
      </DauTrang>

      <form className="thanh-loc" role="search" onSubmit={(e) => { e.preventDefault(); setTrang(1); setTim(q.trim()); }}>
        <div className="o-loc">
          <label htmlFor="loc-tt">Trạng thái</label>
          <select id="loc-tt" value={loc} onChange={(e) => { setLoc(e.target.value as TrangThai | ''); setTrang(1); }}>
            <option value="">Tất cả</option>
            {Object.entries(TEN_TRANG_THAI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {p.boLocThem && (
          <div className="o-loc">
            <label htmlFor="loc-them">{p.boLocThem.nhan}</label>
            <select id="loc-them" value={locThem} onChange={(e) => { setLocThem(e.target.value); setTrang(1); }}>
              <option value="">Tất cả</option>
              {p.boLocThem.lua.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        )}
        <div className="o-loc rong">
          <label htmlFor="loc-q">Tìm theo tên</label>
          <div className="o-tim">
            <input id="loc-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={100} placeholder={`Nhập tên ${p.tenMuc}…`} />
            <button type="submit" className="nut phu-nut">Tìm</button>
          </div>
        </div>
      </form>

      <ThongBao tb={tb} />
      <BaoLoi loi={loi} />
      {kq === null && <DangTai />}
      {kq?.muc.length === 0 && !loi && (
        <Rong tieuDe={tim || loc ? `Không có ${p.tenMuc} phù hợp bộ lọc.` : `Chưa có ${p.tenMuc} nào.`} moTa={`Bấm “${p.nutTao}” để bắt đầu.`} />
      )}
      {!!kq?.muc.length && (
        <div className="khung-bang" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang được">
          <table className="bang">
            <caption className="an">{p.tieuDe}: {kq.tong} mục</caption>
            <thead>
              <tr>
                {p.cot.map((c) => <th key={c.tieuDe} scope="col" style={c.rong ? { width: c.rong } : undefined}>{c.tieuDe}</th>)}
                <th scope="col">Trạng thái</th><th scope="col">Cập nhật</th><th scope="col"><span className="an">Thao tác</span></th>
              </tr>
            </thead>
            <tbody>
              {kq.muc.map((d) => (
                <tr key={d.id}>
                  {p.cot.map((c, i) => (
                    <td key={c.tieuDe}>
                      {c.hien(d)}
                      {i === 0 && d.du_lieu_mau && <> <NhanMau /></>}
                      {i === 0 && d.trang_thai === 'tra_lai' && d.ly_do && <p className="ly-do"><BieuTuong ten="traLai" co={14} /> Lý do trả lại: {d.ly_do}</p>}
                    </td>
                  ))}
                  <td><NhanTrangThai tt={d.trang_thai} /></td>
                  <td className="nho-chu">{ngayGio(d.ngay_sua)}</td>
                  <td>
                    <div className="o-nut">
                      {p.thaoTacThem?.(d, () => void tai())}
                      {duocSua(d) && <button type="button" className="nut nho phu-nut" onClick={() => setSua(d)}>Sửa<span className="an"> {p.ten(d)}</span></button>}
                      {['nhap', 'tra_lai', 'go'].includes(d.trang_thai) && (
                        <button type="button" className="nut nho chinh" onClick={() => lam(() => bo.guiDuyet(d.id), `Đã gửi duyệt: ${p.ten(d)}`)}>Gửi duyệt<span className="an"> {p.ten(d)}</span></button>
                      )}
                      {duyet && d.trang_thai === 'da_duyet' && (
                        <button type="button" className="nut nho nguy-hiem-vien" onClick={() => { setGo(d); setLyDo(''); setLoiLyDo(''); }}>Gỡ<span className="an"> {p.ten(d)}</span></button>
                      )}
                      {d.trang_thai === 'nhap' && (
                        <button type="button" className="nut nho nguy-hiem-vien" onClick={() => setXoa(d)}>Xóa<span className="an"> {p.ten(d)}</span></button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {soTrang > 1 && (
        <nav className="phan-trang" aria-label="Phân trang">
          <button type="button" className="nut phu-nut" disabled={trang <= 1} onClick={() => setTrang(trang - 1)}><BieuTuong ten="trai" /> Trang trước</button>
          <span>Trang {trang}/{soTrang} · {kq?.tong} mục</span>
          <button type="button" className="nut phu-nut" disabled={trang >= soTrang} onClick={() => setTrang(trang + 1)}>Trang sau <BieuTuong ten="phai" /></button>
        </nav>
      )}

      <HopThoai mo={sua !== null} rong tieuDe={sua === 'moi' ? p.nutTao : `Sửa ${p.tenMuc}`} onDong={() => setSua(null)}>
        {sua !== null && p.bieuMau(sua === 'moi' ? null : sua, (d) => { setSua(null); setTb(`Đã lưu: ${p.ten(d)}. Bấm “Gửi duyệt” khi sẵn sàng.`); void tai(); }, () => setSua(null))}
      </HopThoai>

      <HopThoai mo={!!xoa} tieuDe="Xóa bản nháp?" canhBao onDong={() => setXoa(null)}>
        {xoa && (
          <>
            <p>Bản nháp <strong>{p.ten(xoa)}</strong> sẽ bị xóa hẳn và không khôi phục được.</p>
            <div className="hang-nut">
              <button type="button" className="nut phu-nut" onClick={() => setXoa(null)}>Hủy</button>
              <button type="button" className="nut nguy-hiem" onClick={() => { const d = xoa; setXoa(null); void lam(() => bo.xoa(d.id), `Đã xóa: ${p.ten(d)}`); }}>Xóa</button>
            </div>
          </>
        )}
      </HopThoai>

      <HopThoai mo={!!go} tieuDe="Gỡ khỏi màn hình và điện thoại?" canhBao onDong={() => setGo(null)}>
        {go && (
          <form noValidate onSubmit={(e) => {
            e.preventDefault();
            if (lyDo.trim().length < 5) { setLoiLyDo('Nhập lý do gỡ, tối thiểu 5 ký tự.'); document.getElementById('ly-do-go')?.focus(); return; }
            const d = go; setGo(null); void lam(() => bo.go(d.id, lyDo.trim()), `Đã gỡ: ${p.ten(d)}`);
          }}>
            <p><strong>{p.ten(go)}</strong> sẽ không còn hiện trên màn hình các {TG.coSo} và trên điện thoại. Có thể sửa và gửi duyệt lại sau.</p>
            <label htmlFor="ly-do-go">Lý do gỡ <span aria-hidden="true">*</span></label>
            <textarea id="ly-do-go" rows={3} value={lyDo} onChange={(e) => setLyDo(e.target.value)} aria-invalid={!!loiLyDo} aria-describedby={loiLyDo ? 'loi-go' : undefined} />
            {loiLyDo && <p id="loi-go" className="loi-o" role="alert">{loiLyDo}</p>}
            <div className="hang-nut">
              <button type="button" className="nut phu-nut" onClick={() => setGo(null)}>Hủy</button>
              <button type="submit" className="nut nguy-hiem">Gỡ</button>
            </div>
          </form>
        )}
      </HopThoai>
    </section>
  );
}
