# Máy đọc tiếng Việt trên máy chủ (Piper)

Dùng cho màn hình không có giọng đọc tiếng Việt cài sẵn. Ví dụ: màn hình Arirang RK3576 (Android 14 bản AOSP)
không có "Dịch vụ lời nói của Google" nên ứng dụng báo `khong_co_bo_doc`, không chào và không đọc tin được.

## Cách hoạt động

1. Màn hình ưu tiên giọng cài trên máy (ứng dụng Android 1.4.0 trở lên, hoặc giọng của trình duyệt).
2. Máy không có giọng tiếng Việt thì màn hình gửi từng đoạn chữ (≤ 400 ký tự, chia theo câu) tới
   `POST /api/v1/may-tram/giong-doc` bằng khóa thiết bị. API chuyển cho máy đọc này trong mạng nội bộ Docker,
   nhận âm thanh WAV và trả lại cho màn hình phát. Đoạn sau được tải trước trong lúc đọc đoạn trước.
3. Chữ không đi ra ngoài máy chủ. Âm thanh đã đọc được lưu đệm theo mã băm của chữ (thư mục `THU_MUC_GIONG_DOC`,
   tối đa 500 MB, tự xóa bản cũ nhất), nên lời chào và tin đọc lại trả ngay.
4. Máy chủ chưa bật máy đọc (API trả 503) thì màn hình nghỉ 5 phút rồi mới thử lại, và hiện lời báo
   "Màn hình chưa có giọng đọc tiếng Việt" như trước.
5. Trang quản trị, mục vận hành màn hình, dòng "Giọng đọc tiếng Việt" hiện
   "Máy chưa có giọng tiếng Việt, đang nhờ máy chủ đọc" khi đang dùng cách này.

Giọng mặc định: `vi_VN-vais1000-medium` (giọng nữ, kho giọng Piper chính thức, giấy phép theo kho giọng).
Đổi giọng: `docker compose ... build --build-arg GIONG=vi_VN-25hours_single-low giong-doc`.
Máy đọc tự đổi giờ (07:30), ngày (30/12), số nhỏ và một số chữ viết tắt (UBND, HĐND, MTTQ, OCOP) thành lời đọc.

## Bật trên máy chủ

```bash
cd /opt/ap-van-hoa-so/src-<phiên bản>/infra
sudo install -d -o 10101 -g 10101 /home/ap-van-hoa-so/data/giong-doc
# Thêm vào .env:  GIONG_DOC_URL=http://giong-doc:5100
docker compose -p apvhs -f docker-compose.yml -f docker-compose.ung-dung.yml --profile giong-doc up -d --build giong-doc api
curl -s -X POST http://127.0.0.1:3101/api/v1/may-tram/giong-doc   # 401 là đúng (cần khóa thiết bị)
docker compose -p apvhs ... exec giong-doc python -c "import urllib.request;print(urllib.request.urlopen('http://127.0.0.1:5100/khoe').read())"
```

Dựng ảnh cần máy chủ ra được `huggingface.co` (tải giọng khoảng 60 MB) và `pypi.org`. Khi chạy thì không cần mạng.
Tài nguyên: khoảng 300–500 MB RAM; một câu 10 giây đọc mất khoảng 1 giây trên 2 lõi.

Tắt: xóa `GIONG_DOC_URL` trong `.env`, dựng lại `api`, rồi `docker compose ... --profile giong-doc stop giong-doc`.
