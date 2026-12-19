import { useEffect, useState } from 'react';

/** Định tuyến bằng dấu # để có địa chỉ riêng cho từng trang mà không cần cấu hình máy chủ. */
export function useTuyen(): string {
  const lay = () => window.location.hash.replace(/^#\/?/, '') || '';
  const [t, setT] = useState(lay);
  useEffect(() => {
    const f = () => setT(lay());
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return t;
}
export const den = (duong: string) => { window.location.hash = `/${duong}`; };
