import { describe, expect, it } from 'vitest';
import type { DuLieuHoi } from './tra-loi';
import { chonBanNghe, hieuY, thanhLoiDoc, traLoi } from './tra-loi';
import mau from './du-lieu-thu.json';

// Dữ liệu chụp từ trang công khai chau-thanh (29/12/2026), thêm giờ theo ngày và một lịch họp để thử.
const BAY = new Date('2026-12-29T09:00:00+07:00'); // Thứ Ba
const du = structuredClone(mau) as unknown as DuLieuHoi;
const nvh = du.diem.find((d) => d.ten === 'Nhà văn hóa ấp Ngã Sáu')!;
nvh.gio_theo_ngay = { 1: '07:00-11:00, 13:30-17:00', 2: '07:00-11:00, 13:30-17:00', 3: '07:00-11:00, 13:30-17:00', 4: '07:00-11:00, 13:30-17:00', 5: '07:00-11:00, 13:30-17:00', 6: '07:00-11:00, 13:30-17:00', 7: 'Nghỉ' };
du.noiDung.push({ id: 99, loai: 'su_kien', tieu_de: 'Họp dân ấp Ngã Sáu', tom_tat: '', than_bai: '', ap_ma: 'nga-sau', ngay_duyet: null, anh_bia: null, bat_dau: '2026-12-31T19:00:00+07:00', ket_thuc: '2026-12-31T21:00:00+07:00', dia_diem: 'Nhà văn hóa ấp Ngã Sáu' });

describe('hiểu ý câu hỏi', () => {
  it.each([
    ['nhà văn hóa mở cửa mấy giờ', 'gio'],
    ['chợ ngã sáu ở đâu vậy', 'vi_tri'],
    ['chi duong den cho nga sau', 'vi_tri'],
    ['tuần này ở ấp có lịch gì', 'lich'],
    ['xã mình có sản phẩm OCOP nào', 'ocop'],
    ['bưởi năm roi giá bao nhiêu', 'gia'],
    ['xin chào', 'chao'],
  ])('%s → %s', (c, y) => { expect(hieuY(c)).toBe(y); });
});

describe('trả lời bằng dữ liệu của xã', () => {
  it('giờ mở cửa nhà văn hóa ấp Ngã Sáu', () => {
    const r = traLoi('Nhà văn hóa ấp Ngã Sáu mở cửa mấy giờ', du, BAY);
    expect(r.ketQua[0]!.tieuDe).toBe('Nhà văn hóa ấp Ngã Sáu');
    expect(r.chu).toContain('Đang mở');
    expect(r.doc).toContain('11 giờ');
    expect(r.doc).not.toMatch(/\d:\d\d/);
  });
  it('hỏi chung "nhà văn hóa" thì ưu tiên ấp đã chọn và báo còn nơi khác', () => {
    const r = traLoi('nhà văn hóa mở cửa mấy giờ', { ...du, apChon: 'tan-hung' }, BAY);
    expect(r.ketQua[0]!.tieuDe).toBe('Nhà văn hóa ấp Tân Hưng');
    const r2 = traLoi('nhà văn hóa ở đâu', { ...du, apChon: null }, BAY);
    expect(r2.ketQua.length).toBeGreaterThan(1);
    expect(r2.chu).toContain('nơi khác');
  });
  it('chợ ở đâu có nút chỉ đường; gõ không dấu cũng hiểu', () => {
    for (const c of ['Chợ Ngã Sáu ở đâu?', 'cho nga sau o dau']) {
      const r = traLoi(c, du, BAY);
      expect(r.ketQua[0]!.tieuDe).toBe('Chợ Ngã Sáu');
      expect(r.ketQua[0]!.them?.href).toMatch(/^\/chi-duong\/\d+$/);
    }
  });
  it('"cho tôi hỏi" không bị hiểu nhầm là chợ', () => {
    const r = traLoi('cho tôi hỏi bưởi năm roi', du, BAY);
    expect(r.ketQua[0]!.tieuDe).toBe('Bưởi Năm Roi sinh học');
  });
  it('làm giấy tờ ở đâu → trung tâm hành chính công', () => {
    expect(traLoi('làm giấy tờ ở đâu', du, BAY).ketQua[0]!.tieuDe).toContain('hành chính công');
  });
  it('sản phẩm OCOP: kể tên các sản phẩm', () => {
    const r = traLoi('xã mình có sản phẩm OCOP nào', du, BAY);
    expect(r.chu).toContain('Bưởi Năm Roi');
    expect(r.doc).toContain('Ô cốp');
  });
  it('giá chưa có thì nói rõ, không bịa', () => {
    const r = traLoi('chanh không hạt giá bao nhiêu', du, BAY);
    expect(r.chu).toMatch(/chưa có giá|Giá tham khảo/);
    expect(r.ketQua[0]!.tieuDe).toBe('Chanh không hạt');
  });
  it('lịch tuần này', () => {
    const r = traLoi('tuần này ở ấp có lịch gì', du, BAY);
    expect(r.chu).toContain('Họp dân ấp Ngã Sáu');
    expect(r.doc).toContain('19 giờ');
  });
  it('hỏi về ấp', () => {
    const r = traLoi('ấp Tân Hưng có gì', du, BAY);
    expect(r.ketQua[0]!.href).toBe('/ap/tan-hung');
  });
  it('không có thông tin thì nói chưa tìm thấy', () => {
    const r = traLoi('giá vàng hôm nay', du, BAY);
    expect(r.timThay).toBe(false);
    expect(r.chu).toContain('chưa tìm thấy');
  });
  it('chọn bản nghe khớp dữ liệu nhất', () => {
    expect(chonBanNghe(['chờ ngả sáu ở đâu', 'chợ ngã sáu ở đâu'], du)).toBe('chợ ngã sáu ở đâu');
  });
});

describe('lời đọc', () => {
  it('đổi giờ thành lời', () => {
    expect(thanhLoiDoc('Mở 07:00-11:00, 13:30-17:00 · HTX')).toBe('Mở 7 giờ đến 11 giờ, 13 giờ 30 đến 17 giờ, hợp tác xã');
  });
});
