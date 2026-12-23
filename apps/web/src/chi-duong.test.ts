import { describe, expect, it } from 'vitest';
import {
  bangGio, chuChimBay, chuKhoangCach, chuMoCua, chuThoiGian, docKhungGio, dongNoiBat, dsAnhDiem, duongChiDuong, khoangCachM, trangThaiMoCua, uocTinhGiay,
} from './tien-ich';

// 2026-12-21 là Thứ Hai. Giờ UTC = giờ Việt Nam − 7.
const luc = (ngay: string, gioVN: string) => new Date(new Date(`${ngay}T${gioVN}:00+07:00`).toISOString());
const GIO = { 1: '07:00-11:00, 13:30-17:00', 2: '07:00-11:00, 13:30-17:00', 3: '7h - 11h', 4: '7h–11h30', 5: 'Theo hẹn', 6: '07:00 đến 11:00', 7: 'Nghỉ' };

describe('khoảng cách, thời gian', () => {
  it('đo đường chim bay', () => {
    const m = khoangCachM([105.86, 9.93], [105.87, 9.93]);
    expect(m).toBeGreaterThan(1090); expect(m).toBeLessThan(1100);
  });
  it('chữ khoảng cách và thời gian', () => {
    expect(chuKhoangCach(4)).toBe('10 m');
    expect(chuKhoangCach(347)).toBe('350 m');
    expect(chuChimBay(160)).toBe('160 m chim bay');
    expect(chuChimBay(160, 'en')).toBe('160 m straight-line');
    expect(chuKhoangCach(3456)).toBe('3,5 km');
    expect(chuKhoangCach(3456, 'en')).toBe('3.5 km');
    expect(chuKhoangCach(23_456)).toBe('23 km');
    expect(chuThoiGian(20)).toBe('1 phút');
    expect(chuThoiGian(65 * 60)).toBe('1 giờ 5 phút');
    expect(chuThoiGian(120 * 60, 'en')).toBe('2 h');
  });
  it('ước tính thời gian theo tốc độ đường làng', () => {
    expect(uocTinhGiay(1000, 'xe_may', 1)).toBe(144); // 25 km/h
    expect(uocTinhGiay(1000, 'di_bo', 1)).toBe(800); // 4,5 km/h
  });
  it('đường dẫn Google Maps theo cách đi, không gửi kèm vị trí người dùng', () => {
    expect(duongChiDuong(9.9, 105.8)).toBe('https://www.google.com/maps/dir/?api=1&destination=9.9,105.8&travelmode=driving');
    expect(duongChiDuong(9.9, 105.8, 'di_bo')).toContain('travelmode=walking');
    expect(duongChiDuong(9.9, 105.8)).not.toContain('origin');
  });
});

describe('giờ mở cửa', () => {
  it('đọc nhiều cách viết giờ', () => {
    expect(docKhungGio('07:00-11:00, 13:30-17:00')).toEqual([[420, 660], [810, 1020]]);
    expect(docKhungGio('7h - 11h30')).toEqual([[420, 690]]);
    expect(docKhungGio('07:00 đến 11:00')).toEqual([[420, 660]]);
    expect(docKhungGio('Nghỉ')).toBe('nghi');
    expect(docKhungGio(undefined)).toBe('nghi');
    expect(docKhungGio('Theo hẹn trước')).toBe('theo_hen');
    expect(docKhungGio('Cả ngày')).toBe('ca_ngay');
    expect(docKhungGio('Sáng sớm')).toBeNull();
    expect(docKhungGio('07:00-11:00, 13:30-17:00 (nghỉ trưa)')).toEqual([[420, 660], [810, 1020]]);
    expect(docKhungGio('7h-17h, liên hệ trước')).toEqual([[420, 1020]]);
  });
  it('đang mở, sắp đóng, nghỉ trưa, đã đóng', () => {
    expect(trangThaiMoCua(GIO, luc('2026-12-21', '08:00'))).toEqual({ loai: 'dang_mo', den: '11:00' });
    expect(trangThaiMoCua(GIO, luc('2026-12-21', '10:45'))).toEqual({ loai: 'sap_dong', den: '11:00' });
    expect(trangThaiMoCua(GIO, luc('2026-12-21', '12:00'))).toEqual({ loai: 'da_dong', mo_lai: '13:30', thu: null });
    expect(trangThaiMoCua(GIO, luc('2026-12-21', '18:00'))).toEqual({ loai: 'da_dong', mo_lai: '07:00', thu: 0 });
    expect(trangThaiMoCua(GIO, luc('2026-12-25', '09:00'))).toEqual({ loai: 'theo_hen' });
    // Chủ nhật nghỉ, Thứ Hai mở lại.
    expect(trangThaiMoCua(GIO, luc('2026-12-27', '09:00'))).toEqual({ loai: 'nghi_hom_nay', mo_lai: '07:00', thu: 0 });
    // Thứ Bảy chiều đã đóng, mở lại Thứ Hai (bỏ qua Chủ nhật).
    expect(trangThaiMoCua(GIO, luc('2026-12-26', '15:00'))).toEqual({ loai: 'da_dong', mo_lai: '07:00', thu: 1 });
  });
  it('không có giờ theo ngày hoặc chữ không đọc được thì không đoán', () => {
    expect(trangThaiMoCua(null)).toBeNull();
    expect(trangThaiMoCua({ 1: 'Sáng sớm' }, luc('2026-12-21', '08:00'))).toBeNull();
  });
  it('chữ hiển thị', () => {
    expect(chuMoCua({ loai: 'dang_mo', den: '11:00' })).toEqual({ chu: 'Đang mở · đến 11:00', mau: 'mo' });
    expect(chuMoCua({ loai: 'da_dong', mo_lai: '07:00', thu: 0 }).chu).toBe('Đã đóng cửa · mở 07:00 ngày mai');
    expect(chuMoCua({ loai: 'da_dong', mo_lai: '07:00', thu: 1 }).chu).toBe('Đã đóng cửa · mở 07:00 Thứ Hai');
    expect(chuMoCua({ loai: 'nghi_hom_nay', mo_lai: null, thu: null }, 'en').chu).toBe('Closed today');
  });
  it('bảng giờ cả tuần, ngày thiếu là nghỉ', () => {
    const b = bangGio({ 1: '7h-11h' });
    expect(b).toHaveLength(7);
    expect(b[0]).toEqual({ thu: 1, ten: 'Thứ Hai', gio: '7h-11h' });
    expect(b[6]).toEqual({ thu: 7, ten: 'Chủ nhật', gio: 'Nghỉ' });
    expect(bangGio(null)).toEqual([]);
  });
});

describe('giới thiệu điểm', () => {
  it('ảnh bìa đứng đầu, bỏ ảnh trùng', () => {
    expect(dsAnhDiem({ anh_bia: '/a.jpg', ds_anh: [{ anh: '/a.jpg' }, { anh: '/b.jpg', chu_thich: 'B' }] }))
      .toEqual([{ anh: '/a.jpg' }, { anh: '/b.jpg', chu_thich: 'B' }]);
    expect(dsAnhDiem({ anh_bia: null })).toEqual([]);
  });
  it('điểm nổi bật mỗi dòng một ý', () => {
    expect(dongNoiBat('Một\n\n Hai \n')).toEqual(['Một', 'Hai']);
    expect(dongNoiBat(undefined)).toEqual([]);
  });
});
