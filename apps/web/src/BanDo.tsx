import { useEffect, useRef, useState } from 'react';
import type { Map as BanDoMl, Marker, StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// Luồng xử lý nền của thư viện bản đồ là tệp riêng, tự chứa: chép nguyên vào bản dựng và chỉ đường cho thư viện.
import urlLuongNen from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { TEN_LOAI_DIEM, type LoaiDiem } from './kieu';
import { useNgonNgu } from './ngon-ngu';

export interface DiemBanDo { id: number; ten: string; loai: LoaiDiem; vi_do: number; kinh_do: number }

/**
 * Nền bản đồ lấy từ cấu hình lúc dựng (VITE_KIEU_BAN_DO: đường dẫn tệp style.json của máy chủ bản đồ riêng).
 * Mặc định dùng ảnh nền OpenStreetMap để chạy thử; khi vận hành chính thức nên dùng máy chủ bản đồ riêng
 * (ví dụ tệp PMTiles khu vực Cần Thơ đặt trên máy chủ dự án) để màn hình tại ấp dùng được khi mất mạng
 * và đúng quy định về thể hiện chủ quyền trên bản đồ.
 */
function kieuNen(): string | StyleSpecification {
  const rieng = import.meta.env.VITE_KIEU_BAN_DO as string | undefined;
  if (rieng) return rieng;
  return {
    version: 8,
    sources: {
      osm: {
        // Ô bản đồ lấy qua chính máy chủ của hệ thống (/o-ban-do/): màn hình tại ấp chỉ cần vào được tên miền của xã,
        // mạng nơi đặt màn hình không cần phân giải tên máy chủ bản đồ bên ngoài; trình duyệt và máy trạm lưu lại ô đã xem.
        type: 'raster', tiles: [`${window.location.origin}/o-ban-do/{z}/{x}/{y}.png`], tileSize: 256, maxzoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      },
    },
    layers: [{ id: 'nen', type: 'raster', source: 'osm' }],
  };
}

const geoJson = (ds: DiemBanDo[], chon: number | null) => ({
  type: 'FeatureCollection' as const,
  features: ds.map((d) => ({
    type: 'Feature' as const, id: d.id,
    geometry: { type: 'Point' as const, coordinates: [d.kinh_do, d.vi_do] },
    properties: { id: d.id, mau: TEN_LOAI_DIEM[d.loai]?.mau ?? '#0B6E79', chon: d.id === chon ? 1 : 0 },
  })),
});

type Toa = [number, number];
const vungBao = (ds: Toa[]): [Toa, Toa] => {
  const xs = ds.map((d) => d[0]); const ys = ds.map((d) => d[1]);
  return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]];
};

/**
 * viTri: vị trí người xem [kinh độ, vĩ độ] (chấm xanh trên điện thoại; "Bạn đang ở đây" trên màn hình tại ấp, kèm nhanViTri).
 * duongDi: đường đi đã tìm (nét liền, viền trắng); khi có, khung nhìn căn vừa cả đường đi.
 * duongThang: true khi đường đi chỉ là đường chim bay (vẽ nét đứt, không giả là đường thật).
 */
export function BanDo({ diem, duongTuyen, chon, onChon, coLon = false, nhan, viTri, nhanViTri, duongDi, duongThang = false, dem = 0 }: {
  diem: DiemBanDo[]; duongTuyen?: Toa[]; chon: number | null; onChon: (id: number) => void; coLon?: boolean; nhan: string;
  viTri?: Toa | null; nhanViTri?: string; duongDi?: Toa[] | null; duongThang?: boolean;
  /** Tăng số này để căn lại khung nhìn (ví dụ khi người dùng bấm "Vị trí của tôi"). */
  dem?: number;
}) {
  const { t } = useNgonNgu();
  const khung = useRef<HTMLDivElement>(null);
  const bd = useRef<BanDoMl | null>(null);
  const thuVien = useRef<typeof import('maplibre-gl') | null>(null);
  const dauViTri = useRef<Marker | null>(null);
  const [loi, setLoi] = useState(false);
  const [sanSang, setSanSang] = useState(0);
  const goiChon = useRef(onChon);
  goiChon.current = onChon;

  // Tạo bản đồ một lần; thư viện bản đồ chỉ tải khi trang có bản đồ (tách gói riêng).
  useEffect(() => {
    let huy = false;
    (async () => {
      try {
        const ml = await import('maplibre-gl');
        if (!ml.getWorkerUrl?.()) ml.setWorkerUrl(urlLuongNen);
        if (huy || !khung.current) return;
        thuVien.current = ml;
        const m = new ml.Map({
          container: khung.current, style: kieuNen(), center: [105.86, 9.93], zoom: 13,
          attributionControl: { compact: !coLon }, cooperativeGestures: !coLon, dragRotate: false, pitchWithRotate: false,
        });
        m.touchZoomRotate.disableRotation();
        m.addControl(new ml.NavigationControl({ showCompass: false, visualizePitch: false }), 'top-right');
        m.on('error', (e) => { if (/tile|style|fetch/i.test(String(e.error?.message ?? ''))) setLoi(true); });
        m.on('load', () => {
          m.addSource('diem', { type: 'geojson', data: geoJson([], null) });
          m.addSource('tuyen', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
          m.addSource('duong-di', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
          m.addLayer({ id: 'tuyen', type: 'line', source: 'tuyen', paint: { 'line-color': '#FF8A5B', 'line-width': coLon ? 8 : 5, 'line-dasharray': [1.5, 1] } });
          const layout = { 'line-cap': 'round' as const, 'line-join': 'round' as const };
          m.addLayer({ id: 'duong-di-vien', type: 'line', source: 'duong-di', layout, paint: { 'line-color': '#FFFFFF', 'line-width': coLon ? 16 : 10 } });
          m.addLayer({ id: 'duong-di', type: 'line', source: 'duong-di', layout, paint: { 'line-color': '#1565C0', 'line-width': coLon ? 10 : 6 } });
          m.addLayer({
            id: 'duong-di-thang', type: 'line', source: 'duong-di', filter: ['==', ['get', 'thang'], 1],
            paint: { 'line-color': '#FFFFFF', 'line-width': coLon ? 4 : 2.5, 'line-dasharray': [2, 2] },
          });
          m.addLayer({
            id: 'diem', type: 'circle', source: 'diem',
            paint: {
              'circle-color': ['get', 'mau'],
              'circle-radius': ['case', ['==', ['get', 'chon'], 1], coLon ? 22 : 14, coLon ? 16 : 10],
              'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': coLon ? 5 : 3,
            },
          });
          m.on('click', 'diem', (e) => { const id = e.features?.[0]?.properties?.id; if (id != null) goiChon.current(Number(id)); });
          m.on('mouseenter', 'diem', () => { m.getCanvas().style.cursor = 'pointer'; });
          m.on('mouseleave', 'diem', () => { m.getCanvas().style.cursor = ''; });
          bd.current = m;
          if (!huy) setSanSang((x) => x + 1);
        });
      } catch {
        if (!huy) setLoi(true);
      }
    })();
    return () => { huy = true; dauViTri.current?.remove(); dauViTri.current = null; bd.current?.remove(); bd.current = null; };
  }, [coLon]);

  // Đường đi và dấu vị trí người xem.
  useEffect(() => {
    const m = bd.current;
    if (!m) return;
    (m.getSource('duong-di') as { setData?: (d: unknown) => void } | undefined)?.setData?.({
      type: 'FeatureCollection',
      features: duongDi && duongDi.length > 1 ? [{ type: 'Feature', properties: { thang: duongThang ? 1 : 0 }, geometry: { type: 'LineString', coordinates: duongDi } }] : [],
    });
  }, [duongDi, duongThang, sanSang]);

  useEffect(() => {
    const m = bd.current; const ml = thuVien.current;
    if (!m || !ml) return;
    if (!viTri) { dauViTri.current?.remove(); dauViTri.current = null; return; }
    // Đổi nhãn (ví dụ từ "Từ nhà văn hóa" sang vị trí người dùng) thì dựng lại dấu.
    if (dauViTri.current && dauViTri.current.getElement().dataset.nhan !== (nhanViTri ?? '')) { dauViTri.current.remove(); dauViTri.current = null; }
    if (!dauViTri.current) {
      const el = document.createElement('div');
      el.className = nhanViTri ? 'vi-tri-dau co-nhan' : 'vi-tri-dau';
      el.setAttribute('aria-hidden', 'true');
      el.dataset.nhan = nhanViTri ?? '';
      el.innerHTML = '<span class="vi-tri-cham"></span>';
      if (nhanViTri) { const b = document.createElement('b'); b.textContent = nhanViTri; el.appendChild(b); }
      dauViTri.current = new ml.Marker({ element: el, anchor: nhanViTri ? 'bottom' : 'center' }).setLngLat(viTri).addTo(m);
    } else dauViTri.current.setLngLat(viTri);
  }, [viTri, nhanViTri, sanSang]);

  // Căn khung nhìn vừa đường đi (hoặc vừa vị trí người xem và điểm gần nhất) khi có đường mới hoặc khi được yêu cầu.
  const daCanDuong = useRef('');
  useEffect(() => {
    const m = bd.current;
    if (!m) return;
    const ds: Toa[] = duongDi && duongDi.length > 1 ? [...duongDi] : [];
    if (!ds.length) return;
    // Chỉ căn lại khi có đường mới hoặc được yêu cầu: chấm vị trí di chuyển không kéo bản đồ, người dùng vẫn thu phóng được.
    const khoa = `${ds.length}:${ds[0]}:${ds[ds.length - 1]}:${dem}`;
    if (viTri) ds.push(viTri);
    if (daCanDuong.current === khoa) return;
    daCanDuong.current = khoa;
    m.fitBounds(vungBao(ds), { padding: coLon ? { top: 200, bottom: 160, left: 120, right: 120 } : 56, maxZoom: 17, duration: 0 });
  }, [duongDi, viTri, dem, sanSang, coLon]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cập nhật điểm, tuyến, điểm đang chọn; căn khung nhìn vừa các điểm.
  useEffect(() => {
    const m = bd.current;
    if (!m) return;
    (m.getSource('diem') as { setData?: (d: unknown) => void } | undefined)?.setData?.(geoJson(diem, chon));
    (m.getSource('tuyen') as { setData?: (d: unknown) => void } | undefined)?.setData?.({
      type: 'FeatureCollection',
      features: duongTuyen && duongTuyen.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: duongTuyen } }] : [],
    });
  }, [diem, duongTuyen, chon, sanSang]);

  const daCan = useRef('');
  const coDuong = !!(duongDi && duongDi.length > 1);
  useEffect(() => {
    const m = bd.current;
    if (!m || diem.length === 0 || coDuong) return;
    const khoa = `${diem.map((d) => d.id).join(',')}|${dem}|${viTri ? 1 : 0}`;
    if (daCan.current === khoa) return;
    daCan.current = khoa;
    const ds: Toa[] = diem.map((d) => [d.kinh_do, d.vi_do]);
    // Người xem ở xa (khác tỉnh) thì không kéo khung nhìn ra quá rộng; chấm vị trí vẫn hiện.
    if (viTri && ds.some((d) => Math.abs(d[0] - viTri[0]) < 0.3 && Math.abs(d[1] - viTri[1]) < 0.3)) ds.push(viTri);
    m.fitBounds(vungBao(ds), { padding: coLon ? 120 : 48, maxZoom: 16, duration: 0 });
  }, [diem, sanSang, coLon, coDuong, dem, viTri]);

  useEffect(() => {
    const m = bd.current; const d = diem.find((x) => x.id === chon);
    if (m && d && !coDuong) m.easeTo({ center: [d.kinh_do, d.vi_do], duration: 400 });
  }, [chon, diem, coDuong]);

  return (
    <div className="ban-do-khung">
      <div ref={khung} className="ban-do" role="region" aria-label={nhan} />
      {loi && <p className="ban-do-loi" role="status">{t('khongTaiDuocBanDo')}</p>}
    </div>
  );
}
