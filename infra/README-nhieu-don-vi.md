# Vận hành nhiều xã phường trên một hệ thống

Mỗi xã phường là một **đơn vị** (bảng `don_vi`): tên miền con `<mã>.apvanhoaso.trithucsoft.vn`,
realm Keycloak riêng `apvhs-<mã>`, dữ liệu tách bằng `don_vi_id` + chính sách RLS của PostgreSQL.
Cổng nhà sản xuất (Superadmin) ở `quantri.apvanhoaso.trithucsoft.vn`, đăng nhập realm `nha-san-xuat`.

## 1. DNS và Caddy
- Bản ghi `*.apvanhoaso` A → địa chỉ máy chủ (và `apvanhoaso`, `auth.apvanhoaso` như cũ).
- Dùng khối `https://` trong `caddy-apvanhoaso.mau`: chứng chỉ cấp theo từng tên miền khi có truy cập
  đầu tiên; Caddy hỏi `/api/v1/kiem-ten-mien` nên chỉ cấp cho tên miền thuộc đơn vị có thật.
  Các site khác trên cùng Caddy (QLDA…) khai báo tên cụ thể nên không bị ảnh hưởng.
- **Máy .22 hiện tại (Caddy dùng chung với QLDA):** Caddy chung đã dùng `on_demand_tls` cho QLDA nên khối
  `them/apvanhoaso.caddy` khai báo **từng tên miền cụ thể** (không dùng khối `https://` ở trên). Tạo xã mới phải thêm
  `<mã>.apvanhoaso.trithucsoft.vn` vào khối đó rồi `caddy reload`. Muốn tự động hoàn toàn thì cần một địa chỉ IP/cổng 443
  riêng cho Caddy của hệ thống, hoặc chứng chỉ wildcard `*.apvanhoaso` cấp qua DNS.
- Web và quản trị gửi sẵn `Strict-Transport-Security "max-age=31536000"` (không kèm `includeSubDomains`, để tên miền riêng
  của xã không ép các tên miền con khác của họ); khối site của `*.apvanhoaso` có thể thêm `includeSubDomains`.
- API chỉ trả lời `/api/v1/kiem-ten-mien` cho kết nối trực tiếp từ máy này hoặc mạng nội bộ
  (loopback, 10/8, 172.16/12, 192.168/16, fc00::/7; API trong Docker thấy Caddy qua cổng mạng 172.x.0.1),
  không có `X-Forwarded-For`. Từ ngoài, Caddy chặn đường này (`respond 404`).
- Kiểm tra sau khi triển khai, chạy trên máy chủ:
  ```sh
  curl -s -o /dev/null -w '%{http_code}\n' 'http://127.0.0.1:3101/api/v1/kiem-ten-mien?domain=chau-thanh.apvanhoaso.trithucsoft.vn'  # 200
  curl -s -o /dev/null -w '%{http_code}\n' 'http://127.0.0.1:3101/api/v1/kiem-ten-mien?domain=khong-co.apvanhoaso.trithucsoft.vn'  # 404
  curl -s -o /dev/null -w '%{http_code}\n' 'https://chau-thanh.apvanhoaso.trithucsoft.vn/api/v1/kiem-ten-mien?domain=x'              # 404 (từ ngoài)
  ```
  Nếu dòng đầu ra 404, API không nhận Caddy là nội bộ (xem `docker network inspect`), chứng chỉ sẽ không được cấp.
- Tên miền gốc `apvanhoaso.trithucsoft.vn` chỉ được cấp chứng chỉ khi đặt `DON_VI_MAC_DINH` (mục 4).
  Đơn vị mặc định chỉ áp dụng cho tên miền gốc, `localhost` và địa chỉ IP; tên miền lạ khác trả 404.
- API nhớ kết quả nhận diện tên miền và danh sách mã, tên miền riêng 10 giây trong từng tiến trình.
  Thay đổi qua cổng nhà sản xuất có hiệu lực ngay ở tiến trình xử lý nó; ở tiến trình API khác, hoặc khi sửa
  thẳng bằng SQL, đơn vị mới, tên miền mới, việc tạm dừng có hiệu lực chậm tối đa 10 giây (trong lúc đó tên miền
  mới trả 404, không bị phục vụ như đơn vị mặc định). Tên miền riêng chuyển từ đơn vị này sang đơn vị khác
  có thể còn vào đơn vị cũ tối đa 10 giây ở tiến trình khác; nên gỡ khỏi đơn vị cũ, chờ 10 giây rồi mới gắn cho đơn vị mới.

## 2. Hai tài khoản CSDL
RLS bị bỏ qua với superuser và tài khoản có BYPASSRLS, nên API **từ chối khởi động** nếu dùng loại đó.

```sql
-- chạy một lần bằng tài khoản quản trị PostgreSQL
CREATE ROLE apvhs_chu LOGIN PASSWORD '...';                       -- chủ sở hữu bảng, chạy migration
CREATE ROLE apvhs_api LOGIN PASSWORD '...' NOSUPERUSER NOBYPASSRLS; -- API dùng
ALTER DATABASE apvhs OWNER TO apvhs_chu;
\c apvhs
CREATE EXTENSION IF NOT EXISTS postgis;                             -- cần quyền quản trị
ALTER SCHEMA public OWNER TO apvhs_chu;
GRANT USAGE ON SCHEMA public TO apvhs_api;
ALTER DEFAULT PRIVILEGES FOR ROLE apvhs_chu IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO apvhs_api;
ALTER DEFAULT PRIVILEGES FOR ROLE apvhs_chu IN SCHEMA public GRANT USAGE ON SEQUENCES TO apvhs_api;
```
Nếu bảng đã có từ trước (máy .22), chuyển chủ sở hữu bảng sang `apvhs_chu` và cấp quyền cho bảng đã có:
`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO apvhs_api; GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO apvhs_api;`
Sau đó thu hồi quyền ghi của API trên hai bảng không có RLS (migration 007 tự thu hồi `schema_migrations`; bảng của PostGIS do
tài khoản quản trị PostgreSQL cấp nên phải thu hồi bằng tài khoản đó):
`REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON schema_migrations, spatial_ref_sys FROM apvhs_api;`
Không công bố cổng API ra mạng Docker dùng chung với dịch vụ khác: API tin địa chỉ IP do proxy nội bộ (Caddy) gửi trong
`X-Forwarded-For` để giới hạn tần suất. Tài liệu API `/api/v1/openapi.json` mặc định tắt trên máy chủ; đặt `MO_TAI_LIEU_API=1` khi cần.

## 3. Keycloak
- Nhập `keycloak/realm-nha-san-xuat.json`; tạo tài khoản cán bộ Tri Thức, gán `quan_ly_cao_nhat` hoặc `ky_thuat_nsx`,
  bật xác thực hai lớp bắt buộc (như realm đơn vị).
- Tạo client `apvhs-cap-phat` trong realm `master`: confidential, chỉ bật *Service accounts*, gán vai trò
  `create-realm` của realm master (Keycloak tự cấp quyền quản trị realm mới cho tài khoản đã tạo nó). **Không gán vai trò
  `admin` của realm master** cho client này (tương đương quản trị toàn bộ Keycloak, kể cả realm nhà sản xuất); realm đã có từ
  trước thì chỉ gán quyền tối thiểu như mục 7, không cấp gì trên realm `nha-san-xuat`. Xoay vòng bí mật client định kỳ. Keycloak 26 trở lên: thêm client scope `kc-admin-api`
  (mặc định) cho client này, nếu không API quản trị trả 401 dù đã có vai trò. Đưa client id/secret vào `.env`
  (`KC_CAP_PHAT_*`). Thiếu hai biến này thì cổng nhà sản xuất vẫn chạy nhưng không tạo được đơn vị mới.
- Ghi sự kiện: các realm bật ghi sự kiện đăng nhập/quản trị (giữ 90 ngày) và chính sách mật khẩu có chữ hoa, chữ thường,
  chữ số. Realm đã nhập trước ngày 22/12/2026 cập nhật bằng `kcadm.sh update realms/<realm> -s eventsEnabled=true
  -s eventsExpiration=7776000 -s adminEventsEnabled=true -s adminEventsDetailsEnabled=true -s 'passwordPolicy=…'`, và bỏ địa chỉ
  `http://localhost:5173` khỏi client `apvhs-admin`/`apvhs-nsx` (chỉ dùng khi phát triển trên máy cá nhân, tạo realm riêng).
- Xác thực hai lớp luôn bắt buộc: realm dùng luồng đăng nhập `browser-otp-bat-buoc` (chép từ `browser`, bước "OTP Form" và
  nhánh chứa nó là REQUIRED, điều kiện "user configured" tắt). Người dùng tự xóa OTP ở trang tài khoản thì lần sau buộc cài
  lại; hành động `delete_credential` tắt nên không tự gỡ được. Realm do cổng nhà sản xuất tạo được cấu hình tự động; realm `apvhs` và `nha-san-xuat` đã cấu hình tay ngày 22/12/2026.
  Quay lại cách cũ: đặt Browser flow của realm về `browser`.
- Cấu hình máy chủ thư (SMTP) cho realm mẫu để thư mời quản trị xã gửi được; nếu chưa có, cổng báo
  "chưa gửi được thư mời" và gửi lại trong Keycloak.

## 4. Nâng cấp máy đang có dữ liệu Châu Thành
Migration `003_nhieu_don_vi.sql` tự gán toàn bộ dữ liệu cũ cho đơn vị `chau-thanh` và giữ realm cũ `apvhs`
(tài khoản đang có vẫn đăng nhập được). Truy cập qua `chau-thanh.apvanhoaso.trithucsoft.vn`, hoặc đặt
`DON_VI_MAC_DINH=chau-thanh` để tên miền cũ `apvanhoaso.trithucsoft.vn` vẫn vào Châu Thành.
Realm cũ cần thêm địa chỉ mới vào client `apvhs-admin` (redirect URI, web origin):
`https://chau-thanh.apvanhoaso.trithucsoft.vn/quan-tri/*`.

## 5. Dữ liệu mẫu
`node dist/du-lieu-mau-cli.js nap <mã đơn vị>` / `xoa <mã đơn vị>` — nạp, xóa đúng trong đơn vị đó.

## 6. Viết migration mới
Các bảng nghiệp vụ bật `FORCE ROW LEVEL SECURITY`, nên kể cả tài khoản chủ sở hữu cũng chỉ thấy dòng của đơn vị
đặt trong `app.don_vi`. Migration cần sửa dữ liệu của mọi đơn vị phải tạm `ALTER TABLE … NO FORCE ROW LEVEL SECURITY`
trong chính giao dịch đó rồi bật lại.

## 7. Trang điện thoại, màn hình tại ấp, mã QR, bản cài Android
- Dịch vụ `web` (cổng 127.0.0.1:3103) phục vụ trang điện thoại `/` và giao diện màn hình `/man-hinh` cho mọi xã.
  Caddy chuyển `/api/*` → API (3101), `/quan-tri/*` → admin, `/d/*` → `/api/v1/qr/*` (mã QR in ra), còn lại → `web`.
- Bản đồ nền: mặc định dùng ô OpenStreetMap, lấy qua `https://<tên miền xã>/o-ban-do/` (dịch vụ `web` chuyển tiếp,
  nên màn hình tại ấp không cần phân giải tile.openstreetmap.org). Chạy chính thức đặt máy chủ ô bản đồ riêng rồi khai báo
  `KIEU_BAN_DO=<đường dẫn style.json>` (lúc dựng ảnh `web`) và `BAN_DO_ORIGIN=<https://máy chủ ô bản đồ>` (CSP).
- Môi trường thử radar: `https://<tên miền xã>/thu-radar` giả lập người đến trước màn hình (sơ đồ vùng radar, kịch bản mẫu,
  cấu hình khoảng cách/độ nhạy/thời gian giữ, nhật ký phản ứng) và nhúng `/man-hinh?gia-lap=1` thu nhỏ. Màn hình giả lập lấy
  `GET /api/v1/may-tram/gia-lap?ap_id=` (không cần khóa, chỉ nội dung đang công khai), không lưu vào máy, không gửi thống kê hay
  tình trạng. Bộ lọc `apps/web/src/thu-radar/loc.ts` phải giữ đúng quy tắc của `BoLocCoNguoi` (apps/kiosk-android/radar).
  Riêng `/man-hinh*` có `frame-ancestors 'self'` để nhúng được cùng tên miền.
- Bản cài ứng dụng Android: đặt tệp APK và `phien-ban.json` vào `THU_MUC_UNG_DUNG`
  (mặc định `/home/ap-van-hoa-so/data/ung-dung`) bằng `apps/kiosk-android/tao-phien-ban.sh` (đọc mã phiên bản từ chính tệp
  APK khi có `aapt2`; từ chối bản gỡ lỗi trừ khi đặt `CHO_PHEP_BAN_GO_LOI=1` cho đợt thử nghiệm; đặt `VAN_TAY_KHOA_SHA256` để
  kiểm APK ký đúng khóa phát hành);
  dịch vụ `web` phục vụ tại `https://<tên miền xã>/ung-dung/` (chỉ đọc). Bản thử nghiệm do CI dựng nằm ở
  GitHub Releases, thẻ `man-hinh-thu-nghiem` (tệp `ap-van-hoa-so-thu-nghiem.apk`); bản chính thức phải ký bằng khóa phát hành.
- Quyền cho tài khoản dịch vụ `apvhs-cap-phat` (realm `master`) để cổng nhà sản xuất quản lý tài khoản của xã:
  với realm đã có từ trước (ví dụ `apvhs`), gán vai trò của client `<realm>-realm`: `manage-users`, `view-users`,
  `query-users`, `view-realm`:
  ```sh
  kcadm.sh add-roles -r master --uusername service-account-apvhs-cap-phat --cclientid apvhs-realm \
    --rolename manage-users --rolename view-users --rolename query-users --rolename view-realm
  ```
  Realm do cổng tạo mới thì tài khoản dịch vụ đã là người tạo nên có sẵn quyền.
- Kiểm tra sau khi triển khai:
  ```sh
  curl -s -o /dev/null -w '%{http_code}\n' https://chau-thanh.apvanhoaso.trithucsoft.vn/man-hinh            # 200
  curl -s -o /dev/null -w '%{http_code}\n' https://chau-thanh.apvanhoaso.trithucsoft.vn/sw.js                # 200
  curl -s -o /dev/null -w '%{http_code} %{content_type}\n' https://chau-thanh.apvanhoaso.trithucsoft.vn/o-ban-do/14/13040/7790.png # 200 image/png
  curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' https://chau-thanh.apvanhoaso.trithucsoft.vn/d/d1 # 302 → /diem/1?qr=1 (nếu điểm 1 đã đăng)
  ```
