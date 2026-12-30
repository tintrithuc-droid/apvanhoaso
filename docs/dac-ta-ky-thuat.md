# Đặc tả kỹ thuật – Hệ thống Ấp văn hóa số (V4, 22/12/2026)

Tài liệu kỹ thuật của sản phẩm: phạm vi, kiến trúc, dữ liệu, phân quyền, giao diện lập trình (API), yêu cầu phi chức năng,
hiện trạng triển khai và những việc còn lại. Viết theo mã nguồn bản `da30c42` (đang chạy trên máy chủ dự án từ 22/12/2026)
và bản sửa `a469d04`. Bản mẫu giao diện đã chốt (phương án A – Sông nước): https://claude.ai/artifact/8MJJ5KikuwKARcHYiddn6t

## 1. Phạm vi

Một nền tảng dùng chung cho nhiều xã phường, hai phân hệ (Văn hóa số; Bản đồ số và sản phẩm OCOP), năm nơi sử dụng:

| Nơi sử dụng | Người dùng | Địa chỉ |
|---|---|---|
| Trang quản trị của xã | Cán bộ xã, cán bộ ấp, chủ thể OCOP, kỹ thuật viên | `https://<mã xã>.apvanhoaso.trithucsoft.vn/quan-tri/` |
| Màn hình cảm ứng tại nhà văn hóa ấp | Người dân tại ấp | Ứng dụng Android mở `https://<mã xã>.apvanhoaso.trithucsoft.vn/man-hinh` |
| Trang điện thoại (PWA, mở bằng mã QR) | Người dân, khách tham quan | `https://<mã xã>.apvanhoaso.trithucsoft.vn/` |
| Cổng nhà sản xuất | Cán bộ Tri Thức (quản lý cao nhất, kỹ thuật) | `https://quantri.apvanhoaso.trithucsoft.vn/quan-tri/` |
| Môi trường thử radar (giả lập) | Kỹ thuật viên, người đào tạo | `https://<mã xã>.apvanhoaso.trithucsoft.vn/thu-radar` |

Xã Châu Thành có mã `chau-thanh`: `https://chau-thanh.apvanhoaso.trithucsoft.vn`.

## 2. Kiến trúc

```
[Ứng dụng màn hình Android x9] --HTTPS--+
[Trang điện thoại PWA]         --HTTPS--+--> [Caddy: TLS, định tuyến theo tên miền]
[Trang quản trị, cổng NSX]     --HTTPS--+        |-- /api/*        --> api   (Node 22, Fastify)  --> PostgreSQL 17 + PostGIS
                                                 |-- /quan-tri/*   --> admin (React, tệp tĩnh)      (RLS tách từng xã)
                                                 |-- /d/*          --> api /api/v1/qr/*  (mã QR in ra)
                                                 '-- còn lại       --> web   (PWA, /man-hinh, /thu-radar, /o-ban-do/, /ung-dung/)
[Trình duyệt] --OIDC (Authorization Code + PKCE)--> [Keycloak 26: realm mỗi xã + realm nha-san-xuat]
```

### 2.1. Mã nguồn (kho `tintrithuc-droid/apvanhoaso`, monorepo pnpm)

| Thư mục | Nội dung |
|---|---|
| `apps/api` | API Fastify + TypeScript; SQL thuần qua `pg`, migration đánh số `migrations/NNN_*.sql` (tự chạy khi khởi động); kiểm tra dữ liệu bằng JSON Schema của từng tuyến; đặc tả OpenAPI 3.1 sinh từ chính các schema tại `/api/v1/openapi.json` |
| `apps/admin` | Trang quản trị React + Vite + TypeScript, đăng nhập OIDC (oidc-client-ts, token giữ trong sessionStorage), cùng một bản dựng phục vụ cả trang quản trị xã và cổng nhà sản xuất (chọn theo `GET /api/v1/cau-hinh`) |
| `apps/web` | Một bản dựng cho mọi xã: trang điện thoại `/` (PWA, MapLibre GL), giao diện màn hình tại ấp `/man-hinh` (1080×1920 dọc), môi trường thử radar `/thu-radar`. Service worker giữ trang, dữ liệu, tối đa 3000 ô bản đồ; màn hình lưu gói đồng bộ trong IndexedDB |
| `apps/kiosk-android` | Ứng dụng Android (Kotlin, Android 9+): WebView mở `/man-hinh`, chế độ một ứng dụng (Device Owner, Lock Task), đọc radar, camera đo chuyển động (tùy chọn), tự cập nhật. Thư viện `radar/` Kotlin thuần có kiểm thử riêng |
| `packages/ui-tokens` | Bộ màu 4 giao diện (Trang nhã, A Sông nước mặc định, B Vườn trái, C Đêm hội), kiểm thử tương phản WCAG 2.2 AA |
| `packages/huong-dan` | Nội dung hướng dẫn sử dụng 6 vai trò dạng dữ liệu, theo tên gọi từng đơn vị; dùng chung mục Hướng dẫn trong trang quản trị (`#/huong-dan`, nút Hướng dẫn theo trang) và trang công khai cho người dân `/huong-dan` |
| `infra/` | Compose dịch vụ ứng dụng, mẫu Caddy, realm Keycloak mẫu, hướng dẫn vận hành nhiều xã phường |

Lý do màn hình tại ấp dùng giao diện web trong WebView thay cho giao diện Android riêng: một mã giao diện cho màn hình, điện thoại và
bản xem thử; sửa giao diện không cần phát hành lại ứng dụng; chạy ngoại tuyến bằng service worker và IndexedDB.

### 2.2. Thành phần chạy trên máy chủ

| Dịch vụ | Ảnh | Cổng | Ghi chú |
|---|---|---|---|
| `api` | `apvhs/api:<phiên bản>` | 127.0.0.1:3101 | Chỉ đọc hệ tệp, bỏ mọi quyền hệ thống (`cap_drop: ALL`) |
| `admin` | `apvhs/admin:<phiên bản>` | 127.0.0.1:3102 | Tệp tĩnh qua Caddy nội bộ |
| `web` | `apvhs/web:<phiên bản>` | 127.0.0.1:3103 | Tệp tĩnh, chuyển tiếp ô bản đồ `/o-ban-do/`, phục vụ bản cài Android `/ung-dung/` |
| `keycloak` | `quay.io/keycloak/keycloak:26.8` | nội bộ | Đăng nhập, xác thực hai lớp |
| `db` | `postgis/postgis:17-3.6` | nội bộ | Hai cơ sở dữ liệu `apvhs`, `keycloak` |
| `s3` | `chrislusf/seaweedfs` | nội bộ | Kho tệp S3 cho video, tệp lớn (đã dựng, chưa dùng) |

Ra Internet chỉ qua Caddy (cổng 80/443). Chi tiết lệnh vận hành: tài liệu *Hướng dẫn vận hành hệ thống*.

## 3. Nhiều xã phường trên một hệ thống

- Mỗi xã phường là một **đơn vị** (bảng `don_vi`): mã, tên, loại (xã, phường, đặc khu), tỉnh, cơ quan chủ quản, tên gọi đơn vị cơ sở
  (ấp, khu vực, khóm, thôn, tổ dân phố), giao diện mặc định, phân hệ bật/tắt, hạn mức (dung lượng, số màn hình, lượt AI/tháng),
  tên miền riêng, ngày hết bảo hành, trạng thái (đang dựng, chạy thử, chính thức, tạm dừng).
- **Nhận đơn vị theo tên miền:** `<mã>.apvanhoaso.trithucsoft.vn` hoặc tên miền riêng; `quantri.apvanhoaso.trithucsoft.vn` là cổng nhà sản xuất
  (địa chỉ gốc tự chuyển vào `/quan-tri/`). `GET /api/v1/cau-hinh` trả tên đơn vị, tên gọi đơn vị cơ sở và realm đăng nhập.
- **Tách dữ liệu:** mọi bảng nghiệp vụ có `don_vi_id`; chính sách RLS của PostgreSQL (bật FORCE) chỉ mở dòng của đơn vị đặt trong biến phiên
  `app.don_vi`; khóa ngoại kèm đơn vị. API dùng tài khoản CSDL thường `apvhs_api` (không superuser, không BYPASSRLS, không sở hữu bảng)
  và từ chối khởi động nếu sai; migration chạy bằng tài khoản chủ bảng `apvhs_chu`.
- **Đăng nhập:** mỗi đơn vị một realm Keycloak `apvhs-<mã>` (Châu Thành giữ realm `apvhs`); API chỉ nhận token đúng realm của tên miền đang truy cập.
  Nhà sản xuất dùng realm `nha-san-xuat`.
- **Nhà sản xuất xem được nội dung nhiều xã** (anh Trí chốt 20/12/2026), không sửa: chính sách RLS `nsx_doc` chỉ mở quyền đọc.
- **Cấp phát tự động:** tạo đơn vị trên cổng thì API gọi Keycloak (tài khoản dịch vụ `apvhs-cap-phat` của realm `master`) tạo realm từ mẫu,
  tài khoản quản trị đầu tiên, danh mục đơn vị cơ sở; Keycloak lỗi thì hoàn tác. Tài khoản dịch vụ cần client scope `kc-admin-api` (Keycloak 26)
  và, với realm có từ trước, vai trò `manage-users`, `view-users`, `query-users`, `view-realm` của client `<realm>-realm`.
- Tên miền của xã mới phải được thêm vào khối Caddy (Caddy dùng chung với hệ thống khác nên không bật cấp chứng chỉ theo yêu cầu).

## 4. Chức năng đã lập trình (đến 22/12/2026)

### 4.1. Trang quản trị của xã

| Nhóm | Chức năng |
|---|---|
| Điều hành | Tổng quan toàn xã; hàng chờ duyệt (xem trước, duyệt và đăng, trả lại kèm lý do, gỡ kèm lý do); đề nghị cập nhật của chủ thể OCOP (áp dụng, từ chối) |
| Nội dung | Bài viết (tin tức, lịch sử, album ảnh, video), sách điện tử soạn theo trang, lật trang xem trước; nghe đọc bằng giọng tiếng Việt của máy |
| Bản đồ số | Điểm trên bản đồ (di tích, điểm văn hóa, nhà văn hóa, cơ sở OCOP, đặc sản), sản phẩm OCOP (hạng sao, mùa vụ, giá tham khảo), gán chủ thể, tuyến tham quan, in mã QR |
| Màn hình | Danh sách 09 màn hình và tình trạng; thêm màn hình, lấy mã kích hoạt; cấu hình (giờ bật/tắt, âm lượng, thời gian chờ, nhận biết người đến, kết nối radar); lệnh từ xa; liên kết mở môi trường thử radar với thông số đang đặt |
| Lịch phát, giao diện | Lịch phát theo khung giờ và sự kiện; chọn 1 trong 4 giao diện cho cả xã hoặc từng ấp |
| Thống kê | Lượt chạm, lượt có người đến, lượt quét QR, lượt xem; theo ngày, theo ấp |
| Danh mục | Hồ sơ các ấp; nhật ký thao tác (chỉ thêm); xuất dữ liệu đã đăng (CSV, GeoJSON) |

Quy trình nội dung: `nhap` → gửi duyệt → `cho_duyet` → duyệt → `da_duyet` (hiện công khai trong khung lịch đăng/gỡ);
`cho_duyet` → trả lại kèm lý do → `tra_lai`; `da_duyet` → gỡ kèm lý do → `go`. Người tạo hoặc người sửa sau cùng không tự duyệt nội dung đó.

Tải ảnh: trình duyệt thu nhỏ ảnh (tối đa 1920 px, WebP/JPEG, bỏ EXIF/GPS) rồi gửi `POST /quan-tri/tep`; API kiểm tra magic bytes, tối đa 5 MB,
đặt tên theo SHA-256, lưu trong bảng `tep` theo đơn vị; đọc qua `GET /tep/{tên}` (cache bất biến, CSP sandbox).

### 4.2. Cổng nhà sản xuất

| Mục | Chức năng |
|---|---|
| Các xã, phường | Danh sách đơn vị kèm số liệu tổng hợp (chỉ đếm); xem chi tiết; sửa cấu hình; đổi trạng thái có lý do |
| Tạo xã, phường | Tạo đơn vị mới: realm, tài khoản quản trị đầu tiên (mật khẩu tạm hiện một lần), danh mục đơn vị cơ sở |
| Tài khoản của đơn vị | Tạo tài khoản theo vai trò (gắn ấp với cán bộ ấp), đặt lại mật khẩu (mật khẩu tạm hiện một lần), khóa/mở khóa (khóa thì đăng xuất mọi phiên) |
| Màn hình các xã | Tình trạng mọi màn hình; thêm màn hình và cấp mã kích hoạt 7 ngày cho bất kỳ xã/ấp nào trong hạn mức; cấp lại mã |
| Nội dung các xã | Xem nội dung, điểm, sản phẩm của nhiều xã (chỉ đọc) |
| Nhật ký | Mọi thao tác của nhà sản xuất (bảng `nhat_ky_nsx`, chỉ thêm, không ghi mật khẩu) |

### 4.3. Trang điện thoại (PWA)

Trang chủ xã và từng ấp, tin tức, bài viết kèm nghe đọc, tủ sách có kệ và tìm sách, sách lật trang như giấy thật (mục 4.9), bản đồ MapLibre (lọc loại điểm, chỉ đường), tuyến tham quan,
sản phẩm OCOP, tìm kiếm không dấu, song ngữ Việt – Anh, cài lên màn hình chính, chạy khi mất mạng. Trang rộng từ 900 px dàn nhiều cột
(dùng được trên màn hình lớn).

### 4.4. Màn hình tại ấp

- Kích hoạt bằng mã `XXXX-XXXX`; khóa thiết bị lưu trong kho mã hóa của Android.
- Đồng bộ thay đổi 5 phút/lần; báo tình trạng và nhận lệnh 60 giây/lần; chạy khi mất mạng bằng dữ liệu đã đồng bộ.
- Chế độ chờ trình chiếu theo lịch phát; trang chính 6 ô; giờ bật/tắt; tự về chế độ chờ sau thời gian không dùng.
- Nhận biết người đến: có người thì thoát chế độ chờ và chào; ngoài giờ hoạt động chỉ đếm lượt, không sáng đèn, không chào.
- Lệnh từ xa: tắt màn hình, bật màn hình, khởi động lại, đồng bộ ngay, cập nhật ứng dụng, tải lại giao diện. Âm lượng đặt trong cấu hình màn hình.

### 4.5. Ứng dụng màn hình Android (phiên bản 1.1.0, mã 3)

- Chế độ một ứng dụng (Device Owner, Lock Task), tự mở khi bật máy; Android chỉ tự cập nhật hệ điều hành trong khung 02:00–04:00.
- Mở cài đặt tại chỗ: chạm 7 lần góc trên bên trái trong 4 giây rồi nhập mã PIN (sai 5 lần khóa 5 phút).
- **Radar:** đọc cổng serial gắn trên bo mạch (`/dev/ttyS*`, thư viện `com.licheedev:android-serialport`) hoặc bộ chuyển USB–UART
  (CH340/CH343, CP210x, FTDI, PL2303, CDC). Tự dò cổng, tốc độ (9600, 115200, 256000), giao thức (LD2410, dòng chữ, mẫu hex khai báo);
  lệnh hỏi định kỳ (ví dụ `F0` ở 9600 baud). Màn hình **Thử cổng radar**: chọn cổng, tốc độ, gửi hex, xem byte nhận về, lưu cấu hình.
  Không bao giờ tự đổi quyền cổng; cổng thiếu quyền báo `khong_co_quyen_doc_ghi`; module im quá 30 giây báo `mat_du_lieu_30_giay`.
- Camera (tùy chọn): chỉ so độ sáng lưới 32×24 ô giữa hai khung hình; không lưu, không gửi hình, không nhận dạng khuôn mặt.
- Tự cập nhật lúc 03:30 hằng ngày hoặc theo lệnh từ xa, từ `https://<tên miền xã>/ung-dung/phien-ban.json`; kiểm tra SHA-256 và chữ ký số.
- Nút **Mở hỗ trợ từ xa (AnyDesk)** trong Cài đặt; gói hỗ trợ được chạy cùng chế độ một ứng dụng (cấu hình `goi_ho_tro`).

### 4.6. Môi trường thử radar (giả lập)

Trang `/thu-radar`: sơ đồ vùng radar, đặt người bằng cách chạm, 4 kịch bản mẫu, cấu hình khoảng cách/độ nhạy/thời gian giữ, nhật ký phản ứng,
nút rút ngắn thời gian; nhúng màn hình tại ấp thật ở chế độ giả lập (`/man-hinh?gia-lap=1`). Màn hình giả lập lấy `GET /api/v1/may-tram/gia-lap`
(không cần khóa, chỉ nội dung đang công khai), không lưu vào máy, không gửi thống kê hay tình trạng. Bộ lọc `apps/web/src/thu-radar/loc.ts`
giữ đúng quy tắc của `BoLocCoNguoi` trong ứng dụng Android. Đây là công cụ chuẩn bị và đào tạo, không thay cho thử với radar thật.

### 4.7. Mã QR và bản đồ nền

- Mã QR in ra có dạng `https://<tên miền xã>/d/{tiền tố}{id}`; Caddy chuyển tới `/api/v1/qr/…`, API ghi lượt quét rồi chuyển đến trang tương ứng.
- Bản đồ nền chạy thử: ô OpenStreetMap lấy qua chính tên miền của xã (`/o-ban-do/{z}/{x}/{y}.png`, dịch vụ `web` chuyển tiếp, trình duyệt lưu 7 ngày),
  nên mạng tại ấp chỉ cần vào được tên miền xã. Chạy chính thức dùng máy chủ ô bản đồ riêng (`KIEU_BAN_DO`, `BAN_DO_ORIGIN`).

### 4.8. Chỉ đường và giới thiệu điểm (23/12/2026)
- **Hai lớp chỉ đường:** (1) API `POST /chi-duong` gọi bộ tìm đường **OSRM đặt trên máy chủ dự án** (xe máy = hồ sơ `bicycle`, đi bộ = `foot`; thời gian tính lại theo 25 km/giờ và 4,5 km/giờ) để vẽ đường và liệt kê các bước rẽ bằng tiếng Việt ngay trong ứng dụng; (2) nút **Mở Google Maps** (chỉ gửi tọa độ điểm đến, `travelmode` theo cách đi) để dẫn đường bằng giọng nói. Chưa bật OSRM hoặc OSRM không trả lời trong 4 giây: trả đường chim bay (×1,3 để ước thời gian) có ghi chú.
- **Riêng tư:** vị trí người dân gửi trong thân POST (nhật ký truy cập không có), không lưu, không gửi bên thứ ba; trình duyệt chỉ hỏi quyền vị trí khi người dùng bấm "Vị trí của tôi"/"Dùng vị trí của tôi"; vị trí chỉ giữ trong bộ nhớ trang. Chỉ đường đi từ nhà văn hóa (tọa độ công khai) được API giữ 15 phút; giới hạn 30 yêu cầu/phút; điểm đến phải đã duyệt; xuất phát cách điểm đến tối đa 100 km.
- **Màn hình tại ấp:** "Bạn đang ở đây" = tọa độ nhà văn hóa trong hồ sơ ấp; chọn điểm thì vẽ đường từ nhà văn hóa, 6 bước đầu, "Đường vào"; đường lưu 7 ngày trong máy (IndexedDB) để dùng khi mất mạng, không có thì vẽ đường chim bay; mã QR `c<id>-<mã ấp>` mở `/chi-duong/<id>?tu=<mã ấp>` trên điện thoại ("mang đường đi theo", có đếm lượt quét).
- **Trang điểm:** nhiều ảnh (ảnh đại diện + tối đa 9 ảnh thêm, chú thích, tác giả), trạng thái Đang mở/Đã đóng theo giờ từng ngày (giờ Việt Nam), thông tin nhanh (khoảng cách, giờ hôm nay, phí, gửi xe, lối xe lăn), điểm nổi bật, giới thiệu, giờ cả tuần, Đường vào, sản phẩm tại điểm, điểm gần đây, nguồn và ngày cập nhật. Bản đồ điện thoại có nút "Vị trí của tôi", xếp điểm gần nhất lên đầu.
- **Quản trị:** biểu mẫu điểm có các trường mới và nút **Thử chỉ đường từ nhà văn hóa** (`POST /quan-tri/thu-chi-duong`, dùng tọa độ đang nhập, chưa cần lưu); chủ thể OCOP đề nghị sửa được nổi bật, phí, gửi xe, đường vào.
- **Triển khai OSRM:** hai dịch vụ `osrm-xe-may`, `osrm-di-bo` (hồ sơ compose `chi-duong`, không mở cổng ra ngoài) + `infra/chi-duong/chuan-bi-du-lieu.sh` (tải OSM Geofabrik, cắt vùng Cần Thơ và lân cận, dựng MLD, thay dữ liệu bằng đổi tên thư mục, giữ bản cũ). Hướng dẫn, cập nhật hằng tháng, quay lại: `infra/chi-duong/README.md`.

### 4.9. Kệ sách điện tử lật trang (30/12/2026)

Anh Trí duyệt phương án ngày 30/12/2026 (bản mẫu và tài liệu giải pháp: https://claude.ai/artifact/K3MK9sc7k1yyr5AN5gxvth).

- **Kệ sách** (`ke_sach`, migration 010): mỗi xã có kệ riêng (tên 2–60 ký tự, không trùng, thứ tự). Xã mới tự có 5 kệ: Quê hương – Lịch sử,
  Kỹ năng số, Nông nghiệp – OCOP, Pháp luật – Đời sống, Thiếu nhi. Kệ **Sách mới** tự lấy sách duyệt trong 30 ngày (tối đa 10 cuốn).
  Xóa kệ thì sách chuyển về **Sách khác**, không mất sách. Quyền sửa kệ: `quan_tri_xa`.
- **Sách**: thêm `tac_gia`, `ke_id`, `kieu_sach` (`soan` = soạn chữ từng trang, tự chia trang theo khổ màn hình; `anh` = mỗi trang một ảnh,
  dùng cho sách tải từ PDF). Thống kê có loại `lat_trang`.
- **Tìm sách**: gõ không dấu, khớp đầu từ trong tựa, tác giả, tên kệ, giới thiệu; tô đậm chữ khớp. Màn hình ấp có bàn phím ngay trên trang
  (màn hình cảm ứng không bật bàn phím Android).
- **Đọc sách** (gói dùng chung `packages/sach`, StPageFlip 2.0.7 giấy phép MIT chép vào kho): bìa bay ra rồi tự lật, kéo góc trang để lật như
  giấy thật, bìa cứng, trang mềm, tiếng lật (tắt được, tự tắt ở chế độ họp), chữ to (sách soạn), nghe đọc tự lật khi đọc hết trang, xem 1 hoặc
  2 trang (màn hình ấp và màn rộng ≥ 900 px nằm ngang mặc định 2 trang), phím mũi tên, Esc. Ai bật "giảm chuyển động" thì đọc kiểu phẳng.
- **Màn hình ấp**: tự gấp sách sau 90 giây không chạm (trừ khi đang nghe đọc); nút **Đọc tiếp trên điện thoại** hiện mã QR `n<id>p<trang>`,
  điện thoại mở đúng cuốn ở đúng trang (`/noi-dung/<id>?trang=<n>`). Tủ sách đồng bộ cùng dữ liệu màn hình để đọc khi mất mạng.
- **Tải PDF** (trang quản trị): trình duyệt của cán bộ chuyển từng trang PDF thành ảnh WebP rộng 1.400 px (pdf.js 6.5, giấy phép Apache-2.0,
  chỉ tải khi bấm), giữ chữ của trang để nghe đọc và tìm kiếm. Giới hạn 500 trang, 100 MB; báo rõ tệp có mật khẩu hoặc hỏng; dừng được giữa chừng;
  máy chủ bận (429) thì tự chờ rồi tải tiếp. Phải đánh dấu ô xác nhận xã có quyền phổ biến tài liệu mới tải được. Máy chủ không phải cài thêm phần mềm.

## 5. Mô hình dữ liệu (chính)

| Bảng | Trường chính |
|---|---|
| `don_vi` | id, ma, ten, loai, tinh, co_quan_chu_quan, ten_goi_co_so, realm, ten_mien_rieng[], giao_dien, phan_he (json), han_muc (json), trang_thai, ngay_het_bao_hanh |
| `ap` | id, don_vi_id, ma, ten, thu_tu, gioi_thieu, so_ho, so_dan, dia_chi_nvh, vi_do, kinh_do, vi_tri (Point 4326), anh_bia, giao_dien (riêng của ấp, trống = theo xã) |
| `nguoi_dung` | id (sub Keycloak), don_vi_id, ho_ten, vai_tro, ap_id (null = cấp xã), lan_cuoi |
| `noi_dung` | id, don_vi_id, loai (tin, lich_su, sach, anh, video), tieu_de, tom_tat, than_bai, anh_bia, ap_id (null = toàn xã), trang_thai (nhap, cho_duyet, da_duyet, tra_lai, go), ly_do, nguoi_gui, nguoi_sua_cuoi, nguoi_duyet, ngay_duyet, lich_dang, lich_go, ngon_ngu, ai_ho_tro, nguon; từ migration 010: ke_id, tac_gia, kieu_sach (soan, anh) |
| `ke_sach` | id, don_vi_id, ten (không trùng trong xã), thu_tu; RLS theo đơn vị |
| `tep` | id, don_vi_id, ten (sha256 + đuôi), loai, kich_co, du_lieu (ảnh ≤ 5 MB) hoặc s3_key (video, tệp lớn), cac_phien_ban, nguoi_tai |
| `diem` | id, don_vi_id, loai (di_tich, diem_vh, nvh, ocop, dac_san), ten, mo_ta, ap_id, dia_chi, vi_do, kinh_do, vi_tri (sinh tự động), gio_mo_cua, lien_he, cong_khai_lien_he, anh_bia, chu_so_huu, trang_thai và các trường duyệt như `noi_dung`; từ migration 008: ds_anh (jsonb, ≤ 9 ảnh có chu_thich, tac_gia), noi_bat, phi_tham_quan, gui_xe, loi_xe_lan (co, mot_phan, khong, chua_ro), gio_theo_ngay (jsonb khóa "1"–"7"), duong_vao |
| `san_pham` | id, don_vi_id, ten, chu_the, ap_id, diem_id, hang_sao, nam_cong_nhan, mua_vu, mo_ta, gia_tham_khao, lien_he, cong_khai_lien_he, anh_bia, chu_so_huu, trang_thai và các trường duyệt |
| `de_nghi_cap_nhat` | id, don_vi_id, doi_tuong (diem, san_pham), diem_id, san_pham_id, du_lieu_moi (json), ghi_chu, nguoi_gui, trang_thai, ly_do, nguoi_xu_ly, ngay_xu_ly |
| `tuyen` | id, don_vi_id, ten, mo_ta, ap_id, ds_diem (có thứ tự), thoi_luong, cong_khai, thu_tu |
| `lich_phat` | id, don_vi_id, ap_id (null = cả xã), ten, tu_ngay, den_ngay, gio_bat_dau, gio_ket_thuc, ngay_trong_tuan, noi_dung_ids, che_do, uu_tien, bat |
| `man_hinh` | id, don_vi_id, ap_id, ten, ma_kich_hoat_bam, han_kich_hoat, khoa_bam, trang_thai, cau_hinh (json: giờ bật/tắt, âm lượng, nhan_biet gồm nguồn, khoảng cách, độ nhạy, thời gian giữ, kết nối radar), thiet_bi, tinh_trang (json), lan_bao_cuoi, lan_dong_bo_cuoi |
| `thong_ke` | don_vi_id, ngay, ap_id, nguon (man_hinh, dien_thoai), loai (co_nguoi_den, luot_cham, xem_noi_dung, xem_diem, xem_san_pham, quet_qr, mo_trang, nghe_doc, lat_trang), doi_tuong_id, so_luong |
| `nhat_ky`, `nhat_ky_nsx` | thoi_diem, nguoi, hanh_dong, doi_tuong / don_vi_id, truoc, sau; chỉ thêm (trigger chặn sửa, xóa) |

Giao diện chọn ở `don_vi.giao_dien` (cả xã) và `ap.giao_dien` (riêng từng ấp).

## 6. Vai trò

| Vai trò | Realm | Quyền |
|---|---|---|
| `quan_tri_xa` | của xã | Toàn quyền trong xã: giao diện, lịch phát, hồ sơ ấp, màn hình, thống kê, xuất dữ liệu |
| `duyet_noi_dung` | của xã | Duyệt, trả lại, gỡ mọi nội dung, điểm, sản phẩm; xử lý đề nghị của chủ thể |
| `can_bo_ap` | của xã | Soạn và gửi duyệt nội dung, điểm, sản phẩm của ấp được gán (thuộc tính `ap_ma`) |
| `chu_the_ocop` | của xã | Gửi đề nghị cập nhật cho cơ sở, sản phẩm của mình |
| `ky_thuat` | của xã | Quản lý màn hình, cấu hình, lệnh từ xa |
| `quan_ly_cao_nhat` | `nha-san-xuat` | Tạo, cấu hình, tạm dừng đơn vị; quản lý tài khoản của đơn vị; mọi việc của kỹ thuật nhà sản xuất |
| `ky_thuat_nsx` | `nha-san-xuat` | Xem các đơn vị; thêm màn hình và cấp mã kích hoạt |

Mọi tài khoản tạo mới phải đổi mật khẩu tạm và cài xác thực hai lớp (TOTP) ở lần đăng nhập đầu.

## 7. API (tiền tố `/api/v1`; đặc tả đầy đủ tại `/api/v1/openapi.json`)

| Nhóm | Xác thực | Tuyến chính |
|---|---|---|
| Công khai | Không | `GET /cau-hinh`, `/ap`, `/ap/{mã}`, `/noi-dung`, `/noi-dung/{id}`, `/noi-dung/{id}/trang`, `/diem`, `/diem/{id}`, `/san-pham`, `/san-pham/{id}`, `/tuyen`, `/tuyen/{id}`, `/tep/{tên}`, `/qr/{mã}`; `POST /thong-ke/su-kien` (giới hạn tần suất); `POST /chi-duong` (mục 4.8, giới hạn 30 yêu cầu/phút); `GET /suc-khoe` |
| Quản trị xã | Token realm của xã | `/quan-tri/noi-dung`, `/diem`, `/san-pham` (tạo, sửa, xóa nháp, gửi duyệt, duyệt, trả lại, gỡ, gán chủ thể), `/hang-cho`, `/tong-quan`, `/de-nghi`, `/giao-dien`, `/lich-phat`, `/tuyen`, `/ap`, `/man-hinh` (thêm, sửa cấu hình, mã kích hoạt, vô hiệu, lệnh), `/thong-ke`, `/xuat/{tên}`, `/qr/{kiểu}/{id}`, `/tep`, `/nhat-ky`, `/nguoi-dung`, `/toi`, `/cua-toi`, `POST /thu-chi-duong` |
| Máy trạm | `Authorization: May-Tram <khóa>` | `POST /may-tram/kich-hoat`, `GET /may-tram/dong-bo?tu=<mốc>`, `POST /may-tram/bao-tinh-trang` (trả cấu hình, lệnh chờ), `POST /may-tram/lenh/{id}/ket-qua`, `POST /may-tram/thong-ke`; `GET /may-tram/gia-lap` (không khóa, chỉ nội dung công khai) |
| Nhà sản xuất | Token realm `nha-san-xuat` | `/nsx/toi`, `/nsx/don-vi` (danh sách, tạo, xem, sửa, trạng thái), `/nsx/don-vi/{mã}/tai-khoan` (danh sách, tạo, đặt lại mật khẩu, khóa/mở), `/nsx/man-hinh`, `/nsx/don-vi/{mã}/man-hinh` (thêm, cấp lại mã), `/nsx/noi-dung`, `/nsx/don-vi/{mã}/{kiểu}/{id}`, `/nsx/nhat-ky` |
| Nội bộ | Chỉ từ máy chủ, mạng nội bộ | `GET /kiem-ten-mien?domain=` (Caddy hỏi trước khi cấp chứng chỉ; từ ngoài trả 404) |

## 8. Yêu cầu phi chức năng (nghiệm thu)

- Tiếp cận: WCAG 2.2 AA; vùng chạm ≥ 44 px (màn hình tại ấp ≥ 72 px); chữ thân trên màn hình tại ấp ≥ 28 px.
- Bảo mật: OWASP ASVS 5.0 mức 2; CSP chặt (riêng `/man-hinh` cho phép nhúng cùng tên miền); giới hạn tần suất; kiểm tra định dạng tệp theo
  magic bytes; nhật ký chỉ thêm; RLS tách dữ liệu từng xã; xác thực hai lớp bắt buộc; dịch vụ chạy chỉ đọc, bỏ quyền hệ thống.
- Hiệu năng PWA: tải lần đầu < 3 giây trên 4G; Lighthouse ≥ 90 (Performance, Accessibility).
- Màn hình tại ấp: chạy ngoại tuyến tối thiểu 7 ngày với nội dung đã đồng bộ; khởi động vào ứng dụng < 30 giây sau mất điện;
  mất tín hiệu cảm biến thì chuyển chế độ chạm để bật.
- Nhận biết người đến: mặc định radar sóng mm (không ghi hình, hoạt động khi thiếu sáng, nhận biết người đứng yên); camera là tùy chọn,
  xử lý trên máy; cả hai tắt được từ trang quản trị.
- Sao lưu: hằng đêm 02:15 hai CSDL `apvhs`, `keycloak`, giữ 14 bản; sao lưu thủ công trước mỗi lần triển khai; diễn tập khôi phục hằng quý.
  Mục tiêu chạy chính thức: thêm một bản sao ngoài máy chủ (mô hình 3-2-1), mã hóa.
- AI hỗ trợ biên tập (chưa bật): bật/tắt theo đơn vị, hạn mức tháng, gắn nhãn nội dung có AI hỗ trợ, không gửi dữ liệu cá nhân ra ngoài.

## 9. Hiện trạng triển khai (22/12/2026)

| Hạng mục | Hiện trạng |
|---|---|
| Máy chủ | Máy chủ ảo của Tri Thức, chạy bản `da30c42` (22/12/2026 08:40); bản `a469d04` (cổng nhà sản xuất tự chuyển vào `/quan-tri/`) chờ cài |
| Tên miền, chứng chỉ | `chau-thanh.`, `quantri.`, `auth.apvanhoaso.trithucsoft.vn`; chứng chỉ Let's Encrypt |
| Đơn vị | Xã Châu Thành (`chau-thanh`, realm `apvhs`, trạng thái chạy thử) |
| Tài khoản | Quản lý cao nhất của Tri Thức; quản trị xã Châu Thành. Tài khoản các vai trò khác tạo trên cổng nhà sản xuất khi cần |
| Sao lưu | Tự động hằng đêm, giữ 14 bản; bản thủ công trước mỗi lần triển khai |
| Ứng dụng màn hình | Bản 1.1.0 (mã 3) đặt tại `/ung-dung/`, ký bằng khóa thử nghiệm |
| Màn hình thật | Một màn hình 55 inch (RK3576, Android 14) đặt cho ấp Ngã Sáu, chờ cài bản 1.1.0 và kích hoạt; radar sẽ lắp vào cổng serial trên bo mạch |

## 10. Việc còn lại

### 10.1. Chưa lập trình

Theo kịch bản thử nghiệm thực tế màn hình có radar (22/12/2026, mục II.5) và lộ trình cổng nhà sản xuất:

- Thang tương tác 5 tầng (Nghỉ, Thu hút, Mời, Đang dùng, Tạm biệt) với vùng xa, vùng gần và thời gian ở yên. Hiện màn hình dùng một ngưỡng khoảng cách.
- Chống chào lặp (tối đa 1 lần trong 3 phút) và chế độ đông người.
- Nhật ký sự kiện chi tiết ở chế độ thử nghiệm (thời điểm, tầng, khoảng cách radar báo).
- Bảng xem khoảng cách radar trực tiếp trên trang quản trị.
- Phân biệt lượt quét QR xuất phát từ màn hình tại ấp (hiện mọi lượt quét ghi nguồn điện thoại).
- Luân phiên kiểu nội dung màn hình chờ theo ngày (A/B/C).
- Cổng nhà sản xuất: phát hành ứng dụng theo kênh, tải APK lên từ cổng; xuất/nhập trọn gói một đơn vị.

### 10.2. Cần thiết bị, tài khoản hoặc môi trường thật

| Việc | Cần gì | Ghi chú |
|---|---|---|
| Thử radar thật | Radar lắp vào cổng serial trên bo RK3576 | Xác định cổng (COMA–COMD ứng với ttyS nào), quyền đọc ghi cổng (cần 0666, không có thì nhờ hãng mở), chuỗi byte khi có/không người, độ trễ |
| Khóa ký ứng dụng chính thức | Khóa phát hành giữ tại Tri Thức | Bản đang dùng ký bằng khóa thử nghiệm; đổi khóa thì phải gỡ cài và kích hoạt lại màn hình |
| Gửi thư từ Keycloak | Máy chủ thư (SMTP) | Thư mời quản trị xã, quên mật khẩu |
| Máy chủ ô bản đồ riêng | ~1–2 GB cho Việt Nam | Thay ô OSM chạy thử; thể hiện đúng chủ quyền (Hoàng Sa, Trường Sa) |
| Video dung lượng lớn | Kho S3 (đã dựng) | Bảng `tep` đã có cột `s3_key` |
| Sao lưu ngoài máy chủ | Nơi lưu thứ hai | Đạt mô hình 3-2-1 |
| Kiểm thử bảo mật, hiệu năng | Hệ thống trên tên miền thật | OWASP ZAP, Lighthouse, đo tải đồng bộ 9 màn hình |
| Chạy liên tục 7 ngày | Màn hình thật | Nhiệt độ, độ ổn định, cập nhật im lặng |
| Trang bìa tài liệu | Tên chủ đầu tư chính thức | Thêm khi có quyết định giao |
| Bật bộ tìm đường OSRM | Kiểm tra RAM trống trên máy chủ (chung QLDA), mạng tải Geofabrik | `infra/chi-duong/README.md`; đo RAM, dung lượng thật lần dựng đầu; đặt cron làm mới hằng tháng. Tọa độ nhà văn hóa các ấp phải nhập đúng trong hồ sơ ấp |
| Nội dung giới thiệu điểm | Ảnh thật, giờ mở cửa, đường vào của từng điểm | Dữ liệu mẫu Ngã Sáu đang để chữ trong ngoặc vuông ở "Đường vào" để cán bộ thay bằng thông tin thật |
