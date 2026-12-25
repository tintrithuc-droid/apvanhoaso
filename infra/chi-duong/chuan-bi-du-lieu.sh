#!/usr/bin/env bash
# Dựng (hoặc làm mới) dữ liệu tìm đường OSRM cho vùng Cần Thơ và lân cận.
#
#   sudo infra/chi-duong/chuan-bi-du-lieu.sh            # tải bản OSM mới nhất, cắt vùng, dựng, thay dữ liệu đang chạy
#   VUNG=104.9,9.2,106.6,10.6 sudo infra/chi-duong/...  # đổi vùng (kinh độ tây, vĩ độ nam, kinh độ đông, vĩ độ bắc)
#   NGUON_PBF=/duong/tep.osm.pbf sudo infra/...          # dùng tệp có sẵn, không tải
#
# Các bước: tải bản đồ Việt Nam của Geofabrik (OpenStreetMap, giấy phép ODbL) → cắt theo khung VUNG bằng osmium →
# osrm-extract/partition/customize cho xe máy (hồ sơ bicycle: đi được đường nhỏ, đường đất, không vào cao tốc)
# và đi bộ (hồ sơ foot) → thay dữ liệu đang chạy bằng cách đổi tên thư mục (xe máy rồi đi bộ) → khởi động lại hai dịch vụ osrm.
# Bản cũ giữ ở <kiểu>.cu để quay lại nếu cần. Chạy lại hằng tháng để cập nhật đường mới (xem README.md).
set -euo pipefail

THU_MUC=${THU_MUC_CHI_DUONG:-/home/ap-van-hoa-so/data/chi-duong}
VUNG=${VUNG:-104.9,9.2,106.6,10.6}
NGUON_URL=${NGUON_URL:-https://download.geofabrik.de/asia/vietnam-latest.osm.pbf}
NGUON_PBF=${NGUON_PBF:-}
ANH_OSRM=${ANH_OSRM:-ghcr.io/project-osrm/osrm-backend:${OSRM_PHIEN_BAN:-v26.11.0-debian}}
# Thư mục chứa docker-compose.yml + docker-compose.ung-dung.yml + .env của máy chủ (bỏ trống: không tự khởi động lại).
THU_MUC_COMPOSE=${THU_MUC_COMPOSE:-/opt/ap-van-hoa-so}
DU_AN_COMPOSE=${DU_AN_COMPOSE:-apvhs}
# Giới hạn bộ nhớ khi dựng (máy chủ dùng chung): vùng hiện tại cần khoảng 0,9 GB mỗi cách đi (đo 23/12/2026).
RAM_DUNG=${RAM_DUNG:-1500m}

bao() { printf '[chi-duong %s] %s\n' "$(date '+%F %T')" "$*"; }
[[ $VUNG =~ ^[0-9.]+,[0-9.]+,[0-9.]+,[0-9.]+$ ]] || { echo "VUNG sai dạng: $VUNG" >&2; exit 2; }

mkdir -p "$THU_MUC/tai"
KHOA="$THU_MUC/.dang-dung"
exec 9>"$KHOA"
flock -n 9 || { echo "Đang có một lần dựng khác chạy" >&2; exit 3; }

# 1. Tệp nguồn
if [[ -n $NGUON_PBF ]]; then
  GOC=$(readlink -f "$NGUON_PBF")
else
  GOC="$THU_MUC/tai/viet-nam.osm.pbf"
  bao "Tải $NGUON_URL"
  # -z: chỉ tải khi bản trên Geofabrik mới hơn bản đã có.
  if curl -fsSL --retry 3 -z "$GOC" -o "$GOC.tam" "$NGUON_URL"; then
    if [[ -s $GOC.tam ]]; then mv "$GOC.tam" "$GOC"; else rm -f "$GOC.tam"; bao "Bản trên Geofabrik chưa mới hơn bản đã tải, dùng lại"; fi
  else
    rm -f "$GOC.tam"; bao "CẢNH BÁO: không tải được bản mới, dựng lại từ bản đã tải lúc $(date -r "$GOC" '+%F' 2>/dev/null || echo '?')" >&2
  fi
  [[ -s $GOC ]] || { echo "Không tải được bản đồ nguồn" >&2; exit 4; }
fi

# 2. Cắt vùng (osmium trên máy, hoặc trong một vùng chứa tạm nếu máy chưa cài).
LAM="$THU_MUC/dang-dung"
rm -rf "$LAM"; mkdir -p "$LAM"
bao "Cắt vùng $VUNG"
if command -v osmium >/dev/null; then
  osmium extract --bbox "$VUNG" --strategy smart --overwrite -o "$LAM/vung.osm.pbf" "$GOC"
else
  docker run --rm -v "$(dirname "$GOC"):/vao:ro" -v "$LAM:/ra" debian:bookworm-slim bash -c \
    "apt-get update -qq >/dev/null && apt-get install -y -qq osmium-tool >/dev/null && osmium extract --bbox '$VUNG' --strategy smart --overwrite -o /ra/vung.osm.pbf '/vao/$(basename "$GOC")'"
fi
[[ -s $LAM/vung.osm.pbf ]] || { echo "Cắt vùng không ra dữ liệu" >&2; exit 5; }
bao "Vùng cắt: $(du -h "$LAM/vung.osm.pbf" | cut -f1)"

# 3. Dựng cho từng cách đi
dung() { # <thư mục kiểu> <hồ sơ lua>
  local k=$1 hs=$2
  mkdir -p "$LAM/$k"
  cp "$LAM/vung.osm.pbf" "$LAM/$k/vung.osm.pbf"
  bao "Dựng $k ($hs)"
  docker run --rm --memory "$RAM_DUNG" -v "$LAM/$k:/du-lieu" "$ANH_OSRM" bash -c \
    "osrm-extract -p /opt/$hs.lua /du-lieu/vung.osm.pbf && osrm-partition /du-lieu/vung.osrm && osrm-customize /du-lieu/vung.osrm"
  rm -f "$LAM/$k/vung.osm.pbf"
  ls "$LAM/$k"/vung.osrm.* >/dev/null
}
dung xe-may bicycle
dung di-bo foot
rm -f "$LAM/vung.osm.pbf"
printf 'vung=%s\nnguon=%s\nluc=%s\nanh=%s\n' "$VUNG" "${NGUON_PBF:-$NGUON_URL}" "$(date -Is)" "$ANH_OSRM" > "$LAM/thong-tin.txt"

# 4. Thay dữ liệu đang chạy (đổi tên thư mục; bản cũ giữ ở .cu)
for k in xe-may di-bo; do
  rm -rf "$THU_MUC/$k.cu"
  [[ -d $THU_MUC/$k ]] && mv "$THU_MUC/$k" "$THU_MUC/$k.cu"
  mv "$LAM/$k" "$THU_MUC/$k"
  cp "$LAM/thong-tin.txt" "$THU_MUC/$k/"
done
rm -rf "$LAM"
chmod -R a+rX "$THU_MUC/xe-may" "$THU_MUC/di-bo"
bao "Dữ liệu mới: $(du -sh "$THU_MUC/xe-may" | cut -f1) xe máy, $(du -sh "$THU_MUC/di-bo" | cut -f1) đi bộ"

# 5. Khởi động lại bộ tìm đường để nạp dữ liệu mới
if [[ -n $THU_MUC_COMPOSE && -f $THU_MUC_COMPOSE/docker-compose.ung-dung.yml ]]; then
  bao "Khởi động lại osrm-xe-may, osrm-di-bo"
  (cd "$THU_MUC_COMPOSE" && docker compose -p "$DU_AN_COMPOSE" -f docker-compose.yml -f docker-compose.ung-dung.yml --profile chi-duong up -d osrm-xe-may osrm-di-bo \
    && docker compose -p "$DU_AN_COMPOSE" -f docker-compose.yml -f docker-compose.ung-dung.yml --profile chi-duong restart osrm-xe-may osrm-di-bo)
fi
bao "Xong"
