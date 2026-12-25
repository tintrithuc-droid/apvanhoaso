import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TrangHuongDan } from './HuongDan';
import type { Toi } from './kieu';

const toi = (vai_tro: Toi['vai_tro']): Toi => ({ id: 'u', ho_ten: 'Cán bộ', vai_tro, ap_ma: null, ap_id: null });
const chip = () => within(screen.getByRole('group', { name: 'Chọn hướng dẫn' })).getAllByRole('button').map((b) => b.textContent);

describe('Mục Hướng dẫn theo vai trò', () => {
  it('cán bộ ấp thấy hướng dẫn của mình, không thấy hướng dẫn kỹ thuật hay quản trị', () => {
    render(<TrangHuongDan toi={toi(['can_bo_ap'])} thamSo={[]} />);
    expect(chip()).toEqual(['Bắt đầu', 'Cán bộ ấp', 'Người dân']);
    expect(screen.getByRole('heading', { name: 'Hướng dẫn: Cán bộ ấp' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Đề xuất điểm trên bản đồ' })).toBeInTheDocument();
  });

  it('kỹ thuật viên mở thẳng hướng dẫn kỹ thuật; quản trị xã thấy đủ bảy cuốn', () => {
    const { unmount } = render(<TrangHuongDan toi={toi(['ky_thuat'])} thamSo={[]} />);
    expect(screen.getByRole('heading', { name: 'Hướng dẫn: Kỹ thuật viên' })).toBeInTheDocument();
    expect(chip()).not.toContain('Quản trị xã');
    unmount();
    render(<TrangHuongDan toi={toi(['quan_tri_xa'])} thamSo={[]} />);
    expect(chip()).toHaveLength(7);
  });

  it('chủ thể OCOP chỉ có Bắt đầu và cuốn của mình', () => {
    render(<TrangHuongDan toi={toi(['chu_the_ocop'])} thamSo={['ocop', 'de-nghi']} />);
    expect(chip()).toEqual(['Bắt đầu', 'Chủ thể OCOP']);
    expect(screen.getByRole('heading', { name: 'Đề nghị cập nhật' })).toBeInTheDocument();
  });

  it('không mở được cuốn ngoài vai trò bằng cách gõ đường dẫn', () => {
    render(<TrangHuongDan toi={toi(['can_bo_ap'])} thamSo={['ky-thuat']} />);
    expect(screen.getByRole('heading', { name: 'Hướng dẫn: Cán bộ ấp' })).toBeInTheDocument();
  });

  it('tìm không dấu chỉ trong các cuốn được xem', async () => {
    render(<TrangHuongDan toi={toi(['can_bo_ap'])} thamSo={[]} />);
    await userEvent.type(screen.getByLabelText('Tìm trong hướng dẫn'), 'gui duyet');
    const kq = screen.getByRole('region', { name: 'Kết quả tìm' });
    expect(within(kq).getAllByRole('link').length).toBeGreaterThan(0);
    expect(within(kq).queryByText(/Kỹ thuật viên/)).toBeNull();
    await userEvent.clear(screen.getByLabelText('Tìm trong hướng dẫn'));
    await userEvent.type(screen.getByLabelText('Tìm trong hướng dẫn'), 'vo hieu man hinh');
    expect(screen.getByText(/Không có mục nào phù hợp/)).toBeInTheDocument();
  });

  it('chữ đậm dựng thành thẻ strong, không chèn HTML', () => {
    render(<TrangHuongDan toi={toi(['can_bo_ap'])} thamSo={['can-bo-ap', 'viet-bai']} />);
    const muc = document.getElementById('hd-viet-bai')!;
    expect(within(muc).getAllByText('Viết bài mới')[0]!.tagName).toBe('STRONG');
    expect(muc.innerHTML).not.toContain('**');
  });
});
