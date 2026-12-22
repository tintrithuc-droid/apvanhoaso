/*
 * Trình phục vụ ngoại tuyến (service worker) của trang điện thoại và màn hình tại ấp.
 * - Trang (HTML): lấy mạng trước, mất mạng thì dùng bản đã lưu.
 * - Mã, kiểu dáng, phông chữ (/assets/): lưu lâu dài (tên tệp có mã băm nên không bao giờ cũ).
 * - Ảnh tải lên (/api/v1/tep): lưu trước, dùng bản đã lưu (tên là băm nội dung). Ảnh mẫu (/api/v1/anh-mau): mạng trước (tên cố định, có thể đổi nội dung).
 * - Dữ liệu công khai (GET /api/v1/...): lấy mạng trước, mất mạng thì dùng bản đã lưu.
 * - Ô bản đồ nền (/o-ban-do/, qua máy chủ của hệ thống): lưu trước, tối đa 3000 ô để xem được khi mất mạng.
 * - Không lưu: trang quản trị, API quản trị, API máy trạm.
 */
// Đổi phiên bản kho khi cách lưu thay đổi: kho cũ (có thể đã lưu nhầm trang HTML thay tệp mã) bị xóa khi kích hoạt.
const PHIEN_BAN = 'apvhs-v3';
const KHO_TRANG = `${PHIEN_BAN}-trang`;
const KHO_TAI_NGUYEN = `${PHIEN_BAN}-tai-nguyen`;
const KHO_ANH = `${PHIEN_BAN}-anh`;
const KHO_DU_LIEU = `${PHIEN_BAN}-du-lieu`;
const TOI_DA_ANH = 600;
const KHO_BAN_DO = `${PHIEN_BAN}-ban-do`;
const TOI_DA_O_BAN_DO = 3000;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(KHO_TRANG).then((c) => c.addAll(['/', '/man-hinh/'])).catch(() => undefined).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (!k.startsWith(PHIEN_BAN)) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Chỉ dọn sau mỗi 50 lần thêm (đọc keys() tốn thời gian trên máy yếu); dọn theo thứ tự thêm vào, cũ nhất trước.
const demThem = {};
async function gioiHan(tenKho, toiDa) {
  demThem[tenKho] = (demThem[tenKho] || 0) + 1;
  if (demThem[tenKho] % 50 !== 1) return;
  const c = await caches.open(tenKho);
  const ds = await c.keys();
  for (let i = 0; i < ds.length - toiDa; i++) await c.delete(ds[i]);
}

async function mangTruoc(req, tenKho, duPhong) {
  const c = await caches.open(tenKho);
  try {
    const r = await fetch(req);
    if (r.ok) c.put(req, r.clone());
    return r;
  } catch (loi) {
    const cu = (await c.match(req)) || (duPhong && (await c.match(duPhong)));
    if (cu) return cu;
    throw loi;
  }
}

function laTrangHtml(r) {
  return (r.headers.get('content-type') || '').includes('text/html');
}

async function khoTruoc(req, tenKho, toiDa) {
  const c = await caches.open(tenKho);
  const cu = await c.match(req);
  if (cu && !laTrangHtml(cu)) return cu;
  const r = await fetch(req);
  // Chỉ lưu đúng loại tệp: trang HTML trả nhầm cho tệp mã/ảnh/ô bản đồ (tệp cũ đã bị thay khi cài bản mới) không được giữ lại.
  if (r.ok && !laTrangHtml(r)) { await c.put(req, r.clone()); if (toiDa) gioiHan(tenKho, toiDa); }
  else if (cu) await c.delete(req);
  return r;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const p = url.pathname;
  if (p.startsWith('/quan-tri') || p.startsWith('/api/v1/quan-tri') || p.startsWith('/api/v1/may-tram') || p.startsWith('/api/v1/nsx') || p.startsWith('/d/') || p.startsWith('/ung-dung/') || p.startsWith('/api/v1/qr/')) return;
  if (req.mode === 'navigate') {
    e.respondWith(mangTruoc(req, KHO_TRANG, p.startsWith('/man-hinh') ? '/man-hinh/' : '/'));
    return;
  }
  if (p.startsWith('/assets/') || p.endsWith('.woff2')) { e.respondWith(khoTruoc(req, KHO_TAI_NGUYEN)); return; }
  if (p.startsWith('/o-ban-do/')) { e.respondWith(khoTruoc(req, KHO_BAN_DO, TOI_DA_O_BAN_DO)); return; }
  if (p.startsWith('/api/v1/tep/')) { e.respondWith(khoTruoc(req, KHO_ANH, TOI_DA_ANH)); return; }
  if (p.startsWith('/api/v1/anh-mau/')) { e.respondWith(mangTruoc(req, KHO_ANH)); return; }
  if (p.startsWith('/api/v1/')) { e.respondWith(mangTruoc(req, KHO_DU_LIEU)); return; }
});
