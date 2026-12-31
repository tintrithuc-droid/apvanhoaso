-- Thư viện sách điện tử dạng tủ sách (anh Trí thống nhất 30/12/2026):
--  1. Bảng ke_sach: các tầng kệ của tủ sách, mỗi xã phường tự đặt tên và thứ tự. Kệ "Sách mới" không lưu ở đây:
--     phần mềm tự xếp sách vừa duyệt lên kệ đó.
--  2. Sách thêm kệ, tác giả và kiểu sách: 'soan' (soạn từng trang: ảnh, tiêu đề, nội dung) hoặc
--     'anh' (mỗi trang là một ảnh, thường do trang quản trị chuyển từ tệp PDF; cột noi_dung của trang giữ chữ
--     lấy từ PDF để tìm kiếm và nghe đọc).
--  3. Thống kê thêm lượt "lat_trang" (số trang bà con lật trong một cuốn) để biết sách nào được đọc thật.
-- Chỉ thêm: sách cũ giữ nguyên (chưa có kệ thì hiện ở kệ "Sách khác"), không xóa dữ liệu nào.

CREATE TABLE ke_sach (
  id         serial PRIMARY KEY,
  don_vi_id  int NOT NULL DEFAULT app_don_vi() REFERENCES don_vi(id),
  ten        text NOT NULL CHECK (length(btrim(ten)) BETWEEN 2 AND 60),
  thu_tu     int NOT NULL DEFAULT 0 CHECK (thu_tu BETWEEN 0 AND 1000),
  ngay_tao   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (don_vi_id, id)
);
CREATE UNIQUE INDEX ke_sach_ten ON ke_sach (don_vi_id, lower(btrim(ten)));

-- Kệ mặc định cho các xã phường đã có (xã mới: cổng nhà sản xuất tạo cùng lúc với danh mục ấp).
INSERT INTO ke_sach (don_vi_id, ten, thu_tu)
SELECT d.id, k.ten, k.thu_tu FROM don_vi d
CROSS JOIN (VALUES ('Quê hương – Lịch sử', 1), ('Kỹ năng số', 2), ('Nông nghiệp – OCOP', 3),
                   ('Pháp luật – Đời sống', 4), ('Thiếu nhi', 5)) AS k(ten, thu_tu);

ALTER TABLE ke_sach ENABLE ROW LEVEL SECURITY;
ALTER TABLE ke_sach FORCE ROW LEVEL SECURITY;
CREATE POLICY don_vi ON ke_sach USING (don_vi_id = app_don_vi()) WITH CHECK (don_vi_id = app_don_vi());
CREATE POLICY nsx_doc ON ke_sach FOR SELECT USING (current_setting('app.nsx', true) = 'nsx');

-- Xóa kệ: API đưa sách về "chưa xếp kệ" trước rồi mới xóa (khóa ngoại không tự đặt NULL vì don_vi_id NOT NULL).
ALTER TABLE noi_dung
  ADD COLUMN ke_id     int,
  ADD COLUMN tac_gia   text NOT NULL DEFAULT '' CHECK (length(tac_gia) <= 200),
  ADD COLUMN kieu_sach text NOT NULL DEFAULT 'soan' CHECK (kieu_sach IN ('soan', 'anh')),
  ADD CONSTRAINT noi_dung_ke_fk FOREIGN KEY (don_vi_id, ke_id) REFERENCES ke_sach (don_vi_id, id);
CREATE INDEX noi_dung_ke ON noi_dung (ke_id) WHERE ke_id IS NOT NULL;

ALTER TABLE thong_ke DROP CONSTRAINT thong_ke_loai_check;
ALTER TABLE thong_ke ADD CONSTRAINT thong_ke_loai_check CHECK (loai IN (
  'co_nguoi_den', 'dung_lai', 'luot_cham', 'xem_noi_dung', 'xem_diem', 'xem_san_pham', 'quet_qr', 'mo_trang', 'nghe_doc', 'luu_mang_ve',
  'lat_trang'));
