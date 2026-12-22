import { useEffect, useState } from 'react';
import { TG } from './CauHinhContext';
import { useUngDung } from './ApContext';
import { BaoLoi, DangTai, DauTrang } from './ThanhPhan';
import { ngayGio, type DongNhatKy } from './kieu';

const hanhDong = (): Record<string, string> => ({
  tao: 'Tạo mới', sua: 'Sửa', xoa: 'Xóa bản nháp', gui_duyet: 'Gửi duyệt', duyet: 'Duyệt, đăng', tra_lai: 'Trả lại', go: 'Gỡ',
  sua_trang: 'Sửa trang sách', them_ap: `Thêm ${TG.coSo}`, sua_ap: `Sửa hồ sơ ${TG.coSo}`, nap_du_lieu_mau: 'Nạp dữ liệu mẫu', tai_anh: 'Tải ảnh lên', xoa_du_lieu_mau: 'Xóa dữ liệu mẫu',
});
const doiTuong = (): Record<string, string> => ({ noi_dung: 'Nội dung', diem: 'Điểm', san_pham: 'Sản phẩm', ap: TG.CoSo, he_thong: 'Hệ thống', tep: 'Ảnh' });

export function NhatKy() {
  const { api } = useUngDung();
  const [ds, setDs] = useState<DongNhatKy[] | null>(null);
  const [loi, setLoi] = useState('');
  useEffect(() => { api.nhatKy().then(setDs).catch((e) => setLoi((e as Error).message)); }, [api]);
  return (
    <section aria-labelledby="tieu-de-trang">
      <DauTrang tieuDe="Nhật ký thao tác" moTa="100 thao tác gần nhất. Nhật ký chỉ được ghi thêm, không ai sửa hay xóa được." />
      <BaoLoi loi={loi} />
      {!ds && !loi && <DangTai />}
      {ds && (
        <div className="the khung-bang" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang được">
          <table className="bang">
            <thead><tr><th scope="col">Thời điểm</th><th scope="col">Người thực hiện</th><th scope="col">Thao tác</th><th scope="col">Đối tượng</th></tr></thead>
            <tbody>
              {ds.map((k) => {
                const [loai, so] = k.doi_tuong.split(':');
                return (
                  <tr key={k.id}>
                    <td className="nho-chu">{ngayGio(k.thoi_diem)}</td>
                    <td>{k.nguoi_ten || k.nguoi}</td>
                    <td>{hanhDong()[k.hanh_dong] ?? k.hanh_dong}</td>
                    <td>{doiTuong()[loai!] ?? loai} #{so}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
