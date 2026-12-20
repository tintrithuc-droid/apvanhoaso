# Đặc tả kỹ thuật – Ấp văn hóa số Châu Thành (V1, 19/12/2026)

Tài liệu nội bộ cho Team Lập trình. Bám bản định hướng gửi xã (V3) và bản mẫu giao diện đã chốt (phương án A):
https://claude.ai/artifact/8MJJ5KikuwKARcHYiddn6t

## 1. Phạm vi
Một nền tảng, hai phân hệ (Văn hóa số; Bản đồ số và OCOP), ba mặt tiếp xúc:
- **Trang quản trị** (web, cán bộ xã/ấp/chủ thể): duyệt nội dung, bản đồ, lịch phát, giao diện, 09 màn hình, thống kê, tài khoản.
- **Ứng dụng màn hình tại ấp** (Android kiosk 1080×1920 dọc): chế độ chờ theo cảm biến hiện diện (radar, mặc định) hoặc camera (tùy chọn), trang chính, bài viết + nghe đọc, sách, ảnh/video, bản đồ, OCOP.
- **Trang di động công khai** (PWA, mở bằng QR): trang chủ ấp, chi tiết điểm/sản phẩm, bản đồ, tin tức; song ngữ Việt - Anh.

## 2. Kiến trúc
```
[Android kiosk x9] --HTTPS/JSON+đồng bộ--> [Caddy] --> [api (Node/TS)] --> PostgreSQL 17 + PostGIS
[PWA di động]      --HTTPS-------------->   |          |--> Kho tệp S3 (SeaweedFS)
[Quản trị web]     --OIDC--> [Keycloak] <---'          '--> worker (ảnh nhiều cỡ, video HLS, sao lưu)
```
- Môi trường phát triển: máy .22, /opt/ap-van-hoa-so (compose "apvhs"), dữ liệu /home/ap-van-hoa-so/data, tên miền apvanhoaso.trithucsoft.vn (+ auth., s3.).
- Monorepo `apvanhoaso`:
  - `apps/api` – Fastify + TypeScript, SQL thuần qua `pg` với migration đánh số (`migrations/NNN_*.sql`), kiểm tra dữ liệu bằng JSON Schema của từng tuyến, đặc tả OpenAPI 3.1 sinh tự động từ chính các schema đó.
  - `apps/admin` – React + Vite + TypeScript, đăng nhập OIDC (Keycloak), i18n vi.
  - `apps/web` – PWA công khai (React/Vite, MapLibre GL), tối ưu 3G, SSR không bắt buộc.
  - `apps/kiosk-android` – Kotlin + Jetpack Compose, Android 11+, Device Owner/Lock Task, Room (lưu ngoại tuyến), WorkManager (đồng bộ), lớp `PhatHienNguoi` với hai nguồn: radar sóng mm qua cổng USB nối tiếp (usb-serial-for-android, mặc định) và CameraX + MediaPipe (tùy chọn, xử lý trên máy); TextToSpeech vi-VN.
  - `packages/ui-tokens` – design tokens 4 giao diện (Trang nhã, A Sông nước mặc định, B Vườn trái, C Đêm hội), dùng chung web và Android (xuất JSON → CSS vars / Compose theme).
  - `infra/` – docker-compose, Caddy, Keycloak realm export, sao lưu.

## 2a. Nhiều xã phường trên một hệ thống (Đợt 1c, anh Trí duyệt phương án C ngày 20/12/2026)
- Mỗi xã phường là một đơn vị (bảng `don_vi`): mã, tên, loại (xã/phường/đặc khu), tỉnh, cơ quan chủ quản, tên gọi đơn vị cơ sở (ấp, khu vực, khóm, thôn, tổ dân phố), giao diện mặc định, phân hệ bật/tắt, hạn mức, tên miền riêng, trạng thái (đang dựng, chạy thử, chính thức, tạm dừng).
- Nhận đơn vị theo tên miền: `<mã>.apvanhoaso.trithucsoft.vn` hoặc tên miền riêng; `quantri.apvanhoaso.trithucsoft.vn` là cổng nhà sản xuất. `GET /api/v1/cau-hinh` trả tên đơn vị, tên gọi, realm đăng nhập cho trang quản trị, PWA, màn hình.
- Tách dữ liệu: mọi bảng nghiệp vụ có `don_vi_id`; RLS của PostgreSQL (FORCE) chỉ mở dòng của đơn vị đặt trong biến phiên `app.don_vi`; khóa ngoại kèm đơn vị (kiểm tra khóa ngoại bỏ qua RLS); tài khoản CSDL của API không được là superuser/BYPASSRLS (API kiểm tra khi khởi động).
- Đăng nhập: mỗi đơn vị một realm `apvhs-<mã>` (Châu Thành giữ realm cũ `apvhs`); API chỉ nhận token đúng realm của tên miền đang truy cập. Nhà sản xuất dùng realm `nha-san-xuat`, vai trò `quan_ly_cao_nhat` (tạo, cấu hình, tạm dừng đơn vị) và `ky_thuat_nsx` (xem).
- Cổng nhà sản xuất (`/api/v1/nsx/*`): danh sách đơn vị kèm số liệu tổng hợp (chỉ đếm, không trả nội dung), tạo đơn vị (tự tạo realm, tài khoản quản trị đầu tiên, danh mục ấp; Keycloak lỗi thì hoàn tác), sửa cấu hình, đổi trạng thái có lý do, nhật ký `nhat_ky_nsx` chỉ thêm.
- Nhà sản xuất XEM được nội dung, điểm bản đồ, sản phẩm của nhiều xã cùng lúc (`GET /nsx/noi-dung`, `GET /nsx/don-vi/{mã}/{kiểu}/{id}`; anh Trí chốt 20/12/2026), không sửa: RLS `nsx_doc` chỉ mở quyền đọc.
- Chưa làm (đợt sau): phát hành APK theo kênh, xuất/nhập trọn gói một đơn vị.

## 3. Mô hình dữ liệu (chính)
| Bảng | Trường chính |
|---|---|
| `ap` | id, ma, ten, thu_tu, vi_tri (geometry Point) |
| `nguoi_dung` | id (sub Keycloak), ho_ten, vai_tro, ap_id (null = cấp xã) |
| `noi_dung` | id, loai (tin, lich_su, sach, anh, video), tieu_de, tom_tat, than_bai, ap_id/null=toàn xã, trang_thai (nhap, cho_duyet, da_duyet, tra_lai, go), ly_do_tra_lai, nguoi_gui, nguoi_duyet, ngay_duyet, lich_dang, lich_go, ngon_ngu, ai_ho_tro (bool, gắn nhãn) |
| `tep` | id, noi_dung_id, s3_key, loai, kich_co, cac_phien_ban (json) |
| `diem` | id, loai (di_tich, diem_vh, nvh, ocop, dac_san), ten, mo_ta, ap_id, vi_tri (Point), gio_mo_cua, lien_he (chỉ công khai khi co_dong_y), co_dong_y, trang_thai duyệt như noi_dung |
| `san_pham` | id, diem_id, ten, hang_sao_ocop, mua_vu, mo_ta, anh |
| `de_nghi_cap_nhat` | id, doi_tuong (diem/san_pham), du_lieu_moi (json), nguoi_gui, trang_thai |
| `tuyen` | id, ten, ds_diem (mảng có thứ tự), ap_id |
| `lich_phat` | id, ap_id/null, khung_gio, loai_uu_tien, su_kien |
| `man_hinh` | id, ap_id, ma_cau_hinh, phien_ban_app, lan_bao_cuoi, trang_thai, dung_luong_trong |
| `giao_dien` | pham_vi (xa/ap_id), ma_giao_dien (O/A/B/C), toi_sau_18h, le_tet |
| `thong_ke` | ngay, ap_id, loai (luot_cham, luot_co_nguoi_den, luot_quet_qr, luot_xem), doi_tuong_id, so_luong |
| `nhat_ky` | thoi_diem, nguoi, hanh_dong, doi_tuong, truoc, sau |

## 4. Vai trò (Keycloak realm `apvhs`)
- `quan_tri_xa`: toàn quyền, cấu hình giao diện, tài khoản.
- `duyet_noi_dung` (Phòng VH-XH): duyệt/trả lại/gỡ mọi nội dung, điểm, sản phẩm.
- `can_bo_ap`: tạo đề xuất trong phạm vi ap_id.
- `chu_the_ocop`: gửi đề nghị cập nhật cho điểm/sản phẩm của mình.
- `ky_thuat`: quản lý màn hình, lệnh từ xa.
Tài khoản quản trị bắt buộc xác thực hai lớp (TOTP).

## 5. API (tóm tắt, tiền tố /api/v1)
- Công khai (không đăng nhập): `GET /ap`, `GET /ap/{id}/trang-chu`, `GET /noi-dung?ap=&loai=`, `GET /diem?bbox=&loai=`, `GET /diem/{id}`, `GET /san-pham/{id}`, `GET /tuyen`, `POST /thong-ke/su-kien` (giới hạn tần suất).
- Quản trị (OIDC, tiền tố `/api/v1/quan-tri`): CRUD `noi-dung`, `diem`, `san-pham`, `tuyen`, `lich-phat`; `POST /noi-dung/{id}/gui-duyet|duyet|tra-lai|go`; `GET /nhat-ky`; `GET /toi`; `GET /hang-cho`; `GET/PUT /giao-dien`; `GET /man-hinh`, `POST /man-hinh/{id}/lenh` (tat, bat, khoi_dong_lai, cap_nhat); `GET /thong-ke/tong-hop`; `GET /xuat-du-lieu` (CSV, GeoJSON, zip ảnh gốc).
- Máy trạm (khóa thiết bị cấp khi quét mã cấu hình): `POST /may-tram/dang-ky`, `GET /may-tram/dong-bo?tu=<mốc>` (delta), `POST /may-tram/bao-tinh-trang`, `GET /may-tram/lenh`.
- Mã QR: `https://apvanhoaso.trithucsoft.vn/d/{ma}` chuyển tới trang điểm/sản phẩm, ghi lượt quét.

## 6. Yêu cầu phi chức năng (nghiệm thu)
- WCAG 2.2 AA; vùng chạm ≥ 44 px (kiosk ≥ 72 px); chữ thân kiosk ≥ 28 px.
- OWASP ASVS 5.0 mức 2; CSP chặt; giới hạn tần suất; kiểm tra định dạng tệp theo magic bytes; nhật ký đầy đủ.
- PWA: tải lần đầu < 3 giây trên 4G, Lighthouse ≥ 90 (Performance, Accessibility).
- Kiosk: chạy ngoại tuyến tối thiểu 7 ngày nội dung đã tải; đồng bộ delta; khởi động vào app < 30 giây sau mất điện.
- Nhận biết người đến: mặc định dùng mô-đun radar sóng mm (không ghi hình, hoạt động cả khi thiếu sáng, nhận biết người đứng yên), nối màn hình qua cáp USB–UART; ngưỡng khoảng cách, độ nhạy, thời gian giữ cấu hình từ quản trị. Camera là tùy chọn: chỉ xử lý trên máy, không lưu/gửi khung hình. Cả hai tắt được từ quản trị; mất tín hiệu cảm biến thì màn hình tự chuyển chế độ chạm để bật.
- Sao lưu hằng ngày mã hóa, 3-2-1, diễn tập khôi phục hằng quý.
- AI hỗ trợ biên tập: bật/tắt, hạn mức tháng, gắn nhãn nội dung có AI hỗ trợ, không gửi dữ liệu cá nhân ra ngoài.

## 7. Kế hoạch các đợt (mỗi đợt có bản chạy được trên .22 để anh Trí xem)
| Đợt | Nội dung | Vai trò chính |
|---|---|---|
| 1 | Monorepo, CI, API khung + CSDL + Keycloak realm, đăng nhập quản trị, CRUD nội dung + hàng chờ duyệt | Lập trình, Hệ thống |
| 2 | PWA công khai: trang chủ ấp, chi tiết điểm/sản phẩm, bản đồ MapLibre, QR | Lập trình, Giao diện |
| 3 | Bản đồ & OCOP trong quản trị, đề nghị cập nhật của chủ thể, tuyến tham quan | Lập trình |
| 4 | App Android kiosk: giao diện A, đồng bộ ngoại tuyến, nghe đọc, chế độ chờ, quản lý từ xa | Lập trình Android |
| 5 | Mô-đun nhận biết người đến (radar mặc định, camera tùy chọn) và nội dung theo ngữ cảnh, lịch phát, chọn giao diện (4 theme), thống kê | Lập trình |
| 6 | Kiểm thử (ISO 29119, OWASP), hiệu năng, tiếp cận; tài liệu theo vai trò; kiểm tra chéo độc lập | Kiểm thử, Tài liệu, Kiểm tra chéo |
