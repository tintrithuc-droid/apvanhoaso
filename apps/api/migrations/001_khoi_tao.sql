-- Đợt 1: ấp, người dùng, nội dung, tệp, nhật ký.
-- Bảng có dữ liệu không gian (điểm, tuyến) thêm ở đợt 3 cùng PostGIS.

CREATE TABLE ap (
  id        serial PRIMARY KEY,
  ma        text NOT NULL UNIQUE CHECK (ma ~ '^[a-z0-9-]{2,40}$'),
  ten       text NOT NULL CHECK (length(ten) BETWEEN 2 AND 120),
  thu_tu    int  NOT NULL DEFAULT 0
);

CREATE TABLE nguoi_dung (
  id          text PRIMARY KEY,               -- sub của Keycloak
  ho_ten      text NOT NULL DEFAULT '',
  vai_tro     text[] NOT NULL DEFAULT '{}',
  ap_id       int REFERENCES ap(id),          -- null = cấp xã
  lan_cuoi    timestamptz NOT NULL DEFAULT now()
);

CREATE TYPE trang_thai_noi_dung AS ENUM ('nhap', 'cho_duyet', 'da_duyet', 'tra_lai', 'go');
CREATE TYPE loai_noi_dung AS ENUM ('tin', 'lich_su', 'sach', 'anh', 'video');

CREATE TABLE noi_dung (
  id             bigserial PRIMARY KEY,
  loai           loai_noi_dung NOT NULL,
  tieu_de        text NOT NULL CHECK (length(tieu_de) BETWEEN 3 AND 200),
  tom_tat        text NOT NULL DEFAULT '' CHECK (length(tom_tat) <= 500),
  than_bai       text NOT NULL DEFAULT '' CHECK (length(than_bai) <= 100000),
  ap_id          int REFERENCES ap(id),       -- null = toàn xã
  trang_thai     trang_thai_noi_dung NOT NULL DEFAULT 'nhap',
  ly_do          text,                        -- lý do trả lại / gỡ
  nguoi_gui      text NOT NULL REFERENCES nguoi_dung(id),
  nguoi_sua_cuoi text REFERENCES nguoi_dung(id), -- để chặn người đã sửa tự duyệt
  nguoi_duyet    text REFERENCES nguoi_dung(id),
  ngay_duyet     timestamptz,
  lich_dang      timestamptz,
  lich_go        timestamptz,
  ngon_ngu       text NOT NULL DEFAULT 'vi',
  ai_ho_tro      boolean NOT NULL DEFAULT false,
  ngay_tao       timestamptz NOT NULL DEFAULT now(),
  ngay_sua       timestamptz NOT NULL DEFAULT now(),
  CHECK (lich_go IS NULL OR lich_dang IS NULL OR lich_go > lich_dang)
);
CREATE INDEX noi_dung_cong_khai ON noi_dung (ap_id, loai, ngay_duyet DESC) WHERE trang_thai = 'da_duyet';
CREATE INDEX noi_dung_trang_thai ON noi_dung (trang_thai, ngay_sua DESC);

CREATE TABLE tep (
  id            bigserial PRIMARY KEY,
  noi_dung_id   bigint REFERENCES noi_dung(id) ON DELETE CASCADE,
  s3_key        text NOT NULL UNIQUE,
  loai          text NOT NULL,                -- kiểu MIME đã kiểm tra theo magic bytes
  kich_co       bigint NOT NULL CHECK (kich_co > 0),
  cac_phien_ban jsonb NOT NULL DEFAULT '{}'::jsonb,
  ngay_tao      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE nhat_ky (
  id          bigserial PRIMARY KEY,
  thoi_diem   timestamptz NOT NULL DEFAULT now(),
  nguoi       text NOT NULL,
  hanh_dong   text NOT NULL,
  doi_tuong   text NOT NULL,                  -- ví dụ noi_dung:12
  truoc       jsonb,
  sau         jsonb
);
CREATE INDEX nhat_ky_doi_tuong ON nhat_ky (doi_tuong, thoi_diem DESC);

-- Nhật ký chỉ được thêm, không sửa, không xóa.
CREATE FUNCTION nhat_ky_chi_them() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'nhat_ky chỉ được thêm'; END $$;
CREATE TRIGGER nhat_ky_khoa BEFORE UPDATE OR DELETE ON nhat_ky
  FOR EACH ROW EXECUTE FUNCTION nhat_ky_chi_them();
