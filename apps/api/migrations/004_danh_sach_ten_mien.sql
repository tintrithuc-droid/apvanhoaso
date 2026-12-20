-- Danh sách tên nhận diện (mã đơn vị, tên miền riêng) cho bộ nhận diện theo tên miền của API.
-- Chỉ trả mã và tên miền, không trả thông tin khác của đơn vị. API nạp sẵn danh sách này nên
-- yêu cầu mang tên miền lạ (kể cả <chuỗi ngẫu nhiên>.<gốc>) bị từ chối mà không truy vấn CSDL.
CREATE FUNCTION ds_ten_nhan_dien() RETURNS TABLE (ma text, ten_mien_rieng text[])
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT ma, ten_mien_rieng FROM don_vi
$$;
