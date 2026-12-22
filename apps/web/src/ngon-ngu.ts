import { useSyncExternalStore } from 'react';

/** Chữ giao diện hai thứ tiếng. Nội dung bài viết, sản phẩm giữ nguyên tiếng Việt do cán bộ nhập. */
const TU = {
  trangChu: ['Trang chủ', 'Home'],
  banDo: ['Bản đồ', 'Map'],
  ocop: ['OCOP', 'OCOP'],
  tinTuc: ['Tin tức', 'News'],
  lichSu: ['Lịch sử', 'History'],
  sach: ['Sách', 'Books'],
  anhVideo: ['Ảnh, video', 'Photos'],
  timKiem: ['Tìm kiếm', 'Search'],
  goiYTim: ['Tìm điểm đến, sản phẩm, bài viết', 'Search places, products, articles'],
  tinNoiBat: ['Tin nổi bật', 'Featured'],
  dacSan: ['Đặc sản, OCOP', 'Local specialties'],
  xemTatCa: ['Xem tất cả', 'See all'],
  khamPhaBanDo: ['Khám phá bản đồ', 'Explore the map'],
  diemDen: ['điểm đến', 'places'],
  sanPham: ['sản phẩm', 'products'],
  cacAp: ['Các ấp', 'Hamlets'],
  quayLai: ['Quay lại', 'Back'],
  chiaSe: ['Chia sẻ', 'Share'],
  ngheDoc: ['Nghe đọc', 'Listen'],
  dungDoc: ['Dừng đọc', 'Stop'],
  chiDuong: ['Chỉ đường', 'Directions'],
  goiDien: ['Gọi', 'Call'],
  muaVu: ['Mùa vụ', 'Season'],
  gia: ['Giá tham khảo', 'Reference price'],
  moCua: ['Mở cửa', 'Opening hours'],
  diaChi: ['Địa chỉ', 'Address'],
  chuThe: ['Chủ thể', 'Producer'],
  noiSanXuat: ['Nơi sản xuất', 'Produced at'],
  sao: ['sao', 'stars'],
  sanPhamDacTrung: ['Sản phẩm đặc trưng', 'Specialty'],
  dangTai: ['Đang tải…', 'Loading…'],
  khongCo: ['Chưa có nội dung', 'Nothing here yet'],
  loiTai: ['Không tải được. Vui lòng thử lại.', 'Could not load. Please try again.'],
  thuLai: ['Thử lại', 'Retry'],
  ngoaiTuyen: ['Đang ngoại tuyến – hiển thị dữ liệu đã lưu', 'Offline – showing saved data'],
  trang: ['Trang', 'Page'],
  trangTruoc: ['Trang trước', 'Previous page'],
  trangSau: ['Trang sau', 'Next page'],
  tatCa: ['Tất cả', 'All'],
  danhSach: ['Danh sách', 'List'],
  tuyenThamQuan: ['Tuyến tham quan', 'Tours'],
  diem: ['điểm', 'stops'],
  gioiThieu: ['Giới thiệu', 'About'],
  soHo: ['hộ', 'households'],
  soDan: ['nhân khẩu', 'residents'],
  ketQua: ['kết quả', 'results'],
  khongThay: ['Không tìm thấy kết quả phù hợp.', 'No matching results.'],
  doiNgonNgu: ['EN – Đổi sang tiếng Anh', 'VI – Switch to Vietnamese'],
  dieuHuongChinh: ['Điều hướng chính', 'Main navigation'],
  duLieuMinhHoa: ['Ảnh minh họa', 'Illustration'],
  lienHe: ['Liên hệ', 'Contact'],
  xemTrenBanDo: ['Xem trên bản đồ', 'Show on map'],
  moBanDoNgoai: ['Mở bản đồ chỉ đường', 'Open in maps app'],
  khongTaiDuocBanDo: ['Không tải được bản đồ nền. Danh sách điểm vẫn dùng được bên dưới.', 'Base map unavailable. The list below still works.'],
} as const;
export type KhoaTu = keyof typeof TU;
export type NgonNgu = 'vi' | 'en';

const KHOA_LUU = 'apvhs.ngon-ngu';
let hienTai: NgonNgu = (() => {
  try { return localStorage.getItem(KHOA_LUU) === 'en' ? 'en' : 'vi'; } catch { return 'vi'; }
})();
const nghe = new Set<() => void>();

export function datNgonNgu(n: NgonNgu) {
  hienTai = n;
  try { localStorage.setItem(KHOA_LUU, n); } catch { /* chế độ riêng tư */ }
  document.documentElement.lang = n;
  nghe.forEach((f) => f());
}
export const layNgonNgu = () => hienTai;
export const dich = (k: KhoaTu, n: NgonNgu = hienTai) => TU[k][n === 'en' ? 1 : 0];

export function useNgonNgu() {
  const n = useSyncExternalStore((f) => { nghe.add(f); return () => nghe.delete(f); }, () => hienTai, () => 'vi' as NgonNgu);
  return { n, t: (k: KhoaTu) => dich(k, n), doi: () => datNgonNgu(n === 'vi' ? 'en' : 'vi') };
}
