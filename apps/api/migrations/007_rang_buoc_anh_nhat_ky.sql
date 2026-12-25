-- Ảnh chỉ nhận đường dẫn nội bộ do hệ thống cấp (/api/v1/anh-mau/… hoặc /api/v1/tep/…), chặn ngay ở CSDL để mọi đường ghi
-- (kể cả đề nghị cập nhật của chủ thể OCOP) đều không đưa được địa chỉ ngoài lên trang công khai.
-- NOT VALID: không quét dữ liệu cũ (tránh hỏng lần cài nếu có bản ghi cũ lệch), mọi bản ghi thêm/sửa từ nay đều bị kiểm.
ALTER TABLE ap        ADD CONSTRAINT ap_anh_bia_noi_bo        CHECK (anh_bia IS NULL OR anh_bia ~ '^/api/v1/(anh-mau|tep)/[a-z0-9][a-z0-9._-]{0,120}$') NOT VALID;
ALTER TABLE noi_dung  ADD CONSTRAINT noi_dung_anh_bia_noi_bo  CHECK (anh_bia IS NULL OR anh_bia ~ '^/api/v1/(anh-mau|tep)/[a-z0-9][a-z0-9._-]{0,120}$') NOT VALID;
ALTER TABLE diem      ADD CONSTRAINT diem_anh_bia_noi_bo      CHECK (anh_bia IS NULL OR anh_bia ~ '^/api/v1/(anh-mau|tep)/[a-z0-9][a-z0-9._-]{0,120}$') NOT VALID;
ALTER TABLE san_pham  ADD CONSTRAINT san_pham_anh_bia_noi_bo  CHECK (anh_bia IS NULL OR anh_bia ~ '^/api/v1/(anh-mau|tep)/[a-z0-9][a-z0-9._-]{0,120}$') NOT VALID;
ALTER TABLE sach_trang ADD CONSTRAINT sach_trang_anh_noi_bo   CHECK (anh IS NULL OR anh ~ '^/api/v1/(anh-mau|tep)/[a-z0-9][a-z0-9._-]{0,120}$') NOT VALID;

-- Kiểm soát "bốn mắt": tra nhật ký theo đối tượng để biết người duyệt đã từng tạo/sửa đối tượng hay chưa.
CREATE INDEX IF NOT EXISTS nhat_ky_doi_tuong_id ON nhat_ky (doi_tuong, id);

-- Bảng ghi lịch sử migration chỉ tài khoản chủ được sửa: tài khoản API (nếu được cấp quyền ghi qua quyền mặc định) bị thu hồi.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT DISTINCT grantee FROM information_schema.role_table_grants
           WHERE table_schema = 'public' AND table_name = 'schema_migrations'
             AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')
             AND grantee NOT IN (current_user, 'PUBLIC')
  LOOP
    EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON schema_migrations FROM %I', r.grantee);
  END LOOP;
END $$;
