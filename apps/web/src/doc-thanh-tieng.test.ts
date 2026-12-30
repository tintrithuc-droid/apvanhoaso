import { afterEach, describe, expect, it, vi } from 'vitest';
import { coTheDoc, docTo, dungDoc, giuKhoaDoc, khoaDangDoc, trangThaiGiongDoc } from './tien-ich';
import { BoTuongTac } from './man-hinh/tuong-tac';
import { cauDocTin } from './man-hinh/ManHinh';
import type { NoiDung } from './kieu';

type Goi = { vanBan: string; luot: string; amLuong: number };
/** Cầu nối giả của ứng dụng Android 1.4.0 (WebView không có speechSynthesis). */
function ganCauNoi(trangThai = 'san_sang') {
  const goi: Goi[] = [];
  const dung = vi.fn();
  (window as unknown as { ApvhsAndroid: unknown }).ApvhsAndroid = {
    docTo: (vanBan: string, luot: string, amLuong: number) => { if (trangThai !== 'san_sang') return false; goi.push({ vanBan, luot, amLuong }); return true; },
    dungDoc: dung,
    trangThaiDoc: () => JSON.stringify({ trang_thai: trangThai }),
  };
  return { goi, dung };
}
const xong = (luot: string) => window.dispatchEvent(new CustomEvent('apvhs:doc-xong', { detail: { luot, loi: false } }));

afterEach(() => { dungDoc(); delete (window as unknown as { ApvhsAndroid?: unknown }).ApvhsAndroid; });

describe('Đọc thành tiếng qua ứng dụng Android', () => {
  it('có cầu nối thì hiện nút, đọc qua ứng dụng với âm lượng theo cấu hình', () => {
    const { goi } = ganCauNoi();
    expect(coTheDoc()).toBe(true);
    expect(docTo('Tin mới', 0.7, undefined, 'doc-1')).toBe(true);
    expect(goi[0]).toMatchObject({ vanBan: 'Tin mới', amLuong: 70 });
    expect(khoaDangDoc()).toBe('doc-1');
  });

  it('ứng dụng báo đọc xong thì gọi [xong] và tắt trạng thái đang đọc; lượt cũ báo muộn thì bỏ qua', () => {
    const { goi } = ganCauNoi();
    const f = vi.fn();
    docTo('Một', 1, f, 'a');
    const luotCu = goi[0]!.luot;
    docTo('Hai', 1, f, 'b');
    xong(luotCu);
    expect(f).not.toHaveBeenCalled();
    expect(khoaDangDoc()).toBe('b');
    xong(goi[1]!.luot);
    expect(f).toHaveBeenCalledTimes(1);
    expect(khoaDangDoc()).toBeNull();
  });

  it('dừng giữa chừng: báo ứng dụng dừng, không gọi [xong]', () => {
    const { goi, dung } = ganCauNoi();
    const f = vi.fn();
    docTo('Bài dài', 1, f, 'a');
    dungDoc();
    xong(goi[0]!.luot);
    expect(dung).toHaveBeenCalled();
    expect(f).not.toHaveBeenCalled();
    expect(khoaDangDoc()).toBeNull();
  });

  it('[xong] giữ khóa để nghỉ giữa hai tin thì vẫn đang đọc', () => {
    const { goi } = ganCauNoi();
    docTo('Tin một', 1, () => giuKhoaDoc('lan-luot'), 'lan-luot');
    xong(goi[0]!.luot);
    expect(khoaDangDoc()).toBe('lan-luot');
  });

  it('máy chưa có giọng tiếng Việt: trả false, báo đúng trạng thái', () => {
    ganCauNoi('khong_co_giong_viet');
    expect(docTo('Tin', 1, undefined, 'a')).toBe(false);
    expect(khoaDangDoc()).toBeNull();
    expect(trangThaiGiongDoc()).toBe('khong_co_giong_viet');
  });
});

describe('Câu đọc lần lượt', () => {
  const n = (x: Partial<NoiDung>) => ({ id: 1, loai: 'tin', tieu_de: 'Họp dân', tom_tat: 'Bàn đường giao thông.', than_bai: '', ...x }) as NoiDung;
  it('tin đầu báo tổng số tin, có thứ tự, tiêu đề, tóm tắt', () => {
    expect(cauDocTin(n({}), 0, 3)).toBe('Có 3 tin. Tin thứ nhất. Họp dân. Bàn đường giao thông.');
    expect(cauDocTin(n({ tom_tat: undefined, than_bai: 'Đoạn đầu.\n\nĐoạn hai.' }), 1, 3)).toBe('Tin thứ hai. Họp dân. Đoạn đầu.');
  });
});

describe('Giữ lượt dùng khi đang đọc', () => {
  it('không có radar: đọc lâu hơn thời gian chờ vẫn chưa tạm biệt', () => {
    const bo = new BoTuongTac();
    bo.cham(0);
    for (let t = 1000; t <= 200_000; t += 1000) { bo.giuKhiDoc(t); bo.nhip(t); }
    expect(bo.tang).toBe('dung');
  });
  it('có radar, người đã rời đi: kết thúc lượt dù còn đang đọc', () => {
    const bo = new BoTuongTac();
    bo.nhan({ coNguoi: true, khoangCachM: 0.8 }, 0, true);
    bo.cham(0);
    for (let t = 500; t <= 60_000; t += 500) { bo.nhan({ coNguoi: false, khoangCachM: null }, t, true); bo.giuKhiDoc(t); }
    expect(['tam_biet', 'nghi', 'thu_hut']).toContain(bo.tang);
  });
});

describe('Chế độ đông người tự bật không làm câm người đang dùng', () => {
  it('có người liên tục quá 5 phút nhưng đang chạm dùng màn hình: không bật họp', () => {
    const bo = new BoTuongTac();
    let hop = false;
    for (let t = 0; t <= 8 * 60_000; t += 1000) {
      const v = bo.nhan({ coNguoi: true, khoangCachM: 0.8 }, t, true);
      if (t % 60_000 === 0) v.push(...bo.cham(t));
      if (v.some((x) => x.loai === 'dong_nguoi' && x.bat)) hop = true;
    }
    expect(hop).toBe(false);
    expect(bo.dongNguoi).toBe(false);
  });
  it('có người liên tục quá 5 phút, không ai chạm (buổi họp): vẫn tự bật họp; chạm vào thì tắt', () => {
    const bo = new BoTuongTac();
    for (let t = 0; t <= 6 * 60_000; t += 1000) bo.nhan({ coNguoi: true, khoangCachM: 3 }, t, true);
    expect(bo.dongNguoi).toBe(true);
    bo.cham(6 * 60_000 + 500);
    bo.nhan({ coNguoi: true, khoangCachM: 3 }, 6 * 60_000 + 1000, true);
    expect(bo.dongNguoi).toBe(false);
  });
});
