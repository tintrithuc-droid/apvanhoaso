import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/be-vietnam-pro/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-700.css';
import '@fontsource/be-vietnam-pro/vietnamese-800.css';
import '@fontsource/be-vietnam-pro/latin-400.css';
import '@fontsource/be-vietnam-pro/latin-700.css';
import '@fontsource/be-vietnam-pro/latin-800.css';
import '@apvhs/ui-tokens/themes.css';
import './web.css';
import '@apvhs/sach/sach.css';
import { api } from './api';
import { layNgonNgu } from './ngon-ngu';
import { datTenGoi } from './ten-goi';

const goc = createRoot(document.getElementById('goc')!);
document.documentElement.lang = layNgonNgu();

// Trình phục vụ ngoại tuyến: điện thoại xem lại trang đã mở khi mất sóng; màn hình tại ấp chạy khi mất mạng.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => undefined); });
}

async function chay() {
  const laManHinh = window.location.pathname.startsWith('/man-hinh');
  if (laManHinh) {
    await import('./man-hinh.css');
    const { ManHinhTaiAp } = await import('./man-hinh/ManHinh');
    document.title = 'Màn hình tại ấp';
    goc.render(<StrictMode><ManHinhTaiAp /></StrictMode>);
    return;
  }
  if (window.location.pathname.replace(/\/+$/, '') === '/thu-radar') {
    await import('./thu-radar/thu-radar.css');
    const { TrangThuRadar } = await import('./thu-radar/ThuRadar');
    document.title = 'Môi trường thử radar';
    goc.render(<StrictMode><TrangThuRadar /></StrictMode>);
    return;
  }
  const ch = await api.cauHinh();
  // Tên miền của nhà sản xuất (quantri.<gốc>) không có trang công khai: đưa thẳng vào cổng quản trị (đăng nhập Superadmin).
  if (ch.che_do !== 'don_vi') { window.location.replace('/quan-tri/'); return; }
  datTenGoi(ch.don_vi);
  if (ch.don_vi.giao_dien) document.documentElement.dataset.giaoDien = ch.don_vi.giao_dien;
  document.title = ch.don_vi.ten;
  const { KhungDienThoai } = await import('./dien-thoai/Khung');
  goc.render(<StrictMode><KhungDienThoai dv={ch.don_vi} /></StrictMode>);
}

chay().catch((e: Error) => {
  goc.render(
    <main className="giua">
      <div className="khung-loi" role="alert">
        <p>{e instanceof TypeError || !e.message ? 'Không tải được trang. Anh/chị kiểm tra mạng rồi bấm Thử lại.' : e.message}</p>
        <button type="button" className="nut nut-chinh" onClick={() => window.location.reload()}>Thử lại</button>
      </div>
    </main>,
  );
});
