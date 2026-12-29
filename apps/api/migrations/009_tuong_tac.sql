-- Nâng cấp tương tác màn hình tại ấp và điện thoại:
--  1. Loại nội dung "su_kien" (lịch họp, tiêm chủng, chi trả, thu gom rác…) cho ô "Tuần này ở ấp":
--     thời gian bắt đầu, kết thúc, địa điểm. Mọi cột mới có giá trị mặc định NULL: nội dung cũ giữ nguyên.
--  2. Thống kê: thêm lượt "dung_lai" (người dừng lại trước màn hình, tầng Mời) và "luu_mang_ve" (bấm Lưu mang về).
--  3. Lịch phát đánh dấu khung giờ họp: màn hình chuyển chế độ đông người (không chào, không âm thanh).
--  4. Nhật ký cảm biến của chế độ thử nghiệm: thời điểm, sự kiện, tầng tương tác, khoảng cách radar báo.
--     Không có hình ảnh, không có dữ liệu cá nhân; chỉ giữ 30 ngày.

-- Giá trị mới của kiểu liệt kê chỉ dùng được sau khi giao dịch chốt, nên ràng buộc dưới đây so sánh dạng chữ.
ALTER TYPE loai_noi_dung ADD VALUE IF NOT EXISTS 'su_kien';

ALTER TABLE noi_dung
  ADD COLUMN bat_dau  timestamptz,
  ADD COLUMN ket_thuc timestamptz,
  ADD COLUMN dia_diem text NOT NULL DEFAULT '' CHECK (length(dia_diem) <= 300),
  ADD CONSTRAINT noi_dung_su_kien_co_gio CHECK (loai::text <> 'su_kien' OR bat_dau IS NOT NULL),
  ADD CONSTRAINT noi_dung_ket_thuc_sau CHECK (ket_thuc IS NULL OR bat_dau IS NULL OR ket_thuc >= bat_dau);
CREATE INDEX noi_dung_su_kien ON noi_dung (bat_dau) WHERE bat_dau IS NOT NULL AND trang_thai = 'da_duyet';

ALTER TABLE thong_ke DROP CONSTRAINT thong_ke_loai_check;
ALTER TABLE thong_ke ADD CONSTRAINT thong_ke_loai_check CHECK (loai IN (
  'co_nguoi_den', 'dung_lai', 'luot_cham', 'xem_noi_dung', 'xem_diem', 'xem_san_pham', 'quet_qr', 'mo_trang', 'nghe_doc', 'luu_mang_ve'));

ALTER TABLE lich_phat ADD COLUMN khung_hop boolean NOT NULL DEFAULT false;

CREATE TABLE nhat_ky_cam_bien (
  id            bigserial PRIMARY KEY,
  don_vi_id     int NOT NULL DEFAULT app_don_vi() REFERENCES don_vi(id),
  man_hinh_id   bigint NOT NULL,
  luc           timestamptz NOT NULL,
  su_kien       text NOT NULL CHECK (su_kien ~ '^[a-z_]{2,30}$'),
  tang          smallint NOT NULL CHECK (tang BETWEEN 0 AND 4),
  khoang_cach_m real CHECK (khoang_cach_m IS NULL OR khoang_cach_m BETWEEN 0 AND 20),
  FOREIGN KEY (don_vi_id, man_hinh_id) REFERENCES man_hinh (don_vi_id, id) ON DELETE CASCADE
);
CREATE INDEX nhat_ky_cam_bien_man_luc ON nhat_ky_cam_bien (man_hinh_id, luc DESC);
ALTER TABLE nhat_ky_cam_bien ENABLE ROW LEVEL SECURITY;
ALTER TABLE nhat_ky_cam_bien FORCE ROW LEVEL SECURITY;
CREATE POLICY don_vi ON nhat_ky_cam_bien USING (don_vi_id = app_don_vi()) WITH CHECK (don_vi_id = app_don_vi());
CREATE POLICY nsx_doc ON nhat_ky_cam_bien FOR SELECT USING (current_setting('app.nsx', true) = 'nsx');
