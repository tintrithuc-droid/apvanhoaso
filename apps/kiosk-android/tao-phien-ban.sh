#!/usr/bin/env bash
# Đưa bản cài mới lên máy chủ để các màn hình tự cập nhật.
#   ./tao-phien-ban.sh app/build/outputs/apk/release/app-release.apk /home/ap-van-hoa-so/data/ung-dung
# Tạo <thư mục>/ap-van-hoa-so-<versionName>.apk và ghi phien-ban.json (version_code, version_name, duong_dan, sha256).
# Ghi phien-ban.json sau cùng, qua tệp tạm, để màn hình không bao giờ đọc phải tệp dở dang.
set -euo pipefail
apk="${1:?Thiếu đường dẫn tệp APK}"; dich="${2:?Thiếu thư mục đích}"
cd "$(dirname "$0")"
# Đọc mã phiên bản từ chính tệp APK (không từ mã nguồn đang mở, có thể khác bản đã dựng).
aapt=$(command -v aapt2 || ls "${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/nonexistent}}"/build-tools/*/aapt2 2>/dev/null | sort -V | tail -1 || true)
if [[ -n "$aapt" ]]; then
  badging=$("$aapt" dump badging "$apk")
  ma=$(grep -oP "versionCode='\K[0-9]+" <<<"$badging" | head -1)
  ten=$(grep -oP "versionName='\K[^']+" <<<"$badging" | head -1)
else
  echo "Cảnh báo: không có aapt2 (Android SDK build-tools), đọc phiên bản từ app/build.gradle.kts – hãy chắc APK dựng từ đúng mã này." >&2
  ma=$(grep -oP 'versionCode\s*=\s*\K[0-9]+' app/build.gradle.kts)
  ten=$(grep -oP 'versionName\s*=\s*"\K[^"]+' app/build.gradle.kts)
fi
[[ "$ma" =~ ^[0-9]+$ ]] || { echo "Không đọc được versionCode của APK" >&2; exit 1; }
# Không đăng bản gỡ lỗi (debuggable) cho màn hình tại hiện trường, trừ khi chủ động cho phép.
if [[ -n "$aapt" ]] && grep -q "application-debuggable" <<<"$badging" && [[ "${CHO_PHEP_BAN_GO_LOI:-0}" != "1" ]]; then
  echo "APK là bản gỡ lỗi (debuggable). Dùng bản release; nếu chỉ thử nghiệm, đặt CHO_PHEP_BAN_GO_LOI=1." >&2; exit 1
fi
# Kiểm vân tay chứng thư ký nếu đã khai báo (VAN_TAY_KHOA_SHA256 = SHA-256 chứng thư khóa phát hành).
if [[ -n "${VAN_TAY_KHOA_SHA256:-}" ]]; then
  apksigner=$(command -v apksigner || ls "${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/nonexistent}}"/build-tools/*/apksigner 2>/dev/null | sort -V | tail -1 || true)
  [[ -n "$apksigner" ]] || { echo "Cần apksigner để kiểm chữ ký" >&2; exit 1; }
  vt=$("$apksigner" verify --print-certs "$apk" | grep -oiP 'SHA-256 digest: \K[0-9a-f]+' | head -1)
  [[ "${vt,,}" == "${VAN_TAY_KHOA_SHA256,,}" ]] || { echo "APK không ký bằng khóa phát hành (vân tay $vt)" >&2; exit 1; }
fi
[[ "$ten" =~ ^[0-9A-Za-z.\-]+$ ]] || { echo "versionName không hợp lệ: $ten" >&2; exit 1; }
mkdir -p "$dich"
tep="ap-van-hoa-so-$ten.apk"
cp "$apk" "$dich/$tep.tam" && mv "$dich/$tep.tam" "$dich/$tep"
sha=$(sha256sum "$dich/$tep" | cut -d' ' -f1)
printf '{"version_code": %s, "version_name": "%s", "duong_dan": "/ung-dung/%s", "sha256": "%s"}\n' "$ma" "$ten" "$tep" "$sha" > "$dich/phien-ban.json.tam"
mv "$dich/phien-ban.json.tam" "$dich/phien-ban.json"
# Bản mới nhất có tên cố định để kỹ thuật viên tải khi lắp đặt: https://<tên miền xã>/ung-dung/ap-van-hoa-so.apk
cp "$dich/$tep" "$dich/ap-van-hoa-so.apk.tam" && mv "$dich/ap-van-hoa-so.apk.tam" "$dich/ap-van-hoa-so.apk"
# Liên kết cố định được máy chủ web chuyển sang tệp có số phiên bản (xem apps/web/Caddyfile), để tệp tải về
# mang tên ap-van-hoa-so-<phiên bản>.apk, nhìn tên là biết bản nào.
printf '%s' "$tep" > "$dich/moi-nhat.txt.tam" && mv "$dich/moi-nhat.txt.tam" "$dich/moi-nhat.txt"
echo "Đã đưa lên $tep (mã $ma). Ra lệnh \"Cập nhật ứng dụng\" cho từng màn hình trong trang quản trị, hoặc chờ lệnh định kỳ."
