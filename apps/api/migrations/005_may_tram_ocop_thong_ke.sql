-- Đợt 3 và 5: chủ thể OCOP gửi đề nghị cập nhật, tuyến tham quan, màn hình tại ấp (máy trạm),
-- lệnh từ xa, lịch phát, giao diện theo ấp, thống kê.
-- Mọi bảng mới theo khuôn của migration 003: don_vi_id mặc định app_don_vi(), RLS FORCE,
-- chính sách don_vi (đọc/ghi dòng của mình) và nsx_doc (nhà sản xuất chỉ đọc), khóa ngoại kèm đơn vị.

ALTER TABLE san_pham ADD CONSTRAINT san_pham_dv_id UNIQUE (don_vi_id, id);

-- Chủ thể OCOP (vai trò chu_the_ocop) được gắn với điểm, sản phẩm của mình; quản trị xã gắn.
ALTER TABLE diem     ADD COLUMN chu_so_huu text;
ALTER TABLE san_pham ADD COLUMN chu_so_huu text;
ALTER TABLE diem     ADD CONSTRAINT diem_chu_fk FOREIGN KEY (don_vi_id, chu_so_huu) REFERENCES nguoi_dung (don_vi_id, id);
ALTER TABLE san_pham ADD CONSTRAINT san_pham_chu_fk FOREIGN KEY (don_vi_id, chu_so_huu) REFERENCES nguoi_dung (don_vi_id, id);

-- Giao diện riêng của từng ấp (null = theo xã).
ALTER TABLE ap ADD COLUMN giao_dien text CHECK (giao_dien IN ('O', 'A', 'B', 'C'));

CREATE TABLE de_nghi_cap_nhat (
  id           bigserial PRIMARY KEY,
  don_vi_id    int NOT NULL DEFAULT app_don_vi() REFERENCES don_vi(id),
  doi_tuong    text NOT NULL CHECK (doi_tuong IN ('diem', 'san_pham')),
  diem_id      bigint,
  san_pham_id  bigint,
  du_lieu_moi  jsonb NOT NULL,
  ghi_chu      text NOT NULL DEFAULT '' CHECK (length(ghi_chu) <= 1000),
  nguoi_gui    text NOT NULL,
  trang_thai   text NOT NULL DEFAULT 'cho_duyet' CHECK (trang_thai IN ('cho_duyet', 'da_ap_dung', 'tu_choi', 'huy')),
  ly_do        text,
  nguoi_xu_ly  text,
  ngay_xu_ly   timestamptz,
  ngay_tao     timestamptz NOT NULL DEFAULT now(),
  CHECK ((doi_tuong = 'diem') = (diem_id IS NOT NULL) AND (doi_tuong = 'san_pham') = (san_pham_id IS NOT NULL)),
  FOREIGN KEY (don_vi_id, diem_id) REFERENCES diem (don_vi_id, id) ON DELETE CASCADE,
  FOREIGN KEY (don_vi_id, san_pham_id) REFERENCES san_pham (don_vi_id, id) ON DELETE CASCADE,
  FOREIGN KEY (don_vi_id, nguoi_gui) REFERENCES nguoi_dung (don_vi_id, id),
  FOREIGN KEY (don_vi_id, nguoi_xu_ly) REFERENCES nguoi_dung (don_vi_id, id)
);
CREATE INDEX de_nghi_cho ON de_nghi_cap_nhat (don_vi_id, trang_thai, ngay_tao);
-- Mỗi đối tượng chỉ một đề nghị đang chờ.
CREATE UNIQUE INDEX de_nghi_mot_cho ON de_nghi_cap_nhat (don_vi_id, doi_tuong, coalesce(diem_id, san_pham_id)) WHERE trang_thai = 'cho_duyet';

CREATE TABLE tuyen (
  id          bigserial PRIMARY KEY,
  don_vi_id   int NOT NULL DEFAULT app_don_vi() REFERENCES don_vi(id),
  ten         text NOT NULL CHECK (length(ten) BETWEEN 3 AND 200),
  mo_ta       text NOT NULL DEFAULT '' CHECK (length(mo_ta) <= 5000),
  ap_id       int,
  ds_diem     bigint[] NOT NULL DEFAULT '{}' CHECK (cardinality(ds_diem) <= 30),
  thoi_luong  text NOT NULL DEFAULT '' CHECK (length(thoi_luong) <= 100),
  cong_khai   boolean NOT NULL DEFAULT false,
  thu_tu      int NOT NULL DEFAULT 0,
  ngay_sua    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (don_vi_id, ap_id) REFERENCES ap (don_vi_id, id)
);

-- Màn hình tại ấp. Khóa thiết bị chỉ lưu băm SHA-256; mã kích hoạt dùng một lần, có hạn.
CREATE TABLE man_hinh (
  id                bigserial PRIMARY KEY,
  don_vi_id         int NOT NULL DEFAULT app_don_vi() REFERENCES don_vi(id),
  ap_id             int,
  ten               text NOT NULL CHECK (length(ten) BETWEEN 2 AND 120),
  ma_kich_hoat_bam  text,
  han_kich_hoat     timestamptz,
  khoa_bam          text UNIQUE,
  trang_thai        text NOT NULL DEFAULT 'cho_kich_hoat' CHECK (trang_thai IN ('cho_kich_hoat', 'hoat_dong', 'vo_hieu')),
  cau_hinh          jsonb NOT NULL DEFAULT '{}'::jsonb,
  thiet_bi          jsonb NOT NULL DEFAULT '{}'::jsonb,   -- model, Android, phiên bản ứng dụng
  tinh_trang        jsonb NOT NULL DEFAULT '{}'::jsonb,   -- lần báo gần nhất: dung lượng, cảm biến, màn hình bật/tắt
  lan_bao_cuoi      timestamptz,
  lan_dong_bo_cuoi  timestamptz,
  ngay_tao          timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (don_vi_id, ap_id) REFERENCES ap (don_vi_id, id),
  UNIQUE (don_vi_id, id)
);

CREATE TABLE lenh_man_hinh (
  id           bigserial PRIMARY KEY,
  don_vi_id    int NOT NULL DEFAULT app_don_vi() REFERENCES don_vi(id),
  man_hinh_id  bigint NOT NULL,
  lenh         text NOT NULL CHECK (lenh IN ('tat_man_hinh', 'bat_man_hinh', 'khoi_dong_lai', 'dong_bo_ngay', 'cap_nhat_ung_dung', 'tai_lai_giao_dien')),
  tham_so      jsonb NOT NULL DEFAULT '{}'::jsonb,
  trang_thai   text NOT NULL DEFAULT 'cho' CHECK (trang_thai IN ('cho', 'da_nhan', 'xong', 'loi', 'het_han')),
  ghi_chu      text,
  nguoi_tao    text NOT NULL,
  ngay_tao     timestamptz NOT NULL DEFAULT now(),
  ngay_nhan    timestamptz,
  ngay_xong    timestamptz,
  FOREIGN KEY (don_vi_id, man_hinh_id) REFERENCES man_hinh (don_vi_id, id) ON DELETE CASCADE,
  FOREIGN KEY (don_vi_id, nguoi_tao) REFERENCES nguoi_dung (don_vi_id, id)
);
CREATE INDEX lenh_cho ON lenh_man_hinh (man_hinh_id, trang_thai);

-- Lịch phát: trong khung giờ/ngày, màn hình ưu tiên các nội dung đã chọn.
CREATE TABLE lich_phat (
  id               bigserial PRIMARY KEY,
  don_vi_id        int NOT NULL DEFAULT app_don_vi() REFERENCES don_vi(id),
  ap_id            int,                          -- null = mọi ấp
  ten              text NOT NULL CHECK (length(ten) BETWEEN 3 AND 200),
  tu_ngay          date,
  den_ngay         date,
  gio_bat_dau      time NOT NULL DEFAULT '00:00',
  gio_ket_thuc     time NOT NULL DEFAULT '23:59',
  ngay_trong_tuan  int[] NOT NULL DEFAULT '{1,2,3,4,5,6,7}',   -- 1 = thứ Hai … 7 = Chủ nhật
  noi_dung_ids     bigint[] NOT NULL DEFAULT '{}' CHECK (cardinality(noi_dung_ids) BETWEEN 1 AND 50),
  che_do           text NOT NULL DEFAULT 'xen_ke' CHECK (che_do IN ('xen_ke', 'chi_phat')),
  uu_tien          int NOT NULL DEFAULT 0 CHECK (uu_tien BETWEEN 0 AND 100),
  bat              boolean NOT NULL DEFAULT true,
  nguoi_tao        text NOT NULL,
  ngay_sua         timestamptz NOT NULL DEFAULT now(),
  CHECK (den_ngay IS NULL OR tu_ngay IS NULL OR den_ngay >= tu_ngay),
  CHECK (gio_ket_thuc > gio_bat_dau),
  CHECK (ngay_trong_tuan <@ '{1,2,3,4,5,6,7}'::int[] AND cardinality(ngay_trong_tuan) >= 1),
  FOREIGN KEY (don_vi_id, ap_id) REFERENCES ap (don_vi_id, id),
  FOREIGN KEY (don_vi_id, nguoi_tao) REFERENCES nguoi_dung (don_vi_id, id)
);

-- Thống kê gộp theo ngày (không lưu dữ liệu cá nhân, không lưu từng lượt).
CREATE TABLE thong_ke (
  don_vi_id     int NOT NULL DEFAULT app_don_vi() REFERENCES don_vi(id),
  ngay          date NOT NULL,
  ap_id         int NOT NULL DEFAULT 0,          -- 0 = không gắn ấp
  nguon         text NOT NULL CHECK (nguon IN ('man_hinh', 'dien_thoai')),
  loai          text NOT NULL CHECK (loai IN ('co_nguoi_den', 'luot_cham', 'xem_noi_dung', 'xem_diem', 'xem_san_pham', 'quet_qr', 'mo_trang', 'nghe_doc')),
  doi_tuong_id  bigint NOT NULL DEFAULT 0,
  so_luong      int NOT NULL DEFAULT 0 CHECK (so_luong >= 0),
  PRIMARY KEY (don_vi_id, ngay, ap_id, nguon, loai, doi_tuong_id)
);

DO $$
DECLARE b text;
BEGIN
  FOREACH b IN ARRAY ARRAY['de_nghi_cap_nhat', 'tuyen', 'man_hinh', 'lenh_man_hinh', 'lich_phat', 'thong_ke'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', b);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', b);
    EXECUTE format('CREATE POLICY don_vi ON %I USING (don_vi_id = app_don_vi()) WITH CHECK (don_vi_id = app_don_vi())', b);
    EXECUTE format($p$CREATE POLICY nsx_doc ON %I FOR SELECT USING (current_setting('app.nsx', true) = 'nsx')$p$, b);
  END LOOP;
END $$;

-- Quản trị xã đổi giao diện mặc định của đơn vị mình (bảng don_vi chỉ cho xã đọc).
CREATE FUNCTION dat_giao_dien_don_vi(p_giao_dien text) RETURNS void
  LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  UPDATE don_vi SET giao_dien = p_giao_dien, ngay_sua = now() WHERE id = app_don_vi() AND app_don_vi() IS NOT NULL
$$;
