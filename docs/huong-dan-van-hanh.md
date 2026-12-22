# Hướng dẫn vận hành hệ thống Ấp văn hóa số (nội bộ Tri Thức)

Dành cho cán bộ kỹ thuật và quản lý cao nhất của Tri Thức (nhà sản xuất) vận hành máy chủ dùng chung cho các xã phường.
Tài liệu không chứa mật khẩu, khóa bí mật. Bí mật nằm trong tệp `.env` trên máy chủ (chỉ root đọc được) và tệp tài khoản nội bộ của công ty.

## 1. Tổng quan

### 1.1. Địa chỉ

| Địa chỉ | Dùng cho |
|---|---|
| `https://quantri.apvanhoaso.trithucsoft.vn/quan-tri/` | Cổng nhà sản xuất (đăng nhập realm `nha-san-xuat`) |
| `https://<mã xã>.apvanhoaso.trithucsoft.vn/quan-tri/` | Trang quản trị của từng xã (Châu Thành: `chau-thanh`) |
| `https://<mã xã>.apvanhoaso.trithucsoft.vn/` | Trang điện thoại công khai |
| `https://<mã xã>.apvanhoaso.trithucsoft.vn/man-hinh` | Giao diện màn hình tại ấp (ứng dụng Android mở trang này) |
| `https://<mã xã>.apvanhoaso.trithucsoft.vn/thu-radar` | Môi trường thử radar (giả lập) |
| `https://<mã xã>.apvanhoaso.trithucsoft.vn/ung-dung/ap-van-hoa-so.apk` | Bản cài ứng dụng màn hình mới nhất |
| `https://auth.apvanhoaso.trithucsoft.vn/` | Keycloak (đăng nhập; bảng quản trị Keycloak chỉ dùng khi cần) |

### 1.2. Máy chủ và thư mục

| Vị trí | Nội dung |
|---|---|
| `/opt/ap-van-hoa-so/docker-compose.yml` | Hạ tầng: `db` (PostGIS 17), `keycloak` (26.8), `s3` (SeaweedFS) |
| `/opt/ap-van-hoa-so/docker-compose.ung-dung.yml` | Dịch vụ ứng dụng `api`, `admin`, `web`. Bản đã chỉnh riêng cho máy này (mã nguồn `./src-${PHIEN_BAN}`, mạng dùng chung với Caddy). Không chép đè bằng bản trong kho mã |
| `/opt/ap-van-hoa-so/.env` | Biến môi trường và bí mật (quyền 600). Khóa: `PHIEN_BAN`, `TEN_MIEN`, `DON_VI_MAC_DINH`, chuỗi kết nối CSDL, `KC_CAP_PHAT_*`… |
| `/opt/ap-van-hoa-so/src-<mã>` | Mã nguồn từng phiên bản đã cài (mã = 7 ký tự đầu của commit) |
| `/home/ap-van-hoa-so/data/saoluu/` | Sao lưu thủ công `truoc-trien-khai-*.dump`; thư mục `tu-dong/` chứa sao lưu hằng đêm |
| `/home/ap-van-hoa-so/data/ung-dung/` | Bản cài Android và `phien-ban.json` |
| `/opt/qlda-thue-bao/them/apvanhoaso.caddy` | Khối Caddy của Ấp văn hóa số (Caddy dùng chung với hệ thống QLDA) |
| `/usr/local/sbin/apvhs-saoluu.sh` | Kịch bản sao lưu tự động; nhật ký `/var/log/apvhs-saoluu.log` |

### 1.3. Các dịch vụ

| Container | Ảnh | Cổng |
|---|---|---|
| `apvhs-api-1` | `apvhs/api:<mã>` | 127.0.0.1:3101 |
| `apvhs-admin-1` | `apvhs/admin:<mã>` | 127.0.0.1:3102 |
| `apvhs-web-1` | `apvhs/web:<mã>` | 127.0.0.1:3103 |
| `apvhs-keycloak-1` | `quay.io/keycloak/keycloak:26.8.3` | nội bộ 8080 |
| `apvhs-db-1` | `postgis/postgis:17-3.6` | nội bộ 5432 |
| `apvhs-s3-1` | `chrislusf/seaweedfs:4.58` | nội bộ 8333 |

Ra Internet chỉ qua Caddy (cổng 80/443). Mọi lệnh `docker compose` dùng tên dự án `-p apvhs` và chạy trong `/opt/ap-van-hoa-so`.

> **QUAN TRỌNG** Máy chủ chạy chung với hệ thống QLDA. Không khởi động lại, không sửa container hay tệp của QLDA, trừ việc thêm tên miền vào tệp `apvanhoaso.caddy` (mục 4) và nạp lại Caddy.

## 2. Kiểm tra định kỳ

### 2.1. Hằng ngày (5 phút)

1. Mở cổng nhà sản xuất › **Màn hình các xã**. → Màn hình nào báo *Mất kết nối* trong giờ hoạt động thì gọi cán bộ ấp kiểm tra điện, mạng.
2. Mở **Các xã, phường**. → Xem cột *Chờ duyệt*, *Hoạt động cuối*; xã có nội dung chờ lâu thì nhắc cán bộ duyệt.
3. Trên máy chủ, xem sao lưu đêm qua:
   ```bash
   tail -n 5 /var/log/apvhs-saoluu.log
   ls -lh /home/ap-van-hoa-so/data/saoluu/tu-dong | tail -n 4
   ```
   → Có hai tệp `apvhs-<ngày>.dump`, `keycloak-<ngày>.dump` của ngày hôm nay, dung lượng tương đương hôm trước.

### 2.2. Hằng tuần

```bash
cd /opt/ap-van-hoa-so
docker compose -p apvhs ps                                   # api, db "healthy"; không container nào khởi động lại liên tục
docker logs --since 168h apvhs-api-1 2>&1 | grep -cE '"level":(5|6)0'   # số lỗi trong tuần, mong đợi 0
df -h /home /var/lib/docker                                  # dung lượng trống > 20%
```

### 2.3. Hằng quý

- Diễn tập khôi phục (mục 6.3) vào CSDL tạm, ghi biên bản.
- Rà tài khoản các xã trên cổng: khóa tài khoản người đã nghỉ, chuyển công tác.
- Cập nhật hệ điều hành máy chủ theo lịch chung của công ty.

## 3. Đưa một xã phường mới vào hoạt động

Thực hiện theo thứ tự. Bước 1–2 cần quyền quản trị tên miền và máy chủ; bước 3–6 làm trên cổng nhà sản xuất.

1. **Tạo bản ghi DNS:** `<mã xã>.apvanhoaso.trithucsoft.vn` loại A trỏ về địa chỉ IP công khai của máy chủ (cùng địa chỉ với `chau-thanh.apvanhoaso`).
   Mã xã viết thường, không dấu, nối bằng gạch ngang, ví dụ `vi-thanh`.
2. **Thêm tên miền vào Caddy** (mục 4).
3. **Tạo đơn vị:** cổng nhà sản xuất › **Tạo xã, phường**. Nhập mã, tên, loại, tỉnh, cơ quan chủ quản, tên gọi đơn vị cơ sở (ấp, khu vực…),
   danh mục đơn vị cơ sở, thông tin quản trị đầu tiên. → Hệ thống tạo realm `apvhs-<mã>`, tài khoản quản trị đầu tiên và hiện **mật khẩu tạm một lần**.
   Ghi mật khẩu tạm vào tệp tài khoản nội bộ, không gửi qua tin nhắn công khai.
4. **Tạo tài khoản cho cán bộ:** mở đơn vị › **Tài khoản của đơn vị** › **Tạo tài khoản**, chọn vai trò; cán bộ ấp chọn đúng ấp.
5. **Thêm màn hình:** cổng › **Màn hình các xã** › **Thêm màn hình**, chọn xã, ấp. → Nhận mã kích hoạt `XXXX-XXXX`, hiệu lực 7 ngày.
   Giao mã cho kỹ thuật viên lắp đặt (tài liệu *Hướng dẫn lắp đặt màn hình tại ấp*).
6. **Đổi trạng thái:** đơn vị mới ở *Đang dựng*; khi xã bắt đầu dùng thử chuyển *Chạy thử*; sau nghiệm thu chuyển *Chính thức*.

> **LƯU Ý** Nếu bước 3 báo lỗi cấp phát Keycloak, hệ thống tự hoàn tác. Kiểm tra tài khoản dịch vụ `apvhs-cap-phat` (mục 7.1) rồi tạo lại.

## 4. Thêm tên miền xã vào Caddy

Caddy dùng chung với QLDA đã bật cấp chứng chỉ theo yêu cầu cho QLDA, nên khối của Ấp văn hóa số phải liệt kê từng tên miền.

```bash
cp -p /opt/qlda-thue-bao/them/apvanhoaso.caddy /opt/qlda-thue-bao/them-saoluu/apvanhoaso.caddy.bak-$(date +%Y%m%d)
nano /opt/qlda-thue-bao/them/apvanhoaso.caddy
#   Thêm ", <mã xã>.apvanhoaso.trithucsoft.vn" vào dòng tên miền của khối ứng dụng, hiện là:
#   apvanhoaso.trithucsoft.vn, quantri.apvanhoaso.trithucsoft.vn, chau-thanh.apvanhoaso.trithucsoft.vn {
docker exec qlda-thue-bao-caddy-1 caddy validate --config /etc/caddy/Caddyfile
docker exec qlda-thue-bao-caddy-1 caddy reload --config /etc/caddy/Caddyfile
curl -sI https://<mã xã>.apvanhoaso.trithucsoft.vn/ | head -n 1     # HTTP/2 200 sau khi chứng chỉ được cấp (vài giây)
```

Nếu `validate` báo lỗi, chép lại tệp sao lưu vừa tạo và không chạy `reload`.

## 5. Triển khai phiên bản mới

Chỉ triển khai bản đã gộp vào nhánh `main` hoặc đã được anh Trí duyệt. Báo trước cho các xã nếu có thay đổi giao diện lớn.

```bash
ssh qlda && sudo -i
cd /opt/ap-van-hoa-so
MA=<mã commit đầy đủ 40 ký tự>; NGAN=${MA:0:7}; T=$(date +%Y%m%d-%H%M)
# a) Sao lưu trước khi cài
docker compose -p apvhs exec -T db sh -c 'pg_dump -U $POSTGRES_USER -Fc apvhs'    > /home/ap-van-hoa-so/data/saoluu/truoc-trien-khai-$T.dump
docker compose -p apvhs exec -T db sh -c 'pg_dump -U $POSTGRES_USER -Fc keycloak' > /home/ap-van-hoa-so/data/saoluu/truoc-trien-khai-keycloak-$T.dump
chmod 600 /home/ap-van-hoa-so/data/saoluu/*$T.dump
cp -p .env .env.bak-truoc-$NGAN
# b) Tải mã nguồn (máy chủ không cài git)
mkdir src-$NGAN.tam && curl -sSL https://codeload.github.com/tintrithuc-droid/apvanhoaso/tar.gz/$MA | tar xz -C src-$NGAN.tam --strip-components=1 && mv src-$NGAN.tam src-$NGAN
# c) So với bản đang chạy
diff -q src-<mã cũ>/infra/docker-compose.ung-dung.yml src-$NGAN/infra/docker-compose.ung-dung.yml
diff -rq src-<mã cũ>/apps/api/migrations src-$NGAN/apps/api/migrations
#    Compose mẫu đổi: chép phần thay đổi vào /opt/ap-van-hoa-so/docker-compose.ung-dung.yml (không chép đè cả tệp)
# d) Dựng và khởi động
sed -i "s/^PHIEN_BAN=.*/PHIEN_BAN=$NGAN/" .env
docker compose -p apvhs -f docker-compose.yml -f docker-compose.ung-dung.yml build api admin web
docker compose -p apvhs -f docker-compose.yml -f docker-compose.ung-dung.yml up -d api admin web
```

Migration CSDL tự chạy khi `api` khởi động (bằng tài khoản chủ bảng), không có lệnh riêng.

**Kiểm tra sau cài:**

```bash
docker compose -p apvhs ps                                   # api "healthy"
docker logs apvhs-api-1 2>&1 | grep -cE '"level":(4|5|6)0'   # mong đợi 0
B=https://chau-thanh.apvanhoaso.trithucsoft.vn
for p in /man-hinh /sw.js /api/v1/suc-khoe /quan-tri/ /thu-radar /o-ban-do/14/13040/7790.png /ung-dung/phien-ban.json; do printf "%s " $p; curl -s -o /dev/null -w '%{http_code}\n' $B$p; done   # tất cả 200
curl -s -o /dev/null -w '%{http_code}\n' https://quantri.apvanhoaso.trithucsoft.vn/quan-tri/                                 # 200
docker ps --format '{{.Names}} {{.Status}}' | grep qlda      # QLDA vẫn chạy bình thường
```

Sau đó đăng nhập thử cổng nhà sản xuất và trang quản trị một xã; màn hình tại ấp tự tải giao diện mới trong vòng 60 giây
(hoặc gửi lệnh **Tải lại giao diện**).

## 6. Quay lại phiên bản cũ, sao lưu và khôi phục

### 6.1. Quay lại phiên bản cũ

Ảnh của các bản cũ vẫn còn trên máy (`docker images apvhs/api`).

```bash
cd /opt/ap-van-hoa-so
sed -i "s/^PHIEN_BAN=.*/PHIEN_BAN=<mã cũ>/" .env
docker compose -p apvhs -f docker-compose.yml -f docker-compose.ung-dung.yml up -d api admin web
```

> **CẢNH BÁO** Nếu bản mới đã chạy migration đổi cấu trúc CSDL (bước 5c có tệp migration mới), phải khôi phục CSDL từ bản `truoc-trien-khai-*.dump` (mục 6.3) trước khi chạy bản cũ. Dữ liệu nhập sau thời điểm sao lưu sẽ mất.

### 6.2. Sao lưu tự động

- Kịch bản `/usr/local/sbin/apvhs-saoluu.sh`, chạy bằng cron của root lúc 02:15 hằng đêm (`15 2 * * *`).
- Sao lưu `pg_dump -Fc` hai CSDL `apvhs` và `keycloak` ra `/home/ap-van-hoa-so/data/saoluu/tu-dong/<csdl>-YYYYMMDD.dump`.
  Ghi ra tệp tạm, kiểm tra đọc được bằng `pg_restore -l` rồi mới đổi tên; giữ 14 bản mỗi loại; quyền 600.
- Ảnh tải lên lưu trong CSDL `apvhs` (bảng `tep`) nên đã nằm trong bản sao lưu. Bản cài Android ở `/home/ap-van-hoa-so/data/ung-dung` dựng lại được từ mã nguồn.

> **LƯU Ý** Bản sao lưu hiện chỉ nằm trên chính máy chủ. Trước khi chạy chính thức, bổ sung chép hằng đêm ra nơi lưu thứ hai (mô hình 3-2-1).

### 6.3. Khôi phục

Nên khôi phục thử vào CSDL tạm trước (ví dụ `apvhs_thu`), kiểm tra số liệu, rồi mới ghi đè CSDL thật.

```bash
cd /opt/ap-van-hoa-so
# CSDL ứng dụng
docker compose -p apvhs stop api
docker exec -i apvhs-db-1 pg_restore -U apvhs -d apvhs --clean --if-exists --no-owner --role=apvhs_chu < /home/ap-van-hoa-so/data/saoluu/tu-dong/apvhs-YYYYMMDD.dump
docker compose -p apvhs -f docker-compose.yml -f docker-compose.ung-dung.yml up -d api
# CSDL Keycloak (tài khoản, mật khẩu, xác thực hai lớp)
docker compose -p apvhs stop keycloak
docker exec -i apvhs-db-1 pg_restore -U apvhs -d keycloak --clean --if-exists < /home/ap-van-hoa-so/data/saoluu/tu-dong/keycloak-YYYYMMDD.dump
docker compose -p apvhs up -d keycloak
```

Sau khôi phục kiểm tra như mục 5. Các cờ `--no-owner --role=apvhs_chu` cần được xác nhận ở lần diễn tập đầu tiên; ghi lại lệnh chuẩn vào biên bản diễn tập.

## 7. Đăng nhập và tài khoản

### 7.1. Tài khoản dịch vụ cấp phát

Client `apvhs-cap-phat` (realm `master`) cho phép cổng nhà sản xuất tạo realm và quản lý tài khoản của xã. Yêu cầu:
- chỉ bật *Service accounts*, có vai trò `create-realm`;
- có client scope mặc định `kc-admin-api` (Keycloak 26 bắt buộc, thiếu thì mọi lệnh trả 401);
- với realm có từ trước (ví dụ `apvhs` của Châu Thành): vai trò `manage-users`, `view-users`, `query-users`, `view-realm` của client `<realm>-realm`.
  Realm do cổng tạo mới đã có sẵn quyền.

### 7.2. Cán bộ quên mật khẩu, mất điện thoại xác thực

- Quên mật khẩu: cổng nhà sản xuất › đơn vị › **Tài khoản của đơn vị** › **Đặt lại mật khẩu**. → Mật khẩu tạm hiện một lần; cán bộ phải đổi ở lần đăng nhập kế tiếp.
- Mất điện thoại có ứng dụng xác thực: vào bảng quản trị Keycloak (`https://auth.apvanhoaso.trithucsoft.vn/admin/`), chọn realm của xã ›
  **Users** › tài khoản › **Credentials**, xóa mục *OTP*. Lần đăng nhập sau hệ thống bắt cài lại. Ghi việc này vào sổ vận hành.
- Người nghỉ việc: **Khóa** tài khoản (mọi phiên đăng nhập bị đăng xuất ngay). Không xóa để giữ dấu vết trong nhật ký.

### 7.3. Gửi thư từ Keycloak

Chưa cấu hình máy chủ thư (SMTP). Khi có, đặt trong realm mẫu và từng realm xã (**Realm settings › Email**); khi chưa có, mật khẩu tạm giao trực tiếp.

## 8. Phát hành ứng dụng màn hình

1. Tăng `versionCode`, `versionName` trong `apps/kiosk-android/app/build.gradle.kts`, đẩy mã lên kho.
2. CI dựng bản cài và đăng lên GitHub Releases, thẻ `man-hinh-thu-nghiem` (tệp `ap-van-hoa-so-thu-nghiem.apk`).
   Bản chính thức dựng bằng `./gradlew :app:assembleRelease` trên máy có khóa phát hành (giữ tại Tri Thức).
3. Đưa lên máy chủ:
   ```bash
   cd /opt/ap-van-hoa-so/src-<mã>/apps/kiosk-android
   ./tao-phien-ban.sh /duong/dan/ap-van-hoa-so.apk /home/ap-van-hoa-so/data/ung-dung
   curl -s https://chau-thanh.apvanhoaso.trithucsoft.vn/ung-dung/phien-ban.json   # đúng version_code mới
   ```
4. Màn hình tự kiểm tra bản mới lúc 03:30 hằng ngày; muốn cập nhật ngay thì gửi lệnh **Cập nhật ứng dụng** cho từng màn hình.

> **CẢNH BÁO** Mọi bản cập nhật phải ký cùng một khóa. Đổi khóa (ví dụ từ khóa thử nghiệm sang khóa phát hành) thì từng màn hình phải gỡ ứng dụng, cài lại và kích hoạt bằng mã mới. Mất khóa phát hành là mất khả năng cập nhật từ xa.

## 9. Xử lý sự cố

| Hiện tượng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| Mọi trang báo 502 | `api`, `web` hoặc `admin` dừng | `docker compose -p apvhs ps`; xem `docker logs apvhs-api-1 --tail 100`; khởi động lại dịch vụ đó |
| `api` không khởi động, nhật ký báo tài khoản CSDL | API đang dùng tài khoản chủ bảng hoặc superuser | Kiểm tra `API_DATABASE_URL` trong `.env` phải là `apvhs_api` |
| Tên miền xã mới báo lỗi chứng chỉ | Chưa có DNS hoặc chưa thêm vào khối Caddy | Làm lại mục 3 bước 1 và mục 4 |
| Đăng nhập báo sai địa chỉ chuyển hướng | Realm thiếu địa chỉ trong client `apvhs-admin` | Keycloak › realm › Clients › `apvhs-admin`: thêm `https://<mã xã>.apvanhoaso.trithucsoft.vn/quan-tri/*` vào Redirect URIs và Web origins |
| Cổng không tạo được xã, tài khoản | Tài khoản dịch vụ thiếu quyền hoặc thiếu `kc-admin-api` | Mục 7.1 |
| Màn hình *Mất kết nối* | Mất điện, mất mạng tại ấp, ứng dụng bị thoát | Gọi cán bộ ấp; dùng AnyDesk qua nút **Mở hỗ trợ từ xa** nếu màn hình còn mạng |
| Bản đồ nền trắng | Máy chủ không lấy được ô OpenStreetMap | `curl -sI $B/o-ban-do/14/13040/7790.png`; OSM giới hạn thì chờ, chạy chính thức dùng máy chủ ô bản đồ riêng |
| Radar không nhận | Sai cổng, thiếu quyền đọc ghi, sai tốc độ | Màn hình › Cài đặt › **Thử cổng radar**; xem tình trạng cảm biến trên trang quản trị (`khong_co_quyen_doc_ghi`, `mat_du_lieu_30_giay`) |
| Sao lưu đêm không có tệp | Cron không chạy, đầy đĩa | Xem `/var/log/apvhs-saoluu.log`, `df -h`; chạy tay `/usr/local/sbin/apvhs-saoluu.sh` |

## 10. Nguyên tắc an toàn

- Không ghi mật khẩu, khóa bí mật vào kho mã, tài liệu gửi xã, tin nhắn nhóm. Mật khẩu tạm chỉ hiện một lần; người nhận phải đổi ngay.
- Mỗi lần triển khai phải có bản sao lưu `truoc-trien-khai-*` và bản `.env.bak-truoc-*`.
- Không sửa dữ liệu bằng SQL trực tiếp trên CSDL thật. Bắt buộc phải sửa thì sao lưu trước, ghi lý do vào sổ vận hành.
- Các bảng nghiệp vụ bật RLS FORCE: migration sửa dữ liệu nhiều xã phải tạm `NO FORCE ROW LEVEL SECURITY` trong chính giao dịch rồi bật lại.
- Thao tác trên cổng nhà sản xuất được ghi vào nhật ký `nhat_ky_nsx`, không xóa được.
