# Đặc tả kỹ thuật – Ấp văn hóa số (V2, 20/12/2026)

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
  - `apps/web` – một bản dựng cho mọi xã: trang điện thoại (PWA, `/`) và giao diện màn hình tại ấp (`/man-hinh`, 1080×1920). Service worker giữ trang và dữ liệu khi mất mạng; màn hình lưu gói đồng bộ trong IndexedDB.
  - `apps/kiosk-android` – lớp vỏ Android (Kotlin, Android 9+): WebView mở `/man-hinh`, Device Owner/Lock Task, đọc radar qua USB–UART (usb-serial-for-android, mặc định), camera đo chuyển động trên máy (CameraX, tùy chọn), khóa thiết bị trong Android Keystore, tự cập nhật qua `/ung-dung/phien-ban.json`. Thư viện `radar/` (Kotlin thuần) có kiểm thử riêng. Chi tiết: `apps/kiosk-android/README.md`.
    Lý do không viết giao diện riêng bằng Compose: một mã giao diện duy nhất cho màn hình, điện thoại và bản xem thử trên trình duyệt; sửa giao diện không cần phát hành APK; chế độ ngoại tuyến do service worker + IndexedDB đảm nhận.
  - `packages/ui-tokens` – design tokens 4 giao diện (Trang nhã, A Sông nước mặc định, B Vườn trái, C Đêm hội), dùng chung web và Android (xuất JSON → CSS vars / Compose theme).
  - `packages/huong-dan` – nội dung hướng dẫn sử dụng 6 vai trò dạng dữ liệu, dùng chung trang quản trị (mục Hướng dẫn, nút Hướng dẫn theo trang) và trang công khai cho người dân (/huong-dan).
  - `infra/` – docker-compose, Caddy, Keycloak realm export, sao lưu.

## 2a. Nhiều xã phường trên một hệ thống (Đợt 1c, anh Trí duyệt phương án C ngày 20/12/2026)
- Mỗi xã phường là một đơn vị (bảng `don_vi`): mã, tên, loại (xã/phường/đặc khu), tỉnh, cơ quan chủ quản, tên gọi đơn vị cơ sở (ấp, khu vực, khóm, thôn, tổ dân phố), giao diện mặc định, phân hệ bật/tắt, hạn mức, tên miền riêng, trạng thái (đang dựng, chạy thử, chính thức, tạm dừng).
- Nhận đơn vị theo tên miền: `<mã>.apvanhoaso.trithucsoft.vn` hoặc tên miền riêng; `quantri.apvanhoaso.trithucsoft.vn` là cổng nhà sản xuất. `GET /api/v1/cau-hinh` trả tên đơn vị, tên gọi, realm đăng nhập cho trang quản trị, PWA, màn hình.
- Tách dữ liệu: mọi bảng nghiệp vụ có `don_vi_id`; RLS của PostgreSQL (FORCE) chỉ mở dòng của đơn vị đặt trong biến phiên `app.don_vi`; khóa ngoại kèm đơn vị (kiểm tra khóa ngoại bỏ qua RLS); tài khoản CSDL của API không được là superuser/BYPASSRLS (API kiểm tra khi khởi động).
- Đăng nhập: mỗi đơn vị một realm `apvhs-<mã>` (Châu Thành giữ realm cũ `apvhs`); API chỉ nhận token đúng realm của tên miền đang truy cập. Nhà sản xuất dùng realm `nha-san-xuat`, vai trò `quan_ly_cao_nhat` (tạo, cấu hình, tạm dừng đơn vị, quản lý tài khoản của đơn vị) và `ky_thuat_nsx` (xem; thêm màn hình và cấp mã kích hoạt).
- Cổng nhà sản xuất (`/api/v1/nsx/*`): danh sách đơn vị kèm số liệu tổng hợp (chỉ đếm, không trả nội dung), tạo đơn vị (tự tạo realm, tài khoản quản trị đầu tiên, danh mục ấp; Keycloak lỗi thì hoàn tác), sửa cấu hình, đổi trạng thái có lý do, nhật ký `nhat_ky_nsx` chỉ thêm.
- Nhà sản xuất XEM được nội dung, điểm bản đồ, sản phẩm của nhiều xã cùng lúc (`GET /nsx/noi-dung`, `GET /nsx/don-vi/{mã}/{kiểu}/{id}`; anh Trí chốt 20/12/2026), không sửa: RLS `nsx_doc` chỉ mở quyền đọc.
- Cổng nhà sản xuất có thêm (21/12/2026): **Tài khoản của đơn vị** (tạo theo vai trò, đặt lại mật khẩu, khóa/mở) và **Màn hình các xã** (tình trạng mọi màn hình, thêm màn hình và cấp mã kích hoạt cho bất kỳ xã/ấp nào). Tài khoản dịch vụ `apvhs-cap-phat` cần thêm quyền `manage-users`, `view-users`, `query-users`, `view-realm` trên realm của xã.
- Chưa làm (đợt sau): phát hành APK theo kênh và tải APK lên từ cổng (hiện một kênh cho mọi xã, CI đăng bản thử nghiệm lên GitHub Releases thẻ `man-hinh-thu-nghiem`, kỹ thuật viên chép vào `/ung-dung/`), xuất/nhập trọn gói một đơn vị.

## 2b. Đã lập trình đến 20/12/2026 (PR #4)
- **Quản trị:** chọn giao diện (cả xã hoặc từng ấp), lịch phát, tuyến tham quan, màn hình tại ấp (mã kích hoạt, cấu hình nhận biết, lệnh từ xa, tình trạng), thống kê (lượt chạm, lượt có người đến, lượt quét QR, lượt xem), xuất dữ liệu đã đăng (CSV, GeoJSON), in mã QR, gán chủ thể OCOP cho điểm/sản phẩm.
- **Tải ảnh:** trình duyệt thu nhỏ ảnh (tối đa 1920 px, WebP/JPEG, bỏ EXIF/GPS) rồi gửi `POST /quan-tri/tep`; API kiểm tra magic bytes, tối đa 5 MB, đặt tên theo SHA-256 (chống trùng), lưu trong bảng `tep` theo đơn vị; đọc qua `GET /tep/{tên}` (cache bất biến, CSP sandbox).
- **Điện thoại (PWA):** trang chủ xã/ấp, tin, bài viết + nghe đọc (giọng tiếng Việt của máy), sách lật trang, bản đồ MapLibre (lọc loại điểm, chỉ đường), tuyến tham quan, OCOP, tìm kiếm không dấu, song ngữ Việt–Anh, cài lên màn hình chính, chạy khi mất mạng.
- **Màn hình tại ấp:** kích hoạt bằng mã XXXX-XXXX; đồng bộ delta 5 phút/lần; báo tình trạng và nhận lệnh 60 giây/lần; chế độ chờ trình chiếu theo lịch phát; trang chính 6 ô; giờ bật/tắt; tự về chế độ chờ sau thời gian không dùng; nhận biết người đến qua cầu nối Android.
- **Mã QR:** `https://<tên miền xã>/d/{tiền tố}{id}` (Caddy chuyển tới `/api/v1/qr/…`), ghi lượt quét rồi chuyển đến trang tương ứng.
- **Bản đồ nền:** mặc định ô bản đồ OpenStreetMap lấy QUA CHÍNH TÊN MIỀN CỦA XÃ (`/o-ban-do/{z}/{x}/{y}.png`, Caddy dịch vụ `web` chuyển tiếp và cho trình duyệt lưu 7 ngày; service worker giữ tối đa 3000 ô): màn hình tại ấp chỉ cần vào được tên miền xã (sửa lỗi 21/12/2026: mạng tại ấp không phân giải được tile.openstreetmap.org). Chạy chính thức nên dùng máy chủ ô bản đồ riêng (PMTiles/OpenMapTiles trên VPS Tri Thức, `VITE_KIEU_BAN_DO` + `BAN_DO_ORIGIN`) để tuân thủ chính sách sử dụng của OSM và thể hiện đúng chủ quyền (Hoàng Sa, Trường Sa).

## 2c. Chỉ đường và giới thiệu điểm (23/12/2026, anh Trí duyệt mẫu "thống nhất cách làm")
- **Hai lớp chỉ đường:** (1) API `POST /chi-duong` gọi bộ tìm đường **OSRM đặt trên máy chủ dự án** (xe máy = hồ sơ `bicycle`, đi bộ = `foot`; thời gian tính lại theo 25 km/giờ và 4,5 km/giờ) để vẽ đường và liệt kê các bước rẽ bằng tiếng Việt ngay trong ứng dụng; (2) nút **Mở Google Maps** (chỉ gửi tọa độ điểm đến, `travelmode` theo cách đi) để dẫn đường bằng giọng nói. Chưa bật OSRM hoặc OSRM không trả lời trong 4 giây: trả đường chim bay (×1,3 để ước thời gian) có ghi chú.
- **Riêng tư:** vị trí người dân gửi trong thân POST (nhật ký truy cập không có), không lưu, không gửi bên thứ ba; trình duyệt chỉ hỏi quyền vị trí khi người dùng bấm "Vị trí của tôi"/"Dùng vị trí của tôi"; vị trí chỉ giữ trong bộ nhớ trang. Chỉ đường đi từ nhà văn hóa (tọa độ công khai) được API giữ 15 phút; giới hạn 30 yêu cầu/phút; điểm đến phải đã duyệt; xuất phát cách điểm đến tối đa 100 km.
- **Màn hình tại ấp:** "Bạn đang ở đây" = tọa độ nhà văn hóa trong hồ sơ ấp; chọn điểm thì vẽ đường từ nhà văn hóa, 6 bước đầu, "Đường vào"; đường lưu 7 ngày trong máy (IndexedDB) để dùng khi mất mạng, không có thì vẽ đường chim bay; mã QR `c<id>-<mã ấp>` mở `/chi-duong/<id>?tu=<mã ấp>` trên điện thoại ("mang đường đi theo", có đếm lượt quét).
- **Trang điểm:** nhiều ảnh (ảnh đại diện + tối đa 9 ảnh thêm, chú thích, tác giả), trạng thái Đang mở/Đã đóng theo giờ từng ngày (giờ Việt Nam), thông tin nhanh (khoảng cách, giờ hôm nay, phí, gửi xe, lối xe lăn), điểm nổi bật, giới thiệu, giờ cả tuần, Đường vào, sản phẩm tại điểm, điểm gần đây, nguồn và ngày cập nhật. Bản đồ điện thoại có nút "Vị trí của tôi", xếp điểm gần nhất lên đầu.
- **Quản trị:** biểu mẫu điểm có các trường mới và nút **Thử chỉ đường từ nhà văn hóa** (`POST /quan-tri/thu-chi-duong`, dùng tọa độ đang nhập, chưa cần lưu); chủ thể OCOP đề nghị sửa được nổi bật, phí, gửi xe, đường vào.
- **Triển khai OSRM:** hai dịch vụ `osrm-xe-may`, `osrm-di-bo` (hồ sơ compose `chi-duong`, không mở cổng ra ngoài) + `infra/chi-duong/chuan-bi-du-lieu.sh` (tải OSM Geofabrik, cắt vùng Cần Thơ và lân cận, dựng MLD, thay dữ liệu bằng đổi tên thư mục, giữ bản cũ). Hướng dẫn, cập nhật hằng tháng, quay lại: `infra/chi-duong/README.md`.

## 3. Mô hình dữ liệu (chính)
| Bảng | Trường chính |
|---|---|
| `ap` | id, ma, ten, thu_tu, vi_tri (geometry Point) |
| `nguoi_dung` | id (sub Keycloak), ho_ten, vai_tro, ap_id (null = cấp xã) |
| `noi_dung` | id, loai (tin, lich_su, sach, anh, video), tieu_de, tom_tat, than_bai, ap_id/null=toàn xã, trang_thai (nhap, cho_duyet, da_duyet, tra_lai, go), ly_do_tra_lai, nguoi_gui, nguoi_duyet, ngay_duyet, lich_dang, lich_go, ngon_ngu, ai_ho_tro (bool, gắn nhãn) |
| `tep` | id, don_vi_id, ten (sha256 + đuôi), loai, kich_co, du_lieu (ảnh ≤ 5 MB) hoặc s3_key (video, tệp lớn), nguoi_tai |
| `diem` | id, loai (di_tich, diem_vh, nvh, ocop, dac_san), ten, mo_ta, ap_id, vi_tri (Point), gio_mo_cua, lien_he (chỉ công khai khi co_dong_y), co_dong_y, trang_thai duyệt như noi_dung; từ migration 008: ds_anh (jsonb, ≤ 9 ảnh nội bộ có chu_thich, tac_gia), noi_bat, phi_tham_quan, gui_xe, loi_xe_lan (co, mot_phan, khong, chua_ro), gio_theo_ngay (jsonb khóa "1"–"7"), duong_vao |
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

## 5. API (tóm tắt, tiền tố /api/v1; đặc tả đầy đủ tại /api/v1/openapi.json)
- Công khai (không đăng nhập): `GET /cau-hinh`, `GET /ap`, `GET /ap/{mã}`, `GET /noi-dung`, `GET /noi-dung/{id}`, `GET /diem`, `GET /diem/{id}`, `GET /san-pham`, `GET /san-pham/{id}`, `GET /tuyen`, `GET /tuyen/{id}`, `GET /tep/{tên}`, `GET /qr/{mã}`, `POST /thong-ke/su-kien` (giới hạn tần suất), `POST /chi-duong` (mục 2c).
- Quản trị (OIDC, tiền tố `/api/v1/quan-tri`): nội dung, điểm, sản phẩm (tạo/sửa/gửi duyệt/duyệt/trả lại/gỡ), `GET /hang-cho`, `GET /tong-quan`, đề nghị cập nhật (`GET /de-nghi`, `POST /de-nghi/{id}/xu-ly`), `GET/PUT /giao-dien`, `/lich-phat`, `/tuyen`, `GET /man-hinh`, `POST /man-hinh/{id}/ma-kich-hoat|vo-hieu|lenh`, `GET /thong-ke`, `GET /xuat/{tên}`, `POST /tep`, `GET /nhat-ky`, `GET /nguoi-dung`.
- Máy trạm (`Authorization: May-Tram <khóa>`, khóa cấp khi kích hoạt): `POST /may-tram/kich-hoat`, `GET /may-tram/dong-bo?tu=<mốc>` (delta + danh sách id còn lại), `POST /may-tram/bao-tinh-trang` (trả cấu hình và lệnh chờ), `POST /may-tram/lenh/{id}/ket-qua`, `POST /may-tram/thong-ke`.
- Nhà sản xuất (`/api/v1/nsx`, realm `nha-san-xuat`): đơn vị, trạng thái, xem nội dung nhiều xã; tài khoản của đơn vị (`GET/POST /don-vi/{mã}/tai-khoan`, `POST …/tai-khoan/{id}/dat-lai-mat-khau`, `POST …/tai-khoan/{id}/trang-thai`; mật khẩu tạm chỉ trả một lần, bắt đổi mật khẩu và cài TOTP khi đăng nhập lần đầu); màn hình các xã (`GET /man-hinh?don_vi=`, `POST /don-vi/{mã}/man-hinh` cấp mã kích hoạt 7 ngày trong hạn mức, `POST /don-vi/{mã}/man-hinh/{id}/ma-kich-hoat`). Mọi thao tác ghi `nhat_ky_nsx`, không ghi mật khẩu.

## 6. Yêu cầu phi chức năng (nghiệm thu)
- WCAG 2.2 AA; vùng chạm ≥ 44 px (kiosk ≥ 72 px); chữ thân kiosk ≥ 28 px.
- OWASP ASVS 5.0 mức 2; CSP chặt; giới hạn tần suất; kiểm tra định dạng tệp theo magic bytes; nhật ký đầy đủ.
- PWA: tải lần đầu < 3 giây trên 4G, Lighthouse ≥ 90 (Performance, Accessibility).
- Kiosk: chạy ngoại tuyến tối thiểu 7 ngày nội dung đã tải; đồng bộ delta; khởi động vào app < 30 giây sau mất điện.
- Nhận biết người đến: mặc định dùng mô-đun radar sóng mm (không ghi hình, hoạt động cả khi thiếu sáng, nhận biết người đứng yên), nối màn hình qua cáp USB–UART; ngưỡng khoảng cách, độ nhạy, thời gian giữ cấu hình từ quản trị. Camera là tùy chọn: chỉ xử lý trên máy, không lưu/gửi khung hình. Cả hai tắt được từ quản trị; mất tín hiệu cảm biến thì màn hình tự chuyển chế độ chạm để bật.
- Sao lưu hằng ngày mã hóa, 3-2-1, diễn tập khôi phục hằng quý.
- AI hỗ trợ biên tập: bật/tắt, hạn mức tháng, gắn nhãn nội dung có AI hỗ trợ, không gửi dữ liệu cá nhân ra ngoài.

## 7. Kế hoạch các đợt (đợt 1–5 đã lập trình đến 20/12/2026; còn lại là phần cần thiết bị và môi trường thật, mục 8)
| Đợt | Nội dung | Vai trò chính |
|---|---|---|
| 1 | Monorepo, CI, API khung + CSDL + Keycloak realm, đăng nhập quản trị, CRUD nội dung + hàng chờ duyệt | Lập trình, Hệ thống |
| 2 | PWA công khai: trang chủ ấp, chi tiết điểm/sản phẩm, bản đồ MapLibre, QR | Lập trình, Giao diện |
| 3 | Bản đồ & OCOP trong quản trị, đề nghị cập nhật của chủ thể, tuyến tham quan | Lập trình |
| 4 | App Android kiosk: giao diện A, đồng bộ ngoại tuyến, nghe đọc, chế độ chờ, quản lý từ xa | Lập trình Android |
| 5 | Mô-đun nhận biết người đến (radar mặc định, camera tùy chọn) và nội dung theo ngữ cảnh, lịch phát, chọn giao diện (4 theme), thống kê | Lập trình |
| 6 | Kiểm thử (ISO 29119, OWASP), hiệu năng, tiếp cận; tài liệu theo vai trò; kiểm tra chéo độc lập | Kiểm thử, Tài liệu, Kiểm tra chéo |

## 8. Việc cần môi trường thật (làm tiếp khi có)
| Việc | Cần gì | Ghi chú |
|---|---|---|
| Triển khai lên máy chủ | DNS `*.apvanhoaso` → máy chủ; VPS dự án | Theo `infra/README-nhieu-don-vi.md`; dựng ảnh `api`, `admin`, `web` |
| Hai tài khoản CSDL, realm Keycloak | Quyền quản trị PostgreSQL, Keycloak | `apvhs_chu`/`apvhs_api`; client `apvhs-cap-phat`; SMTP gửi thư mời |
| Bật bộ tìm đường OSRM | Kiểm tra RAM trống trên máy chủ (chung QLDA), mạng tải Geofabrik | `infra/chi-duong/README.md`; đo RAM, dung lượng thật lần dựng đầu; đặt cron làm mới hằng tháng. Tọa độ nhà văn hóa các ấp phải nhập đúng trong hồ sơ ấp |
| Nội dung giới thiệu điểm | Ảnh thật, giờ mở cửa, đường vào của từng điểm | Dữ liệu mẫu Ngã Sáu đang để chữ trong ngoặc vuông ở "Đường vào" để cán bộ thay bằng thông tin thật |
| Máy chủ ô bản đồ riêng | Dung lượng VPS (~1–2 GB cho Việt Nam) | Thay ô OSM dùng thử; kiểm tra thể hiện Hoàng Sa, Trường Sa |
| Video dung lượng lớn | SeaweedFS (S3) | Bảng `tep` đã có cột `s3_key`; ảnh hiện lưu trong CSDL |
| Dựng, ký APK | Máy có Android SDK, khóa ký chính thức | CI dựng bản gỡ lỗi để kiểm tra; khóa ký giữ tại Tri Thức |
| Thử trên màn hình thật | Màn hình 55 inch Android | Device Owner, lock task, tắt/bật màn hình, âm lượng, cập nhật im lặng, chạy 7 ngày |
| Module radar | Màn hình thật có radar cắm cổng serial trên bo (RK3576) | Đã có: đọc cổng serial trên bo (`/dev/ttyS*`, thư viện `com.licheedev:android-serialport`) và USB–UART; tự dò cổng, baud (9600/115200/256000), giao thức (LD2410, dòng chữ, mẫu hex khai báo); lệnh hỏi định kỳ (ví dụ `F0` ở 9600); màn hình Thử cổng radar. Cần thử thật: cổng nào (COMA–COMD ↔ ttyS?), quyền đọc ghi cổng của ứng dụng (nếu không có 666 phải nhờ hãng mở), chuỗi byte module trả về khi có/không người để điền mẫu, độ trễ phát hiện |
| Kiểm thử bảo mật, hiệu năng | Môi trường chạy thử có tên miền thật | OWASP ZAP, Lighthouse, đo tải đồng bộ 9 màn hình |
| Hoàn thiện hình trong tài liệu hướng dẫn | Hệ thống chạy trên tên miền thật, màn hình thật | Chụp lại: màn hình đăng nhập Keycloak; màn hình Cài đặt của ứng dụng Android; bản đồ có nền thật (ảnh hiện tại dùng nền trống); mã QR mang tên miền thật. Bộ dựng tài liệu ở thư mục `nguon-tao-tai-lieu` chạy lại được |
| Trang bìa tài liệu | Tên chủ đầu tư chính thức | Thêm dòng chủ đầu tư khi có quyết định giao |
