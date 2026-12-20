-- Đợt 1c: nhiều đơn vị (xã, phường) trên một hệ thống.
-- Mỗi bảng nghiệp vụ mang don_vi_id; chính sách bảo mật mức dòng (RLS) chỉ mở dòng của đơn vị
-- đang phục vụ (biến phiên app.don_vi do API đặt theo tên miền). Tài khoản CSDL của API không được
-- là superuser hoặc có BYPASSRLS, nếu không RLS bị bỏ qua (API kiểm tra khi khởi động).
-- Lưu ý cho migration sau: các bảng nghiệp vụ dùng FORCE ROW LEVEL SECURITY nên kể cả chủ sở hữu bảng
-- cũng chỉ thấy dòng của đơn vị đặt trong app.don_vi. Migration cần UPDATE/DELETE dữ liệu phải
-- tạm "ALTER TABLE … NO FORCE ROW LEVEL SECURITY" trong chính giao dịch đó rồi bật lại.

CREATE TABLE don_vi (
  id                 serial PRIMARY KEY,
  ma                 text NOT NULL UNIQUE CHECK (ma ~ '^[a-z][a-z0-9-]{1,38}[a-z0-9]$' AND ma NOT IN ('quantri', 'auth', 's3', 'www', 'api')),
  ten                text NOT NULL CHECK (length(ten) BETWEEN 2 AND 120),          -- "Xã Châu Thành"
  loai               text NOT NULL DEFAULT 'xa' CHECK (loai IN ('xa', 'phuong', 'dac_khu')),
  tinh               text NOT NULL DEFAULT '' CHECK (length(tinh) <= 120),
  co_quan_chu_quan   text NOT NULL DEFAULT '' CHECK (length(co_quan_chu_quan) <= 200),
  ten_goi_co_so      text NOT NULL DEFAULT 'ấp' CHECK (length(ten_goi_co_so) BETWEEN 2 AND 30), -- ấp, khu vực, khóm, thôn…
  realm              text NOT NULL UNIQUE CHECK (realm ~ '^[a-z0-9-]{2,60}$'),
  ten_mien_rieng     text[] NOT NULL DEFAULT '{}',
  giao_dien          text NOT NULL DEFAULT 'A' CHECK (giao_dien IN ('O', 'A', 'B', 'C')),
  logo               text,
  phan_he            jsonb NOT NULL DEFAULT '{"van_hoa_so": true, "ban_do_ocop": true, "nhan_biet_nguoi_den": true, "ai_ho_tro": false}',
  han_muc            jsonb NOT NULL DEFAULT '{"dung_luong_gb": 50, "so_man_hinh": 20, "ai_luot_thang": 0}',
  trang_thai         text NOT NULL DEFAULT 'dang_dung' CHECK (trang_thai IN ('dang_dung', 'chay_thu', 'chinh_thuc', 'tam_dung')),
  ngay_het_bao_hanh  date,
  ghi_chu            text NOT NULL DEFAULT '' CHECK (length(ghi_chu) <= 2000),
  ngay_tao           timestamptz NOT NULL DEFAULT now(),
  ngay_sua           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX don_vi_ten_mien ON don_vi USING gin (ten_mien_rieng);

-- Hệ thống đã có dữ liệu (máy phát triển của Châu Thành) thì dữ liệu đó thuộc đơn vị đầu tiên, realm cũ "apvhs".
INSERT INTO don_vi (ma, ten, loai, tinh, ten_goi_co_so, realm, trang_thai)
SELECT 'chau-thanh', 'Xã Châu Thành', 'xa', 'Thành phố Cần Thơ', 'ấp', 'apvhs', 'chay_thu'
WHERE EXISTS (SELECT 1 FROM ap) OR EXISTS (SELECT 1 FROM nguoi_dung) OR EXISTS (SELECT 1 FROM nhat_ky)
   OR EXISTS (SELECT 1 FROM tep) OR EXISTS (SELECT 1 FROM noi_dung) OR EXISTS (SELECT 1 FROM diem) OR EXISTS (SELECT 1 FROM san_pham);

CREATE FUNCTION app_don_vi() RETURNS int LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('app.don_vi', true), '')::int $$;

ALTER TABLE nhat_ky DISABLE TRIGGER nhat_ky_khoa;

-- Thêm cột, gán dữ liệu cũ cho đơn vị đầu tiên, rồi để mặc định lấy từ biến phiên.
DO $$
DECLARE b text; dv int := (SELECT min(id) FROM don_vi);
BEGIN
  FOREACH b IN ARRAY ARRAY['ap', 'nguoi_dung', 'noi_dung', 'tep', 'nhat_ky', 'sach_trang', 'diem', 'san_pham'] LOOP
    EXECUTE format('ALTER TABLE %I ADD COLUMN don_vi_id int REFERENCES don_vi(id)', b);
    EXECUTE format('UPDATE %I SET don_vi_id = %s', b, coalesce(dv::text, 'NULL'));
    EXECUTE format('ALTER TABLE %I ALTER COLUMN don_vi_id SET DEFAULT app_don_vi(), ALTER COLUMN don_vi_id SET NOT NULL', b);
    EXECUTE format('CREATE INDEX %I ON %I (don_vi_id)', b || '_don_vi', b);
  END LOOP;
END $$;
ALTER TABLE nhat_ky ENABLE TRIGGER nhat_ky_khoa;

-- Mã ấp chỉ duy nhất trong một đơn vị.
ALTER TABLE ap DROP CONSTRAINT ap_ma_key;
ALTER TABLE ap ADD CONSTRAINT ap_ma_key UNIQUE (don_vi_id, ma);

-- Khóa ngoại kèm đơn vị: kiểm tra khóa ngoại của PostgreSQL bỏ qua RLS, nên phải buộc
-- bản ghi tham chiếu cùng đơn vị ngay trong khóa (không trỏ được sang ấp, điểm, nội dung của xã khác).
ALTER TABLE ap       ADD CONSTRAINT ap_dv_id UNIQUE (don_vi_id, id);
ALTER TABLE noi_dung ADD CONSTRAINT noi_dung_dv_id UNIQUE (don_vi_id, id);
ALTER TABLE diem     ADD CONSTRAINT diem_dv_id UNIQUE (don_vi_id, id);

-- Tài khoản thuộc đơn vị: khóa chính (đơn vị, sub); người gửi/sửa/duyệt phải cùng đơn vị với bản ghi.
DO $$
DECLARE b text; k text;
BEGIN
  FOREACH b IN ARRAY ARRAY['noi_dung', 'diem', 'san_pham'] LOOP
    FOREACH k IN ARRAY ARRAY['nguoi_gui', 'nguoi_sua_cuoi', 'nguoi_duyet'] LOOP
      EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', b, b || '_' || k || '_fkey');
    END LOOP;
  END LOOP;
END $$;
ALTER TABLE nguoi_dung DROP CONSTRAINT nguoi_dung_pkey, ADD PRIMARY KEY (don_vi_id, id);
DO $$
DECLARE b text; k text;
BEGIN
  FOREACH b IN ARRAY ARRAY['noi_dung', 'diem', 'san_pham'] LOOP
    FOREACH k IN ARRAY ARRAY['nguoi_gui', 'nguoi_sua_cuoi', 'nguoi_duyet'] LOOP
      EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (don_vi_id, %I) REFERENCES nguoi_dung (don_vi_id, id)', b, b || '_' || k || '_fk', k);
    END LOOP;
  END LOOP;
END $$;

ALTER TABLE nguoi_dung DROP CONSTRAINT nguoi_dung_ap_id_fkey,
  ADD CONSTRAINT nguoi_dung_ap_fk FOREIGN KEY (don_vi_id, ap_id) REFERENCES ap (don_vi_id, id);
ALTER TABLE noi_dung DROP CONSTRAINT noi_dung_ap_id_fkey,
  ADD CONSTRAINT noi_dung_ap_fk FOREIGN KEY (don_vi_id, ap_id) REFERENCES ap (don_vi_id, id);
ALTER TABLE diem DROP CONSTRAINT diem_ap_id_fkey,
  ADD CONSTRAINT diem_ap_fk FOREIGN KEY (don_vi_id, ap_id) REFERENCES ap (don_vi_id, id);
ALTER TABLE san_pham DROP CONSTRAINT san_pham_ap_id_fkey,
  ADD CONSTRAINT san_pham_ap_fk FOREIGN KEY (don_vi_id, ap_id) REFERENCES ap (don_vi_id, id);
ALTER TABLE san_pham DROP CONSTRAINT san_pham_diem_id_fkey,
  ADD CONSTRAINT san_pham_diem_fk FOREIGN KEY (don_vi_id, diem_id) REFERENCES diem (don_vi_id, id) ON DELETE SET NULL (diem_id);
ALTER TABLE tep DROP CONSTRAINT tep_noi_dung_id_fkey,
  ADD CONSTRAINT tep_noi_dung_fk FOREIGN KEY (don_vi_id, noi_dung_id) REFERENCES noi_dung (don_vi_id, id) ON DELETE CASCADE;
ALTER TABLE sach_trang DROP CONSTRAINT sach_trang_noi_dung_id_fkey,
  ADD CONSTRAINT sach_trang_noi_dung_fk FOREIGN KEY (don_vi_id, noi_dung_id) REFERENCES noi_dung (don_vi_id, id) ON DELETE CASCADE;

-- RLS: đơn vị chỉ thấy và chỉ ghi được dòng của mình. Nhà sản xuất (app.nsx = 'nsx') chỉ được ĐỌC
-- để đếm số liệu tổng hợp; các tuyến nhà sản xuất không trả nội dung của xã.
DO $$
DECLARE b text;
BEGIN
  FOREACH b IN ARRAY ARRAY['ap', 'nguoi_dung', 'noi_dung', 'tep', 'nhat_ky', 'sach_trang', 'diem', 'san_pham'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', b);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', b);
    EXECUTE format('CREATE POLICY don_vi ON %I USING (don_vi_id = app_don_vi()) WITH CHECK (don_vi_id = app_don_vi())', b);
    EXECUTE format($p$CREATE POLICY nsx_doc ON %I FOR SELECT USING (current_setting('app.nsx', true) = 'nsx')$p$, b);
  END LOOP;
END $$;

-- Nhật ký của nhà sản xuất (tạo, cấu hình, tạm dừng đơn vị): chỉ thêm, không sửa, không xóa.
CREATE TABLE nhat_ky_nsx (
  id          bigserial PRIMARY KEY,
  thoi_diem   timestamptz NOT NULL DEFAULT now(),
  nguoi       text NOT NULL,
  nguoi_ten   text NOT NULL DEFAULT '',
  hanh_dong   text NOT NULL,
  don_vi_id   int REFERENCES don_vi(id),
  truoc       jsonb,
  sau         jsonb
);
CREATE INDEX nhat_ky_nsx_thoi_diem ON nhat_ky_nsx (thoi_diem DESC);
CREATE TRIGGER nhat_ky_nsx_khoa BEFORE UPDATE OR DELETE ON nhat_ky_nsx
  FOR EACH ROW EXECUTE FUNCTION nhat_ky_chi_them();

-- Bảng cấu hình đơn vị và nhật ký nhà sản xuất: tài khoản API chỉ ghi được ở chế độ nhà sản xuất;
-- một đơn vị chỉ đọc được dòng của chính mình (phòng khi tuyến của xã có lỗi, không sửa được realm,
-- tên miền của xã khác). Không FORCE: chủ sở hữu bảng (migration, hàm nhận diện bên dưới) không bị chặn.
ALTER TABLE don_vi ENABLE ROW LEVEL SECURITY;
CREATE POLICY cua_minh ON don_vi FOR SELECT USING (id = app_don_vi());
CREATE POLICY nha_san_xuat ON don_vi USING (current_setting('app.nsx', true) = 'nsx') WITH CHECK (current_setting('app.nsx', true) = 'nsx');
ALTER TABLE nhat_ky_nsx ENABLE ROW LEVEL SECURITY;
CREATE POLICY nha_san_xuat ON nhat_ky_nsx USING (current_setting('app.nsx', true) = 'nsx') WITH CHECK (current_setting('app.nsx', true) = 'nsx');

-- Nhận đơn vị theo tên miền trước khi biết đơn vị nào: hàm chạy với quyền chủ sở hữu, chỉ trả đúng một dòng khớp.
CREATE FUNCTION nhan_dien_don_vi(p_ma text, p_ten_mien text) RETURNS SETOF don_vi
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT * FROM don_vi
  WHERE (p_ma IS NOT NULL AND ma = p_ma) OR (p_ma IS NULL AND p_ten_mien IS NOT NULL AND p_ten_mien = ANY (ten_mien_rieng))
  ORDER BY id LIMIT 1
$$;
