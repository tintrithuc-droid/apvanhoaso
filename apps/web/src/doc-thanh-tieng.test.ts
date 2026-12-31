import { afterEach, describe, expect, it, vi } from 'vitest';
import { chiaDoan, coTheDoc, datDocMayChu, loiPhatMayChu, docTo, dungDoc, giuKhoaDoc, khoaDangDoc, trangThaiGiongDoc } from './tien-ich';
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

describe('Máy không có giọng tiếng Việt: nhờ máy chủ đọc', () => {
  /** Audio giả: ghi lại mỗi đoạn phát, phát xong khi gọi ketThuc(). */
  const phat: { am: { onended: (() => void) | null; volume: number; pause: () => void }; src: string }[] = [];
  function ganAudio() {
    phat.length = 0;
    vi.stubGlobal('Audio', class {
      onended: (() => void) | null = null; onerror: (() => void) | null = null; volume = 1; dung = false;
      constructor(public src: string) { phat.push({ am: this, src }); }
      play() { return Promise.resolve(); }
      pause() { this.dung = true; }
    });
    URL.createObjectURL = vi.fn((b: Blob) => `blob:${(b as unknown as { ten: string }).ten}`);
    URL.revokeObjectURL = vi.fn();
  }
  const cho = () => new Promise((r) => setTimeout(r, 0));
  afterEach(() => { datDocMayChu(null); vi.unstubAllGlobals(); });

  it('chia bài thành đoạn theo câu, đoạn đầu ngắn để nói sớm, không đoạn nào quá dài', () => {
    const bai = 'Có ba tin. ' + 'Câu thứ hai khá dài, có dấu phẩy. '.repeat(30);
    const d = chiaDoan(bai, 200);
    expect(d[0]).toBe('Có ba tin.');
    expect(d.every((x) => x.length <= 200)).toBe(true);
    expect(d.join(' ').replace(/\s+/g, ' ')).toBe(bai.trim().replace(/\s+/g, ' '));
  });

  it('ứng dụng báo không có bộ đọc: đọc bằng máy chủ từng đoạn, xong thì gọi [xong]; báo may_chu', async () => {
    ganCauNoi('khong_co_bo_doc'); ganAudio();
    const goi: string[] = [];
    datDocMayChu(async (t) => { goi.push(t); return { ten: t } as unknown as Blob; });
    expect(trangThaiGiongDoc()).toBe('may_chu');
    const f = vi.fn();
    expect(docTo('Xin chào bà con. Có hai tin mới hôm nay.', 0.5, f, 'chao')).toBe(true);
    expect(khoaDangDoc()).toBe('chao');
    await cho(); await cho();
    expect(phat[0]!.am.volume).toBe(0.5);
    phat[0]!.am.onended!(); await cho(); await cho();
    expect(phat).toHaveLength(2);
    phat[1]!.am.onended!(); await cho();
    expect(goi).toEqual(['Xin chào bà con.', 'Có hai tin mới hôm nay.']);
    expect(f).toHaveBeenCalledOnce();
    expect(khoaDangDoc()).toBe(null);
  });

  it('bấm dừng thì ngắt âm thanh đang phát và không đọc tiếp', async () => {
    ganCauNoi('khong_co_bo_doc'); ganAudio();
    datDocMayChu(async (t) => ({ ten: t } as unknown as Blob));
    const f = vi.fn();
    docTo('Một. Hai. Ba.', 1, f, 'x');
    await cho(); await cho();
    dungDoc();
    expect((phat[0]!.am as unknown as { dung: boolean }).dung).toBe(true);
    phat[0]!.am.onended!(); await cho(); await cho();
    expect(phat).toHaveLength(1);
    expect(f).not.toHaveBeenCalled();
  });

  it('máy chủ chưa bật máy đọc: tắt trạng thái đang đọc, 5 phút sau mới thử lại', async () => {
    ganCauNoi('khong_co_bo_doc'); ganAudio();
    const goi = vi.fn(async () => { throw new Error('503'); });
    datDocMayChu(goi);
    docTo('Xin chào.', 1, undefined, 'chao');
    await cho(); await cho();
    expect(khoaDangDoc()).toBe(null);
    expect(trangThaiGiongDoc()).toBe('khong_co_bo_doc');
    expect(docTo('Lần nữa.', 1)).toBe(false);
    expect(goi).toHaveBeenCalledOnce();
  });

  it('máy có giọng tiếng Việt thì vẫn đọc bằng giọng của máy', () => {
    const { goi } = ganCauNoi('san_sang');
    const may = vi.fn();
    datDocMayChu(may);
    docTo('Tin mới', 1);
    expect(goi).toHaveLength(1);
    expect(may).not.toHaveBeenCalled();
  });

  it('có Web Audio thì giải mã và phát bằng Web Audio, âm lượng qua bộ khuếch đại; lỗi phát thì dừng và ghi lỗi', async () => {
    ganCauNoi('khong_co_bo_doc');
    const nguon: { onended: (() => void) | null; start: () => void; stop: () => void; daChay: boolean }[] = [];
    const gain = { value: 1 };
    let giaiMaLoi = false;
    vi.stubGlobal('AudioContext', class {
      state = 'running'; destination = {};
      resume() { return Promise.resolve(); }
      decodeAudioData() { return giaiMaLoi ? Promise.reject(new Error('x')) : Promise.resolve({}); }
      createGain() { return { gain, connect: (d: unknown) => d }; }
      createBufferSource() {
        const n = { onended: null as (() => void) | null, buffer: null, daChay: false, connect: (g: { connect: (d: unknown) => unknown }) => g, start() { n.daChay = true; }, stop() { n.daChay = false; } };
        nguon.push(n); return n;
      }
    });
    datDocMayChu(async (t) => ({ ten: t, arrayBuffer: async () => new ArrayBuffer(8) } as unknown as Blob));
    const f = vi.fn();
    docTo('Một câu. Hai câu.', 0.4, f, 'w');
    for (let k = 0; k < 6; k++) await cho();
    expect(nguon).toHaveLength(1);
    expect(nguon[0]!.daChay).toBe(true);
    expect(gain.value).toBe(0.4);
    nguon[0]!.onended!();
    for (let k = 0; k < 6; k++) await cho();
    expect(nguon).toHaveLength(2);
    dungDoc();
    expect(nguon[1]!.daChay).toBe(false);
    expect(f).not.toHaveBeenCalled();
    // Giải mã lỗi và thẻ <audio> cũng lỗi: dừng, ghi lỗi để báo về quản trị.
    giaiMaLoi = true;
    vi.stubGlobal('Audio', class { onended = null; onerror: (() => void) | null = null; error = { code: 4 }; volume = 1; constructor() { setTimeout(() => this.onerror?.(), 0); } play() { return Promise.resolve(); } pause() {} });
    URL.createObjectURL = vi.fn(() => 'blob:x'); URL.revokeObjectURL = vi.fn();
    docTo('Ba câu. Bốn câu.', 1, f, 'w2');
    for (let k = 0; k < 10; k++) await cho();
    expect(khoaDangDoc()).toBe(null);
    expect(loiPhatMayChu()).toBe('audio_4');
  });
});

describe('Quản trị tắt chế độ họp tự bật (dong_nguoi_phut = 0)', () => {
  it('đang tự vào họp thì tắt ngay; người bước tới được chào', () => {
    const bo = new BoTuongTac();
    let t = 0;
    for (; t <= 6 * 60_000; t += 1000) bo.nhan({ coNguoi: true, khoangCachM: 3 }, t, true);
    expect(bo.dongNguoi).toBe(true);
    bo.ch = { ...bo.ch, dong_nguoi_phut: 0 };
    bo.nhip(t);
    expect(bo.dongNguoi).toBe(false);
    for (; t <= 30 * 60_000; t += 1000) bo.nhan({ coNguoi: true, khoangCachM: 3 }, t, true);
    expect(bo.dongNguoi).toBe(false);
    const v = [];
    for (let k = 0; k < 4; k++, t += 1000) v.push(...bo.nhan({ coNguoi: true, khoangCachM: 0.9 }, t, true));
    expect(v.some((x) => x.loai === 'chao')).toBe(true);
  });
});
