# Ứng dụng màn hình tại ấp (Android)

Ứng dụng chạy trên màn hình cảm ứng đặt tại nhà văn hóa ấp. Ứng dụng là lớp vỏ gọn:

- Toàn bộ giao diện là trang web màn hình `https://<tên miền xã>/man-hinh` (apps/web). Trang này tự đồng bộ, chạy khi mất mạng, phát theo lịch và nhận lệnh từ trang quản trị.
- Ứng dụng lo những việc trình duyệt không làm được:
  - chế độ một ứng dụng (kiosk), tự mở khi bật máy;
  - đọc cảm biến radar qua USB, hoặc camera đo chuyển động;
  - lưu khóa thiết bị trong kho mã hóa của Android;
  - tắt/bật màn hình, đặt âm lượng;
  - tự cập nhật.

| Module | Nội dung | Kiểm thử |
|---|---|---|
| `radar/` | Bộ đọc radar bằng Kotlin thuần: khung nhị phân HLK-LD2410 (và các module cùng giao thức), dòng chữ `ON/OFF/khoảng cách`; bộ lọc có người theo khoảng cách, độ nhạy, thời gian giữ | `./gradlew :radar:test` (không cần Android SDK) |
| `app/` | Ứng dụng Android: `ManHinhActivity` (WebView), `CauNoiJs` (`window.ApvhsAndroid`), `CamBienQuanLy` + `RadarUsb` + `CameraChuyenDong`, `CapNhat`, `QuanTriThietBi` (Device Owner), `CaiDatActivity` | `./gradlew :app:assembleDebug :app:lintDebug` (cần Android SDK) |

Module `app` chỉ được thêm vào bản dựng khi máy có Android SDK (`ANDROID_HOME`, `ANDROID_SDK_ROOT` hoặc `local.properties`). CI trên GitHub có sẵn SDK nên dựng cả hai module.

## Yêu cầu thiết bị

- Android 9 trở lên (khuyến nghị Android 11–14), màn hình cảm ứng 55 inch dọc 1080×1920, RAM từ 3 GB, bộ nhớ trong từ 16 GB.
- Cổng USB host cho bộ chuyển USB–UART của radar. Các chip được nhận: CH340/CH343, CP210x, FTDI, PL2303, CDC.
- Mạng Wi-Fi hoặc LAN. Khi mất mạng, màn hình vẫn chạy nội dung đã đồng bộ.

## Dựng bản phát hành

1. Cài JDK 17 và Android SDK (API 36). Tạo `local.properties` với `sdk.dir=...`.
2. Tạo khóa ký **một lần** và giữ an toàn. Mọi bản cập nhật về sau phải ký bằng đúng khóa này, nếu không Android sẽ từ chối cài.
   ```
   keytool -genkeypair -v -keystore ap-van-hoa-so.jks -alias apvhs -keyalg RSA -keysize 4096 -validity 10000
   ```
3. Tạo `keystore.properties` (không đưa lên kho mã, đã có trong `.gitignore`):
   ```
   storeFile=ap-van-hoa-so.jks
   storePassword=...
   keyAlias=apvhs
   keyPassword=...
   ```
4. Tăng `versionCode` và `versionName` trong `app/build.gradle.kts`, rồi chạy `./gradlew :app:assembleRelease`.
5. Đưa lên máy chủ:
   ```
   ./tao-phien-ban.sh app/build/outputs/apk/release/app-release.apk /home/ap-van-hoa-so/data/ung-dung
   ```
   Thư mục này được dịch vụ `web` phục vụ tại `https://<tên miền xã>/ung-dung/`. Màn hình tự kiểm tra bản mới lúc 03:30 hằng ngày, hoặc ngay khi trang quản trị gửi lệnh "Cập nhật ứng dụng". Từ 1.4.1 còn kiểm tra ngay khi có mạng trở lại, 2 phút sau khi khởi động và mỗi 6 giờ (hai lần cách nhau ít nhất 30 phút, lỗi thì thử lại sau 5 phút); bản tải về chỉ được cài khi không ai chạm màn hình trong 3 phút (tối đa chờ 6 giờ), vì cài xong ứng dụng khởi động lại (`TuCapNhat.kt`). Ứng dụng tải tệp, kiểm tra SHA-256 và cài. Máy là Device Owner thì cài không cần hỏi. Bản mới nhất luôn có thêm liên kết cố định `https://<tên miền xã>/ung-dung/ap-van-hoa-so.apk` để tải khi lắp đặt; máy chủ chuyển liên kết này sang tệp có số phiên bản (`moi-nhat.txt`), nên tệp tải về mang tên `ap-van-hoa-so-<phiên bản>.apk`, ví dụ `ap-van-hoa-so-1.4.0.apk`.

## Hỗ trợ từ xa
- Ứng dụng cho phép gói hỗ trợ từ xa chạy cùng chế độ một ứng dụng (Lock Task): mặc định AnyDesk
  (`com.anydesk.anydeskandroid`), đổi bằng cấu hình được quản lý `goi_ho_tro` (tên gói, cách nhau dấu phẩy).
- Kỹ thuật viên mở bằng nút **Mở hỗ trợ từ xa (AnyDesk)** trong màn hình Cài đặt (sau khi nhập PIN).
- AnyDesk phải bật truy cập không cần người trực, không tối ưu hóa pin; bản miễn phí tự ngắt phiên và cần người tại chỗ
  bấm chấp nhận nên không dùng cho hỗ trợ lâu dài (thử trên màn hình thật 21/12/2026).

## Bản thử nghiệm do CI dựng (khóa ký cố định)
- Mỗi lần đẩy mã, CI dựng bản gỡ lỗi và đăng lên GitHub Releases, thẻ `man-hinh-thu-nghiem`, tệp `ap-van-hoa-so-<phiên bản>.apk` (ví dụ `ap-van-hoa-so-1.4.1.apk`) và tệp tên cố định `ap-van-hoa-so-thu-nghiem.apk` cho liên kết cũ. Từ 1.4.1 đây là bản phát hành (không gỡ lỗi), ký bằng khóa cố định của các màn hình đang chạy, nên màn hình đã cài tự cập nhật đè được.
- Để mọi bản cùng chữ ký (màn hình cập nhật đè được, không phải gỡ cài), chủ kho thêm hai bí mật ở
  **Settings › Secrets and variables › Actions**:
  - `APVHS_KHOA_THU_NGHIEM`: nội dung tệp khóa `.jks` (PKCS12) mã hóa base64 một dòng (`base64 -w0 thu-nghiem.jks`).
  - `APVHS_MAT_KHAU_THU_NGHIEM`: mật khẩu, dùng chung cho kho khóa và khóa; bí danh khóa phải là `thu-nghiem`.
- Ngày 23/12/2026 khóa này được chốt là khóa chính thức của ứng dụng. Dấu SHA-256 chứng chỉ:
  `8F:B1:14:34:96:57:F3:0E:A8:0C:B1:90:76:FA:7F:4E:59:1A:A3:7B:28:53:18:7A:09:AE:89:BF:90:56:B2:6F`.
  Trước khi đăng bản lên máy chủ, chạy `tao-phien-ban.sh` với `VAN_TAY_KHOA_SHA256` bằng dấu này. Khi cần đổi khóa, dùng xoay khóa APK Signature Scheme v3 (Android 9+), không phải gỡ cài.
- Chưa có hai bí mật này thì CI vẫn dựng và đăng Release nhưng ký bằng khóa tạm (mỗi lần dựng một khóa khác; ghi rõ trong ghi chú Release).
- Màn hình đã cài bản ký khóa khác (ví dụ bản đầu tiên ngày 21/12/2026) phải gỡ ứng dụng, cài bản mới một lần,
  rồi kích hoạt lại bằng mã mới (cổng nhà sản xuất › Màn hình các xã › Cấp lại mã).

## Cài lên màn hình (chế độ một ứng dụng)

Chế độ Device Owner chỉ đặt được trên máy **vừa khôi phục cài đặt gốc và chưa đăng nhập tài khoản Google nào**.

1. Khôi phục cài đặt gốc. Bỏ qua bước đăng nhập Google. Bật *Tùy chọn nhà phát triển* → *Gỡ lỗi USB*.
2. Cài ứng dụng: `adb install ap-van-hoa-so.apk` (tải tại `https://<tên miền xã>/ung-dung/ap-van-hoa-so.apk`)
3. Đặt làm chủ thiết bị:
   ```
   adb shell dpm set-device-owner vn.trithuc.apvhs.manhinh/.QuanTriThietBi
   ```
4. Mở ứng dụng. Màn hình Cài đặt hiện ra lần đầu:
   - nhập tên miền của xã (ví dụ `chau-thanh.apvanhoaso.trithucsoft.vn`);
   - bấm *Kiểm tra kết nối*: phải hiện đúng tên xã;
   - đặt mã PIN kỹ thuật viên (4–8 chữ số);
   - bấm *Lưu và mở màn hình*.
5. Màn hình hiện ô *Mã kích hoạt*. Nhập mã do cán bộ xã tạo trong trang quản trị (mục Màn hình tại ấp).
6. Radar: cắm vào cổng serial trên bo mạch (không cần cấp quyền) hoặc qua bộ chuyển USB–UART (lần đầu Android hỏi quyền USB, tích *Luôn dùng cho thiết bị này*). Chưa nhận thì dùng *Thử cổng radar* trong Cài đặt.
7. Tắt *Gỡ lỗi USB*.

Từ đây ứng dụng tự mở khi bật máy. Thanh hệ thống và màn hình khóa bị ẩn. Android chỉ tự cập nhật hệ điều hành trong khung 02:00–04:00.

**Cấu hình hàng loạt:** nếu dùng hệ thống quản lý thiết bị (EMM) theo Android Enterprise, có thể đẩy `ten_mien` và `ma_pin` qua *managed configuration*. Giá trị đẩy từ xa được ưu tiên hơn giá trị nhập tại máy.

**Mở cài đặt tại chỗ:**
- Chạm 7 lần liên tiếp vào góc trên bên trái màn hình (trong vòng 4 giây), rồi nhập mã PIN. Sai 5 lần thì bị khóa 5 phút.
- Trong Cài đặt có các nút:
  - kiểm tra kết nối, cảm biến, cập nhật;
  - *Tạm mở khóa 15 phút* (để vào Cài đặt Android, ví dụ đổi Wi-Fi);
  - *Xóa kích hoạt*.

**Gỡ chế độ chủ thiết bị** (thu hồi màn hình): khôi phục cài đặt gốc. Chức năng này bị chặn trong giao diện, phải dùng phím cứng của máy.

## Cảm biến người đến

**Kết nối radar** (`CongNoiTiep.kt`, `RadarNoiTiep.kt`): cổng serial gắn trên bo mạch (`/dev/ttyS*`… qua thư viện JNI
`com.licheedev:android-serialport`, cần quyền đọc ghi cổng, thường 0666 trên bo công nghiệp) hoặc bộ chuyển USB–UART
(`usb-serial-for-android`). Mặc định tự dò: các cổng trên bo đọc ghi được (bỏ ttyFIQ), rồi USB; tốc độ 9600, 115200, 256000;
giao thức LD2410, dòng chữ, hoặc mẫu hex khai báo (`BoDocTuDo` trong `radar/`). Module chỉ trả lời khi được hỏi thì đặt
`lenh_hoi_hex` (ví dụ `F0`) và `chu_ky_hoi_ms`. Các khóa `cong`, `baud`, `giao_thuc`, `lenh_hoi_hex`, `chu_ky_hoi_ms`,
`mau_co_hex`, `mau_khong_hex` nằm trong `nhan_biet` của cấu hình màn hình (trang quản trị) hoặc lưu tại máy từ màn hình
*Thử cổng radar* (chọn cổng, baud, gửi hex, xem byte nhận về; ô *Khi chạy, hỏi module định kỳ bằng lệnh này* quyết định có lưu lệnh hỏi hay không). Ô nào đã điền trên trang quản trị thì ô đó được ưu tiên; ô để trống (hoặc "Tự dò") dùng giá trị lưu tại máy. Khi tự dò, trên mỗi cổng bo mạch ứng dụng gửi lệnh hỏi đã khai báo (để trống thì gửi `F0`); trên USB chỉ gửi khi có khai báo `lenh_hoi_hex`. Cổng có trả lời mà không nhận dạng được thì báo `co_tra_loi_chua_nhan_dang: <cổng>`. Ứng dụng không bao giờ tự đổi quyền cổng (không gọi su): cổng thiếu quyền đọc ghi thì báo `khong_co_quyen_doc_ghi`. Khi module được hỏi định kỳ hoặc là LD2410 mà im quá 30 giây, tình trạng cảm biến báo `mat_du_lieu_30_giay`.

Cảm biến được cấu hình trong trang quản trị, mục Màn hình → Cấu hình, gồm:
- nguồn: radar, camera hoặc tắt;
- khoảng cách;
- độ nhạy;
- thời gian giữ.

Ứng dụng nhận cấu hình qua `datCamBien` và báo về trang web bằng sự kiện `apvhs:cam-bien`.

- **Radar (mặc định):**
  - Nối module qua bộ chuyển USB–UART (TX module → RX bộ chuyển, RX → TX, GND chung, nguồn 5 V).
  - Ứng dụng tự dò: khung LD2410 ở 256000 baud, rồi dòng chữ ở 115200 và 9600 baud.
  - Module gắn bo màn hình 55" (đo ngày 23/12/2026): cổng `/dev/ttyS1`, 115200 baud, gửi dòng `2,R:228cm,P:35` (trạng thái, khoảng cách, mức tín hiệu) và `have alarm` khoảng 0,1 giây một lần khi có người. Ứng dụng nhận dạng được dạng này cả khi tự dò; hết dòng báo có người quá thời gian giữ thì coi là không còn người.
  - Chỉ tính người trong phạm vi khoảng cách đã đặt.
- **Camera (tùy chọn):**
  - Mỗi khung hình chỉ lấy độ sáng trung bình của lưới 32×24 ô để so với khung trước.
  - Không lưu, không gửi hình, không nhận dạng khuôn mặt.

## Đọc thành tiếng (từ 1.4.0)

WebView của Android không có giọng đọc của trình duyệt (`speechSynthesis`), nên từ 1.4.0 ứng dụng tự đọc bằng bộ chuyển văn bản thành giọng nói của Android (`DocThanhTieng.kt`, cầu nối `docTo`, `dungDoc`, `trangThaiDoc`). Ứng dụng thử bộ mặc định trước, không có giọng tiếng Việt thì thử các bộ khác đã cài.

Khi lắp đặt: cài **Dịch vụ lời nói của Google** (Speech Services by Google) nếu máy chưa có, vào Cài đặt > Hỗ trợ tiếp cận > Chuyển văn bản thành giọng nói, chọn bộ này và tải giọng **Tiếng Việt**. Trang quản trị (Vận hành > màn hình > Thiết bị) hiện dòng "Giọng đọc tiếng Việt": Sẵn sàng là đạt.

## Bảo mật

- Chỉ HTTPS, chỉ tin chứng thư hệ thống.
- WebView chỉ mở trang thuộc đúng tên miền của xã; liên kết ngoài bị chặn; không truy cập tệp; mọi yêu cầu quyền (camera, micro…) từ trang web đều bị từ chối.
- Khóa thiết bị được mã hóa AES-GCM bằng khóa trong Android Keystore. Không sao lưu lên đám mây.
- Mã PIN lưu dạng băm PBKDF2-SHA256 (120.000 vòng, muối ngẫu nhiên).
- Bản cập nhật chỉ tải từ đúng máy chủ của xã, phải khớp SHA-256 và cùng chữ ký số.

## Việc cần môi trường thật

- Dựng, ký APK trên máy có Android SDK và tạo khóa ký chính thức (CI chỉ dựng bản gỡ lỗi để kiểm tra).
- Thử trên màn hình thật: Device Owner, lock task, tắt/bật màn hình, âm lượng, cập nhật im lặng.
- Thử module radar thật (chờ mã module và cáp). Nếu module dùng giao thức khác, thêm một `BoDocRadar` mới trong `radar/` kèm kiểm thử.
- Đo nhiệt và độ ổn định khi chạy liên tục 7 ngày.
