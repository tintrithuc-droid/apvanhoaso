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
  huongDan: ['Hướng dẫn sử dụng', 'How to use'],
  huongDanMoTa: ['Cách dùng màn hình tại nhà văn hóa và trang trên điện thoại. Không cần tài khoản.', 'How to use the touch screen at the community house and this site on your phone. No account needed.'],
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
  viTriCuaToi: ['Vị trí của tôi', 'My location'],
  dangLayViTri: ['Đang lấy vị trí…', 'Locating…'],
  viTriTuChoi: ['Chưa được phép dùng vị trí. Mở cài đặt trình duyệt, cho phép vị trí cho trang này rồi thử lại.', 'Location permission is off. Allow location for this site in browser settings, then retry.'],
  viTriLoi: ['Không lấy được vị trí. Ra chỗ thoáng hoặc bật định vị (GPS) rồi thử lại.', 'Could not get your location. Turn on GPS and retry.'],
  viTriKhongHoTro: ['Máy này không hỗ trợ lấy vị trí.', 'This device cannot share location.'],
  ganBanNhat: ['Gần bạn nhất', 'Nearest first'],
  cachBan: ['Khoảng cách', 'Distance'],
  xeMay: ['Xe máy', 'Motorbike'],
  diBo: ['Đi bộ', 'Walk'],
  kieuDi: ['Cách đi', 'Travel mode'],
  tuViTriCuaBan: ['Từ vị trí của bạn', 'From your location'],
  tuNhaVanHoa: ['Từ nhà văn hóa', 'From the community house'],
  diTuViTriToi: ['Đi từ vị trí của tôi', 'Start from my location'],
  dungViTriDeChiDuong: ['Cho phép dùng vị trí để vẽ đường đi từ chỗ bạn đứng. Vị trí chỉ dùng để tìm đường, không lưu lại.', 'Allow location to draw the route from where you are. It is used only for the route and is not stored.'],
  dungViTri: ['Dùng vị trí của tôi', 'Use my location'],
  dangTimDuong: ['Đang tìm đường…', 'Finding route…'],
  cacBuoc: ['Các bước đi', 'Steps'],
  moGoogleMaps: ['Mở Google Maps để dẫn đường bằng giọng nói', 'Open Google Maps for voice navigation'],
  moGoogleMapsNgan: ['Mở Google Maps', 'Open Google Maps'],
  duongThangGhiChu: ['Chưa tìm được đường theo bản đồ đường sá, đang vẽ đường chim bay để tham khảo hướng đi. Bấm Mở Google Maps để được dẫn đường chi tiết.', 'Road routing is unavailable, so a straight line is shown for direction only. Open Google Maps for turn-by-turn directions.'],
  doanCuoi: ['đi bộ thêm vào cổng', 'walk to the entrance'],
  duongVao: ['Đường vào', 'Getting in'],
  duongVaoGhiChu: ['Hướng dẫn của người địa phương', 'Local directions'],
  quaXa: ['Bạn đang ở quá xa (hơn 100 km). Bấm Mở Google Maps để được chỉ đường.', 'You are more than 100 km away. Use Google Maps for directions.'],
  timLai: ['Tìm lại từ chỗ tôi đang đứng', 'Re-route from here'],
  thongTinNhanh: ['Thông tin nhanh', 'Quick facts'],
  noiBat: ['Điểm nổi bật', 'Highlights'],
  gioMoCua: ['Giờ mở cửa', 'Opening hours'],
  xemGioCaTuan: ['Xem giờ cả tuần', 'Weekly hours'],
  phiThamQuan: ['Phí tham quan', 'Admission'],
  guiXe: ['Gửi xe', 'Parking'],
  xeLan: ['Lối xe lăn', 'Wheelchair access'],
  xeLanCo: ['Có lối đi cho xe lăn', 'Wheelchair accessible'],
  xeLanMotPhan: ['Một phần, cần người hỗ trợ', 'Partly, assistance needed'],
  xeLanKhong: ['Chưa có lối xe lăn', 'Not accessible'],
  ganDay: ['Gần đây', 'Nearby'],
  nguon: ['Nguồn', 'Source'],
  capNhat: ['Cập nhật', 'Updated'],
  anhThu: ['Ảnh', 'Photo'],
  moTaAnh: ['Ảnh của', 'Photo of'],
  daCoDuong: ['Đường đi', 'Route'],
  khongTimDuoc: ['Không tìm được đường đi.', 'Could not find a route.'],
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
