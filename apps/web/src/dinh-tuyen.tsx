import { useEffect, useState, type AnchorHTMLAttributes, type MouseEvent } from 'react';

/** Định tuyến theo đường dẫn thật (/diem/12) để mã QR, chia sẻ và nút quay lại của trình duyệt hoạt động tự nhiên. */
const SU_KIEN = 'apvhs:doi-trang';

export function dieuHuong(den: string, thay = false, trangThai: Record<string, unknown> | null = null) {
  if (den === window.location.pathname + window.location.search) return;
  if (thay) window.history.replaceState(trangThai, '', den); else window.history.pushState(trangThai, '', den);
  window.dispatchEvent(new Event(SU_KIEN));
  window.scrollTo({ top: 0 });
}

export function useDuongDan() {
  const lay = () => ({ duong: window.location.pathname, tim: new URLSearchParams(window.location.search) });
  const [v, setV] = useState(lay);
  useEffect(() => {
    const f = () => setV(lay());
    window.addEventListener('popstate', f);
    window.addEventListener(SU_KIEN, f);
    return () => { window.removeEventListener('popstate', f); window.removeEventListener(SU_KIEN, f); };
  }, []);
  return v;
}

/** So khớp mẫu "/diem/:id" với đường dẫn; trả các tham số hoặc null. */
export function khop(mau: string, duong: string): Record<string, string> | null {
  const a = mau.split('/').filter(Boolean);
  const b = duong.replace(/\/+$/, '').split('/').filter(Boolean);
  if (a.length !== b.length) return null;
  const ts: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i]!.startsWith(':')) ts[a[i]!.slice(1)] = decodeURIComponent(b[i]!);
    else if (a[i] !== b[i]) return null;
  }
  return ts;
}

/** Liên kết nội bộ: không tải lại trang; vẫn là thẻ <a> thật để mở thẻ mới, đọc màn hình đúng. */
export function Lien({ href, onClick, ...p }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  function bam(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || p.target) return;
    e.preventDefault();
    dieuHuong(href);
  }
  return <a href={href} onClick={bam} {...p} />;
}
