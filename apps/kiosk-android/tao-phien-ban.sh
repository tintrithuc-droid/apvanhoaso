#!/usr/bin/env bash
# Đưa bản cài mới lên máy chủ để các màn hình tự cập nhật.
#   ./tao-phien-ban.sh app/build/outputs/apk/release/app-release.apk /home/ap-van-hoa-so/data/ung-dung
# Tạo <thư mục>/ap-van-hoa-so-<versionName>.apk và ghi phien-ban.json (version_code, version_name, duong_dan, sha256).
# Ghi phien-ban.json sau cùng, qua tệp tạm, để màn hình không bao giờ đọc phải tệp dở dang.
set -euo pipefail
apk="${1:?Thiếu đường dẫn tệp APK}"; dich="${2:?Thiếu thư mục đích}"
cd "$(dirname "$0")"
ma=$(grep -oP 'versionCode\s*=\s*\K[0-9]+' app/build.gradle.kts)
ten=$(grep -oP 'versionName\s*=\s*"\K[^"]+' app/build.gradle.kts)
[[ "$ten" =~ ^[0-9A-Za-z.\-]+$ ]] || { echo "versionName không hợp lệ: $ten" >&2; exit 1; }
mkdir -p "$dich"
tep="ap-van-hoa-so-$ten.apk"
cp "$apk" "$dich/$tep.tam" && mv "$dich/$tep.tam" "$dich/$tep"
sha=$(sha256sum "$dich/$tep" | cut -d' ' -f1)
printf '{"version_code": %s, "version_name": "%s", "duong_dan": "/ung-dung/%s", "sha256": "%s"}\n' "$ma" "$ten" "$tep" "$sha" > "$dich/phien-ban.json.tam"
mv "$dich/phien-ban.json.tam" "$dich/phien-ban.json"
# Bản mới nhất có tên cố định để kỹ thuật viên tải khi lắp đặt: https://<tên miền xã>/ung-dung/ap-van-hoa-so.apk
cp "$dich/$tep" "$dich/ap-van-hoa-so.apk.tam" && mv "$dich/ap-van-hoa-so.apk.tam" "$dich/ap-van-hoa-so.apk"
echo "Đã đưa lên $tep (mã $ma). Ra lệnh \"Cập nhật ứng dụng\" cho từng màn hình trong trang quản trị, hoặc chờ lệnh định kỳ."
