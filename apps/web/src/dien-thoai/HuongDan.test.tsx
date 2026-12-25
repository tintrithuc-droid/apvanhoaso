import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { datTenGoi } from '../ten-goi';
import { TrangHuongDanDan } from './HuongDan';

describe('Trang hướng dẫn công khai cho người dân', () => {
  it('có các mục màn hình, điện thoại, chỉ đường; mục đầu mở sẵn', () => {
    render(<TrangHuongDanDan />);
    expect(screen.getByRole('heading', { level: 1, name: 'Hướng dẫn sử dụng' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Trên điện thoại: bản đồ và chỉ đường' })).toBeInTheDocument();
    const dau = document.querySelector('details');
    expect(dau?.open).toBe(true);
    expect(document.body.innerHTML).not.toContain('**');
  });

  it('theo tên gọi của phường', () => {
    datTenGoi({ ten: 'Phường Mẫu', loai: 'phuong', ten_goi_co_so: 'khu vực', ma: 'mau' });
    render(<TrangHuongDanDan />);
    expect(screen.getByRole('heading', { name: 'Trên điện thoại: trang chủ của phường' })).toBeInTheDocument();
    datTenGoi({ ten: 'Xã Mẫu', loai: 'xa', ten_goi_co_so: 'ấp', ma: 'mau' });
  });

  it('du khách bấm EN thấy hướng dẫn nhanh bằng tiếng Anh', async () => {
    render(<TrangHuongDanDan />);
    await userEvent.click(screen.getByRole('button', { name: /EN|English/i }));
    expect(screen.getByRole('heading', { name: 'Quick guide' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /VI|Tiếng Việt/i }));
  });
});
