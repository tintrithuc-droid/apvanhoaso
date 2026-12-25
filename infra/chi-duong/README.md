# Bộ tìm đường (OSRM) cho chỉ đường trong ứng dụng

Chỉ đường có hai lớp:

1. **Vẽ đường trong ứng dụng** (điện thoại, màn hình tại ấp): API gọi bộ tìm đường OSRM đặt trên máy chủ dự án.
   Vị trí của người dân chỉ đi tới máy chủ của dự án, không gửi cho bên thứ ba, không ghi vào nhật ký.
2. **Nút "Mở Google Maps"**: dẫn đường bằng giọng nói từng ngã rẽ. Chỉ gửi tọa độ điểm đến; Google Maps tự lấy vị trí trên máy người dùng.

Khi chưa bật OSRM (hoặc OSRM không trả lời trong 4 giây), API trả **đường chim bay** có ghi chú rõ, nút Google Maps vẫn dùng được.
Vì vậy có thể cài bản ứng dụng trước, bật bộ tìm đường sau.

## Cách đi và dữ liệu

| Cách đi | Hồ sơ OSRM | Ghi chú | Tốc độ tính thời gian |
|---|---|---|---|
| Xe máy | `bicycle.lua` | Đi được đường nhỏ, đường đất, bờ kênh; không vào cao tốc | 25 km/giờ |
| Đi bộ | `foot.lua` | | 4,5 km/giờ |

Thời gian do API tính lại theo quãng đường thật (đường làng, không theo tốc độ xe đạp của hồ sơ).

Dữ liệu: bản đồ OpenStreetMap Việt Nam của Geofabrik (giấy phép ODbL, trang ứng dụng đã ghi nguồn © OpenStreetMap),
cắt theo khung `VUNG` mặc định `104.9,9.2,106.6,10.6`: Cần Thơ (gồm Hậu Giang, Sóc Trăng cũ) và một phần Vĩnh Long, An Giang, Đồng Tháp, Cà Mau.
Khi có xã thuộc tỉnh khác tham gia thì mở rộng `VUNG` (hoặc dùng cả nước) rồi chạy lại.

| Phạm vi | Dung lượng dữ liệu (2 cách đi) | RAM khi chạy (2 dịch vụ) | RAM khi dựng |
|---|---|---|---|
| Vùng mặc định (đo trên .22 ngày 23/12/2026) | 552 MB (+ 336 MB bản đồ gốc) | khoảng 175 MB mỗi dịch vụ | cắt vùng ~3,7 GB trong dưới 1 phút; dựng ~0,9 GB mỗi cách đi; tổng ~5 phút |
| Cả nước | khoảng 2–3 GB | khoảng 2 GB | khoảng 4–6 GB, 20–40 phút |

Dòng cả nước là ước lượng theo kích thước bản OSM.

## Bật lần đầu trên máy chủ

1. Kiểm tra RAM còn trống (máy chủ dùng chung với QLDA): `free -h`. Cần còn ít nhất 4 GB lúc dựng (bước cắt vùng) và 600 MB lúc chạy.
2. Dựng dữ liệu (chạy bằng root, mất vài phút):
   ```bash
   sudo THU_MUC_COMPOSE= /opt/ap-van-hoa-so/src-<phiên bản>/infra/chi-duong/chuan-bi-du-lieu.sh
   ```
   Kết quả ở `/home/ap-van-hoa-so/data/chi-duong/{xe-may,di-bo}`, kèm `thong-tin.txt` (vùng, nguồn, thời điểm).
3. Thêm vào `/opt/ap-van-hoa-so/.env`:
   ```
   CHI_DUONG_XE_MAY_URL=http://osrm-xe-may:5000
   CHI_DUONG_DI_BO_URL=http://osrm-di-bo:5000
   ```
4. Khởi động (thêm `--profile chi-duong` vào lệnh compose quen dùng):
   ```bash
   cd /opt/ap-van-hoa-so
   docker compose -p apvhs -f docker-compose.yml -f docker-compose.ung-dung.yml --profile chi-duong up -d osrm-xe-may osrm-di-bo api
   ```
5. Thử: trang quản trị → Bản đồ, điểm → mở một điểm → **Thử chỉ đường từ nhà văn hóa**. Có các bước rẽ là đã chạy;
   chỉ thấy "đường chim bay" là API chưa gọi được OSRM (xem `docker compose ... logs osrm-xe-may api`).

Hai dịch vụ OSRM không mở cổng ra ngoài máy chủ: chỉ API gọi tới qua mạng nội bộ của dự án. Không cần sửa Caddy.
OSRM chạy ở mức nhật ký `WARNING`: không ghi từng yêu cầu (đường dẫn yêu cầu chứa tọa độ người dân); đã kiểm, mức mặc định `INFO` có ghi.

## Cập nhật hằng tháng

Đường sá mới (đường bê tông, cầu mới) được người dân và cộng đồng OSM vẽ thêm liên tục. Đặt lịch chạy lại mỗi tháng, ví dụ cron của root:

```
# Ngày 3 hằng tháng, 03:30: làm mới dữ liệu tìm đường (dựng xong mới thay, lỗi thì giữ bản cũ)
30 3 3 * * THU_MUC_COMPOSE=/opt/ap-van-hoa-so /opt/ap-van-hoa-so/hien-tai/infra/chi-duong/chuan-bi-du-lieu.sh >> /var/log/apvhs-chi-duong.log 2>&1
```

(`/opt/ap-van-hoa-so/hien-tai` là liên kết tới mã nguồn đang chạy; nếu máy chủ chưa có liên kết này thì ghi đường dẫn `src-<phiên bản>`.)

Màn hình tại ấp lưu đường đi từ nhà văn hóa 7 ngày trong máy, nên vẫn hiện đường khi mất mạng; sau khi làm mới dữ liệu, màn hình tự lấy đường mới khi hết hạn.

## Quay lại bản dữ liệu trước

```bash
cd /home/ap-van-hoa-so/data/chi-duong
mv xe-may xe-may.loi && mv xe-may.cu xe-may
mv di-bo di-bo.loi && mv di-bo.cu di-bo
cd /opt/ap-van-hoa-so && docker compose -p apvhs -f docker-compose.yml -f docker-compose.ung-dung.yml --profile chi-duong restart osrm-xe-may osrm-di-bo
```

## Tắt bộ tìm đường

Xóa (hoặc để trống) hai biến `CHI_DUONG_*_URL` trong `.env`, chạy lại `up -d api`, rồi `stop osrm-xe-may osrm-di-bo`.
Ứng dụng tự chuyển về đường chim bay + nút Google Maps.
