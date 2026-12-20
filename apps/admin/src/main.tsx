import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/be-vietnam-pro/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-600.css';
import '@fontsource/be-vietnam-pro/latin-400.css';
import '@fontsource/be-vietnam-pro/latin-600.css';
import '@apvhs/ui-tokens/themes.css';
import './app.css';
import { App } from './App';
import { datTenGoi } from './CauHinhContext';
import { CongNhaSanXuat } from './CongNhaSanXuat';
import { napCauHinh } from './dang-nhap';

const goc = createRoot(document.getElementById('goc')!);
napCauHinh().then((ch) => {
  if (ch.che_do === 'nsx') {
    document.title = 'Ấp văn hóa số – Nhà sản xuất';
    goc.render(<StrictMode><CongNhaSanXuat /></StrictMode>);
    return;
  }
  document.title = `Quản trị – ${ch.don_vi.ten}`;
  if (ch.don_vi.giao_dien) document.documentElement.dataset.giaoDien = ch.don_vi.giao_dien;
  datTenGoi(ch.don_vi);
  goc.render(<StrictMode><App /></StrictMode>);
}).catch((e: Error) => {
  goc.render(<main className="giua"><p role="alert" className="bao-loi">{e.message}</p></main>);
});
