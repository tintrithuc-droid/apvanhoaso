import { useId, useRef, useState } from 'react';
import { useUngDung } from './ApContext';

const CANH_TOI_DA = 1920;

/**
 * Thu nhỏ ảnh ngay trên trình duyệt trước khi gửi: cạnh dài tối đa 1920 px, nén WebP (hoặc JPEG nếu
 * trình duyệt không hỗ trợ). Ảnh điện thoại 5–10 MB còn khoảng 200–600 KB, màn hình tại ấp tải nhanh.
 * Khi vẽ lại qua canvas, thông tin EXIF (vị trí GPS chụp ảnh…) cũng bị bỏ, tránh lộ thông tin cá nhân.
 */
export async function thuNhoAnh(tep: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(tep.type)) throw new Error('Chỉ nhận ảnh JPEG, PNG hoặc WebP');
  if (typeof createImageBitmap !== 'function') return tep;
  const bm = await createImageBitmap(tep, { imageOrientation: 'from-image' });
  const tiLe = Math.min(1, CANH_TOI_DA / Math.max(bm.width, bm.height));
  const rong = Math.round(bm.width * tiLe);
  const cao = Math.round(bm.height * tiLe);
  const cv = document.createElement('canvas');
  cv.width = rong; cv.height = cao;
  const ctx = cv.getContext('2d');
  if (!ctx) return tep;
  ctx.drawImage(bm, 0, 0, rong, cao);
  bm.close();
  const ra = (kieu: string) => new Promise<Blob | null>((x) => cv.toBlob(x, kieu, 0.85));
  const webp = await ra('image/webp');
  if (webp && webp.type === 'image/webp') return webp;
  return (await ra('image/jpeg')) ?? tep;
}

/** Ô chọn ảnh: xem trước, đổi, bỏ ảnh. Giá trị là đường dẫn ảnh đã tải lên. */
export function ChonAnh(p: { nhan: string; giaTri: string | null; onDoi: (duong: string | null) => void; goiY?: string; moTaAnh?: string }) {
  const { api } = useUngDung();
  const id = useId();
  const vao = useRef<HTMLInputElement>(null);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  async function chon(f: File | undefined) {
    if (!f) return;
    setLoi(''); setDang(true);
    try {
      const anh = await thuNhoAnh(f);
      const kq = await api.taiAnh(anh);
      p.onDoi(kq.duong_dan);
    } catch (e) {
      setLoi((e as Error).message);
    } finally {
      setDang(false);
      if (vao.current) vao.current.value = '';
    }
  }
  return (
    <div className="o chon-anh">
      <span className="nhan-o" id={`${id}-nhan`}>{p.nhan}</span>
      {p.goiY && <p className="goi-y">{p.goiY}</p>}
      <div className="hang-anh">
        {p.giaTri
          ? <img src={p.giaTri} alt={p.moTaAnh ?? 'Ảnh đã chọn'} className="anh-xem-truoc" />
          : <div className="anh-trong" aria-hidden="true">Chưa có ảnh</div>}
        <div className="hang-nut">
          <input ref={vao} id={id} type="file" accept="image/jpeg,image/png,image/webp" className="an"
            aria-labelledby={`${id}-nhan`} onChange={(e) => void chon(e.target.files?.[0])} disabled={dang} />
          <button type="button" className="nut nho phu-nut" onClick={() => vao.current?.click()} disabled={dang} aria-describedby={`${id}-nhan`}>
            {dang ? 'Đang tải ảnh…' : p.giaTri ? 'Đổi ảnh' : 'Chọn ảnh'}
          </button>
          {p.giaTri && !dang && <button type="button" className="nut nho phu-nut" onClick={() => p.onDoi(null)}>Bỏ ảnh</button>}
        </div>
      </div>
      {dang && <p className="an" role="status">Đang tải ảnh lên</p>}
      {loi && <p className="loi-o" role="alert">{loi}</p>}
    </div>
  );
}
