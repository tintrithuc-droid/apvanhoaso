import { TEN_TRANG_THAI, type TrangThai } from './kieu';

const KY_HIEU: Record<TrangThai, string> = { nhap: '✎', cho_duyet: '⏳', da_duyet: '✓', tra_lai: '↩', go: '⊘' };

/** Trạng thái hiện bằng chữ và ký hiệu, không chỉ dựa vào màu. */
export function NhanTrangThai({ tt }: { tt: TrangThai }) {
  return <span className={`nhan-tt tt-${tt}`}><span aria-hidden="true">{KY_HIEU[tt]}</span> {TEN_TRANG_THAI[tt]}</span>;
}
