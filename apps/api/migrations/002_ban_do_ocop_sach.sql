-- Hồ sơ ấp, sách lật trang, điểm trên bản đồ, sản phẩm OCOP; đánh dấu dữ liệu mẫu.
CREATE EXTENSION IF NOT EXISTS postgis;

ALTER TABLE ap
  ADD COLUMN gioi_thieu      text NOT NULL DEFAULT '' CHECK (length(gioi_thieu) <= 20000),
  ADD COLUMN so_ho           int CHECK (so_ho >= 0),
  ADD COLUMN so_dan          int CHECK (so_dan >= 0),
  ADD COLUMN dia_chi_nvh     text NOT NULL DEFAULT '',
  ADD COLUMN vi_do           numeric(9, 6) CHECK (vi_do BETWEEN -90 AND 90),
  ADD COLUMN kinh_do         numeric(9, 6) CHECK (kinh_do BETWEEN -180 AND 180),
  ADD COLUMN anh_bia         text,
  ADD COLUMN du_lieu_mau     boolean NOT NULL DEFAULT false,
  ADD COLUMN vi_tri geometry(Point, 4326)
    GENERATED ALWAYS AS (CASE WHEN vi_do IS NULL OR kinh_do IS NULL THEN NULL
      ELSE ST_SetSRID(ST_MakePoint(kinh_do::float8, vi_do::float8), 4326) END) STORED;

ALTER TABLE noi_dung
  ADD COLUMN anh_bia     text,
  ADD COLUMN nguon       text NOT NULL DEFAULT '' CHECK (length(nguon) <= 2000),
  ADD COLUMN du_lieu_mau boolean NOT NULL DEFAULT false;

-- Trang của sách điện tử dạng lật trang (noi_dung.loai = 'sach').
CREATE TABLE sach_trang (
  noi_dung_id bigint NOT NULL REFERENCES noi_dung(id) ON DELETE CASCADE,
  so_trang    int    NOT NULL CHECK (so_trang BETWEEN 1 AND 500),
  tieu_de     text   NOT NULL DEFAULT '' CHECK (length(tieu_de) <= 200),
  noi_dung    text   NOT NULL DEFAULT '' CHECK (length(noi_dung) <= 5000),
  anh         text,
  chu_thich   text   NOT NULL DEFAULT '' CHECK (length(chu_thich) <= 300),
  PRIMARY KEY (noi_dung_id, so_trang)
);

CREATE TYPE loai_diem AS ENUM ('di_tich', 'diem_van_hoa', 'nha_van_hoa', 'du_lich', 'co_so_ocop', 'cho_dich_vu', 'co_quan');

CREATE TABLE diem (
  id                bigserial PRIMARY KEY,
  loai              loai_diem NOT NULL,
  ten               text NOT NULL CHECK (length(ten) BETWEEN 3 AND 200),
  mo_ta             text NOT NULL DEFAULT '' CHECK (length(mo_ta) <= 20000),
  ap_id             int REFERENCES ap(id),
  dia_chi           text NOT NULL DEFAULT '' CHECK (length(dia_chi) <= 300),
  vi_do             numeric(9, 6) NOT NULL CHECK (vi_do BETWEEN -90 AND 90),
  kinh_do           numeric(9, 6) NOT NULL CHECK (kinh_do BETWEEN -180 AND 180),
  vi_tri            geometry(Point, 4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(kinh_do::float8, vi_do::float8), 4326)) STORED,
  gio_mo_cua        text NOT NULL DEFAULT '' CHECK (length(gio_mo_cua) <= 200),
  lien_he           text NOT NULL DEFAULT '' CHECK (length(lien_he) <= 300),
  cong_khai_lien_he boolean NOT NULL DEFAULT false,   -- chỉ công khai khi chủ cơ sở đồng ý
  anh_bia           text,
  nguon             text NOT NULL DEFAULT '' CHECK (length(nguon) <= 2000),
  du_lieu_mau       boolean NOT NULL DEFAULT false,
  trang_thai        trang_thai_noi_dung NOT NULL DEFAULT 'nhap',
  ly_do             text,
  nguoi_gui         text NOT NULL REFERENCES nguoi_dung(id),
  nguoi_sua_cuoi    text REFERENCES nguoi_dung(id),
  nguoi_duyet       text REFERENCES nguoi_dung(id),
  ngay_duyet        timestamptz,
  ngay_tao          timestamptz NOT NULL DEFAULT now(),
  ngay_sua          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX diem_vi_tri ON diem USING gist (vi_tri);
CREATE INDEX diem_cong_khai ON diem (ap_id, loai) WHERE trang_thai = 'da_duyet';

CREATE TABLE san_pham (
  id                bigserial PRIMARY KEY,
  ten               text NOT NULL CHECK (length(ten) BETWEEN 3 AND 200),
  chu_the           text NOT NULL CHECK (length(chu_the) BETWEEN 2 AND 200),
  ap_id             int REFERENCES ap(id),
  diem_id           bigint REFERENCES diem(id) ON DELETE SET NULL,  -- nơi bán / cơ sở sản xuất
  hang_sao          smallint CHECK (hang_sao BETWEEN 3 AND 5),       -- null = chưa xếp hạng OCOP
  nam_cong_nhan     smallint CHECK (nam_cong_nhan BETWEEN 2018 AND 2100),
  mua_vu            text NOT NULL DEFAULT '' CHECK (length(mua_vu) <= 200),
  mo_ta             text NOT NULL DEFAULT '' CHECK (length(mo_ta) <= 20000),
  gia_tham_khao     text NOT NULL DEFAULT '' CHECK (length(gia_tham_khao) <= 100),
  lien_he           text NOT NULL DEFAULT '' CHECK (length(lien_he) <= 300),
  cong_khai_lien_he boolean NOT NULL DEFAULT false,
  anh_bia           text,
  nguon             text NOT NULL DEFAULT '' CHECK (length(nguon) <= 2000),
  du_lieu_mau       boolean NOT NULL DEFAULT false,
  trang_thai        trang_thai_noi_dung NOT NULL DEFAULT 'nhap',
  ly_do             text,
  nguoi_gui         text NOT NULL REFERENCES nguoi_dung(id),
  nguoi_sua_cuoi    text REFERENCES nguoi_dung(id),
  nguoi_duyet       text REFERENCES nguoi_dung(id),
  ngay_duyet        timestamptz,
  ngay_tao          timestamptz NOT NULL DEFAULT now(),
  ngay_sua          timestamptz NOT NULL DEFAULT now(),
  CHECK (hang_sao IS NULL OR nam_cong_nhan IS NOT NULL)
);
CREATE INDEX san_pham_cong_khai ON san_pham (ap_id) WHERE trang_thai = 'da_duyet';
