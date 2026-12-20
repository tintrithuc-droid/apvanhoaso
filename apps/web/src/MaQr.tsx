import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** Mã QR dẫn tới trang trên điện thoại (tạo ngay trên máy, không cần mạng). */
export function MaQr({ url, co = 160, moTa }: { url: string; co?: number; moTa: string }) {
  const [anh, setAnh] = useState<string>();
  useEffect(() => {
    let huy = false;
    QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 1, width: co * 2, color: { dark: '#0B3F48', light: '#FFFFFF' } })
      .then((d) => { if (!huy) setAnh(d); }).catch(() => undefined);
    return () => { huy = true; };
  }, [url, co]);
  return anh ? <img src={anh} width={co} height={co} alt={moTa} className="ma-qr" /> : <span className="ma-qr" style={{ width: co, height: co }} />;
}
