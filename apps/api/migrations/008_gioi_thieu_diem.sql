-- Giới thiệu đầy đủ một điểm trên bản đồ và phần "đường vào" cho chỉ đường.
-- Mọi cột mới có giá trị mặc định: điểm cũ giữ nguyên, ô để trống thì trang công khai không hiện.
--   ds_anh        ảnh thêm ngoài ảnh bìa (tối đa 9, tổng 10 ảnh): [{"anh": "/api/v1/tep/…", "chu_thich": "…", "tac_gia": "…"}]
--   noi_bat       điểm nổi bật, mỗi dòng một ý
--   phi_tham_quan, gui_xe   thông tin nhanh cho người đến
--   loi_xe_lan    lối đi cho xe lăn: co | mot_phan | khong | chua_ro
--   gio_theo_ngay giờ mở cửa từng ngày {"1": "07:00-11:00, 13:30-17:00", …, "7": "Nghỉ"} (1 = Thứ Hai … 7 = Chủ nhật);
--                 NULL = chỉ dùng ô gio_mo_cua (chữ tự do) như trước
--   duong_vao     đoạn cuối mà bản đồ nền chưa có (đường đất, bờ kênh, cầu nhỏ): bước cuối của chỉ đường

-- Ảnh chỉ nhận đường dẫn nội bộ do hệ thống cấp, giống ràng buộc ảnh bìa ở 007.
CREATE FUNCTION ds_anh_hop_le(d jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT jsonb_typeof(d) = 'array' AND jsonb_array_length(d) <= 9 AND NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(d) e
    WHERE jsonb_typeof(e) <> 'object'
       OR jsonb_typeof(e -> 'anh') IS DISTINCT FROM 'string'
       OR (e ->> 'anh') !~ '^/api/v1/(anh-mau|tep)/[a-z0-9][a-z0-9._-]{0,120}$'
       OR length(coalesce(e ->> 'chu_thich', '')) > 300
       OR length(coalesce(e ->> 'tac_gia', '')) > 200
       OR EXISTS (SELECT 1 FROM jsonb_object_keys(e) k WHERE k NOT IN ('anh', 'chu_thich', 'tac_gia')))
$$;

CREATE FUNCTION gio_theo_ngay_hop_le(g jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT g IS NULL OR (jsonb_typeof(g) = 'object' AND NOT EXISTS (
    SELECT 1 FROM jsonb_each(g) e
    WHERE e.key NOT IN ('1', '2', '3', '4', '5', '6', '7') OR jsonb_typeof(e.value) <> 'string' OR length(e.value #>> '{}') > 100))
$$;

ALTER TABLE diem
  ADD COLUMN ds_anh        jsonb NOT NULL DEFAULT '[]' CONSTRAINT diem_ds_anh_hop_le CHECK (ds_anh_hop_le(ds_anh)),
  ADD COLUMN noi_bat       text  NOT NULL DEFAULT '' CHECK (length(noi_bat) <= 1500),
  ADD COLUMN phi_tham_quan text  NOT NULL DEFAULT '' CHECK (length(phi_tham_quan) <= 200),
  ADD COLUMN gui_xe        text  NOT NULL DEFAULT '' CHECK (length(gui_xe) <= 200),
  ADD COLUMN loi_xe_lan    text  NOT NULL DEFAULT 'chua_ro' CHECK (loi_xe_lan IN ('co', 'mot_phan', 'khong', 'chua_ro')),
  ADD COLUMN gio_theo_ngay jsonb CONSTRAINT diem_gio_theo_ngay_hop_le CHECK (gio_theo_ngay_hop_le(gio_theo_ngay)),
  ADD COLUMN duong_vao     text  NOT NULL DEFAULT '' CHECK (length(duong_vao) <= 1000);
