-- Ảnh tải lên (ảnh bìa bài viết, điểm, sản phẩm, ấp, ảnh trang sách).
-- Bảng tep có từ bản đầu (dự kiến lưu ở kho đối tượng S3). Nay cho phép lưu nội dung ngay trong CSDL:
-- mỗi xã phường tách bằng RLS như mọi bảng khác (bật ở 003) và được sao lưu cùng dữ liệu.
-- Ảnh đã được trang quản trị thu nhỏ (cạnh dài tối đa 1920 px) trước khi tải nên dung lượng nhỏ.
-- Video, tệp lớn về sau vẫn dùng s3_key (kho đối tượng). Một dòng phải có nội dung hoặc khóa S3.
-- Tên là băm SHA-256 của nội dung: cùng một ảnh tải hai lần chỉ lưu một bản; đường dẫn không đoán được.
ALTER TABLE tep
  ALTER COLUMN s3_key DROP NOT NULL,
  ADD COLUMN ten text CHECK (ten ~ '^[a-f0-9]{32}\.(jpg|png|webp)$'),
  ADD COLUMN du_lieu bytea,
  ADD COLUMN nguoi_tai text,
  ADD CONSTRAINT tep_co_noi_dung CHECK (du_lieu IS NOT NULL OR s3_key IS NOT NULL),
  ADD CONSTRAINT tep_anh_hop_le CHECK (du_lieu IS NULL OR (ten IS NOT NULL AND loai IN ('image/jpeg', 'image/png', 'image/webp') AND kich_co <= 5242880));
CREATE UNIQUE INDEX tep_ten ON tep (don_vi_id, ten) WHERE ten IS NOT NULL;
