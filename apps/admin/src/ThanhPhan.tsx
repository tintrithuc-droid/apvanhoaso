import type { ReactNode } from 'react';
import { BieuTuong, type TenBieuTuong } from './BieuTuong';
import { TEN_TRANG_THAI, type TrangThai } from './kieu';

const KY_HIEU: Record<TrangThai, string> = { nhap: '✎', cho_duyet: '⏳', da_duyet: '✓', tra_lai: '↩', go: '⊘' };

/** Trạng thái hiện bằng chữ và ký hiệu, không chỉ dựa vào màu. */
export function NhanTrangThai({ tt }: { tt: TrangThai }) {
  return <span className={`nhan-tt tt-${tt}`}><span aria-hidden="true">{KY_HIEU[tt]}</span> {TEN_TRANG_THAI[tt]}</span>;
}
export function NhanMau() {
  return <span className="nhan-mau" title="Dữ liệu mẫu phục vụ trình diễn, xóa được bằng một lệnh">Dữ liệu mẫu</span>;
}
export function Sao({ n }: { n: number | null }) {
  if (n == null) return <span className="phu">Chưa xếp hạng</span>;
  return <span className="sao" role="img" aria-label={`OCOP ${n} sao`}>{Array.from({ length: n }, (_, i) => <BieuTuong key={i} ten="sao" co={16} />)} <span aria-hidden="true">{n} sao</span></span>;
}
export function DauTrang(p: { tieuDe: string; moTa?: string; children?: ReactNode }) {
  return (
    <div className="dau-trang-noi-dung">
      <div>
        <h1>{p.tieuDe}</h1>
        {p.moTa && <p className="phu">{p.moTa}</p>}
      </div>
      {p.children && <div className="hang-nut-dau">{p.children}</div>}
    </div>
  );
}
export function TheSo(p: { nhan: string; gia: ReactNode; phu?: string; bieuTuong: TenBieuTuong; mau: string; href?: string }) {
  const ruot = (
    <>
      <span className="the-so-bt" style={{ background: `var(--${p.mau}-nen)`, color: `var(--${p.mau}-chu)` }}><BieuTuong ten={p.bieuTuong} co={22} /></span>
      <span className="the-so-chu"><span className="the-so-nhan">{p.nhan}</span><span className="the-so-gia">{p.gia}</span>{p.phu && <span className="phu nho-chu">{p.phu}</span>}</span>
    </>
  );
  return p.href ? <a className="the-so" href={p.href}>{ruot}</a> : <div className="the-so">{ruot}</div>;
}
export function Rong(p: { tieuDe: string; moTa?: string; children?: ReactNode }) {
  return <div className="trong"><p><strong>{p.tieuDe}</strong></p>{p.moTa && <p className="phu">{p.moTa}</p>}{p.children}</div>;
}
export function DangTai() {
  return <div className="dang-tai" role="status"><span className="vong" aria-hidden="true" /> Đang tải…</div>;
}
export function BaoLoi({ loi }: { loi: string }) {
  if (!loi) return null;
  // Mất mạng: kèm nút Thử lại (tải lại trang) đúng như lời nhắn.
  const matMang = /kiểm tra mạng|failed to fetch/i.test(loi);
  return (
    <p role="alert" className="bao-loi"><BieuTuong ten="canhBao" co={18} /> {matMang ? 'Không kết nối được máy chủ. Anh/chị kiểm tra mạng rồi bấm Thử lại.' : loi}
      {matMang && <> <button type="button" className="nut chinh" onClick={() => window.location.reload()}>Thử lại</button></>}
    </p>
  );
}
export function ThongBao({ tb }: { tb: string }) {
  return <p role="status" className="thong-bao">{tb}</p>;
}
