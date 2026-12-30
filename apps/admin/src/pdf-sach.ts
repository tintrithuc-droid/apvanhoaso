/**
 * Chuyển tệp PDF thành sách ảnh trang ngay trên trình duyệt của cán bộ: mỗi trang vẽ thành ảnh WebP (JPEG nếu trình duyệt
 * không nén được WebP), kèm chữ lấy từ trang (để tìm và nghe đọc). Máy chủ không phải mở tệp PDF lạ, không cài thêm gì.
 * Thư viện pdf.js (Apache-2.0) chỉ tải khi cán bộ bấm "Tải sách từ PDF".
 */
export const TOI_DA_TRANG_PDF = 500;
export const TOI_DA_MB_PDF = 100;
/** Bề ngang ảnh trang: đủ nét khi mở đôi trên màn hình 55 inch và điện thoại màn hình dày điểm ảnh. */
const RONG_ANH = 1400;
const TOI_DA_CHU = 5000;

export interface TrangPdf { so: number; anh: Blob; chu: string }

/** Ghép chữ của một trang PDF: giữ xuống dòng, gộp khoảng trắng, cắt 5.000 ký tự. */
export function ghepChu(muc: { str?: string; hasEOL?: boolean }[]): string {
  let s = '';
  for (const m of muc) {
    if (typeof m.str === 'string') s += m.str;
    if (m.hasEOL) s += '\n';
  }
  return s.replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim().normalize('NFC').slice(0, TOI_DA_CHU);
}

async function veAnh(cv: HTMLCanvasElement): Promise<Blob> {
  const ra = (kieu: string, cl: number) => new Promise<Blob | null>((x) => cv.toBlob(x, kieu, cl));
  const webp = await ra('image/webp', 0.82);
  if (webp && webp.type === 'image/webp') return webp;
  const jpg = await ra('image/jpeg', 0.85);
  if (!jpg) throw new Error('Trình duyệt không tạo được ảnh trang');
  return jpg;
}

/**
 * Đọc PDF, gọi onTrang lần lượt từng trang (vẽ xong trang nào gửi trang đó, không giữ cả sách trong bộ nhớ).
 * huy.aborted: dừng giữa chừng.
 */
export async function chuyenPdf(tep: File, onTrang: (t: TrangPdf, tong: number) => Promise<void>, huy?: AbortSignal): Promise<number> {
  if (tep.type && tep.type !== 'application/pdf' && !/\.pdf$/i.test(tep.name)) throw new Error('Chỉ nhận tệp PDF');
  if (tep.size > TOI_DA_MB_PDF * 1024 * 1024) throw new Error(`Tệp PDF quá lớn (tối đa ${TOI_DA_MB_PDF} MB). Anh/chị nén hoặc tách tệp rồi tải lại.`);
  const pdfjs = await import('pdfjs-dist');
  const { default: worker } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const du = new Uint8Array(await tep.arrayBuffer());
  if (String.fromCharCode(...du.subarray(0, 5)) !== '%PDF-') throw new Error('Tệp này không phải PDF');
  const nap = pdfjs.getDocument({ data: du, enableXfa: false });
  let tai;
  try {
    tai = await nap.promise;
  } catch (e) {
    void nap.destroy();
    const ten = (e as { name?: string }).name;
    throw new Error(ten === 'PasswordException' ? 'Tệp PDF có mật khẩu. Anh/chị gỡ mật khẩu rồi tải lại.' : 'Không đọc được tệp PDF (tệp hỏng hoặc không đúng định dạng).');
  }
  try {
    const tong = tai.numPages;
    if (tong > TOI_DA_TRANG_PDF) throw new Error(`Sách có ${tong} trang, vượt mức ${TOI_DA_TRANG_PDF} trang. Anh/chị tách thành nhiều cuốn.`);
    const cv = document.createElement('canvas');
    for (let i = 1; i <= tong; i++) {
      if (huy?.aborted) throw new DOMException('Đã dừng', 'AbortError');
      const trang = await tai.getPage(i);
      const vp1 = trang.getViewport({ scale: 1 });
      const vp = trang.getViewport({ scale: Math.min(4, RONG_ANH / vp1.width) });
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      const ctx = cv.getContext('2d');
      if (!ctx) throw new Error('Trình duyệt không vẽ được trang PDF');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      await trang.render({ canvas: cv, canvasContext: ctx, viewport: vp }).promise;
      const chu = ghepChu((await trang.getTextContent()).items as { str?: string; hasEOL?: boolean }[]);
      const anh = await veAnh(cv);
      trang.cleanup();
      await onTrang({ so: i, anh, chu }, tong);
    }
    return tong;
  } finally {
    void nap.destroy();
  }
}
