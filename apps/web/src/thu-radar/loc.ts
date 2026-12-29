/**
 * Bản TypeScript của bộ lọc trên ứng dụng màn hình (apps/kiosk-android/radar: BoLocCoNguoi), dùng cho môi trường thử radar.
 * Giữ đúng quy tắc để kết quả giả lập khớp với màn hình thật:
 *  - Chỉ tính người trong khoảng cách kích hoạt (người đứng trước màn hình, không phải người đi ngang ở xa).
 *  - Độ nhạy 1–9: số lần đọc liên tiếp có người mới báo "có người đến" (9 = 1 lần, 5 = 5 lần, 1 = 9 lần).
 *  - Người đi khỏi phải vắng liên tục "giữ" giây mới báo "người đã đi".
 */
export interface LanDoc { coNguoi: boolean; khoangCachM?: number | null }

export class BoLocCoNguoi {
  coNguoi = false;
  demCo = 0;
  lanCoCuoiMs = 0;
  constructor(
    public khoangCachM = 1.5,
    public giuGiay = 45,
    public doNhay = 5,
    private baoThayDoi: (coNguoi: boolean) => void = () => undefined,
  ) {}

  /** Số lần đọc liên tiếp cần có người theo độ nhạy. */
  get canDem() { return 10 - Math.min(9, Math.max(1, Math.round(this.doNhay))); }

  nhan(kq: LanDoc, bayGioMs: number) {
    const trongVung = kq.coNguoi && (kq.khoangCachM == null || kq.khoangCachM <= this.khoangCachM);
    if (trongVung) {
      this.lanCoCuoiMs = bayGioMs;
      this.demCo++;
      if (!this.coNguoi && this.demCo >= this.canDem) { this.coNguoi = true; this.baoThayDoi(true); }
    } else {
      this.demCo = 0;
      this.kiemHet(bayGioMs);
    }
  }

  /** Gọi định kỳ để báo "đã đi" cả khi module ngừng gửi dữ liệu. */
  kiemHet(bayGioMs: number) {
    if (this.coNguoi && bayGioMs - this.lanCoCuoiMs >= this.giuGiay * 1000) {
      this.coNguoi = false; this.demCo = 0; this.baoThayDoi(false);
    }
  }

  /** Còn bao nhiêu giây nữa thì báo "đã đi" (khi đang có người nhưng không còn ai trong vùng). */
  conLaiGiay(bayGioMs: number) {
    return this.coNguoi ? Math.max(0, this.giuGiay - (bayGioMs - this.lanCoCuoiMs) / 1000) : 0;
  }
}

/** Một bước của kịch bản: từ giây [tu] đến [den], người ở khoảng cách đi từ [dau] tới [cuoi] mét (null = không có ai). */
export interface BuocKichBan { tu: number; den: number; dau: number | null; cuoi?: number | null }
export interface KichBan { ma: string; ten: string; moTa: string; mongDoi: string; buoc: BuocKichBan[] }

/** Khoảng cách người ở thời điểm [giay] của kịch bản; null = không có ai; undefined = kịch bản đã hết. */
export function viTriTheoKichBan(kb: KichBan, giay: number): number | null | undefined {
  const b = kb.buoc.find((x) => giay >= x.tu && giay < x.den);
  if (!b) return giay >= Math.max(...kb.buoc.map((x) => x.den)) ? undefined : null;
  if (b.dau === null) return null;
  const cuoi = b.cuoi === undefined ? b.dau : b.cuoi;
  if (cuoi === null) return b.dau;
  const t = (giay - b.tu) / Math.max(0.001, b.den - b.tu);
  return Math.round((b.dau + (cuoi - b.dau) * t) * 100) / 100;
}

export const KICH_BAN: KichBan[] = [
  {
    ma: 'den-xem', ten: 'Bà con đến xem rồi đi',
    moTa: 'Một người đi từ 4 m lại gần, đứng xem ở 1 m trong 20 giây rồi bước đi.',
    mongDoi: 'Từ 4 m: tầng 1 Thu hút (sáng, chữ lớn). Đứng ở 1 m đủ 2 giây: tầng 2 Mời, hiện lời chào một lần, +1 lượt dừng lại. Rời đi 10 giây: về Thu hút rồi Nghỉ.',
    buoc: [{ tu: 0, den: 2, dau: null }, { tu: 2, den: 6, dau: 4, cuoi: 1 }, { tu: 6, den: 26, dau: 1 }, { tu: 26, den: 29, dau: 1, cuoi: 4.5 }, { tu: 29, den: 31, dau: null }],
  },
  {
    ma: 'di-ngang-xa', ten: 'Người đi ngang ở xa',
    moTa: 'Một người đi ngang cách màn hình 3 m trong 6 giây.',
    mongDoi: 'Trong vùng xa nhưng không vào vùng gần: chỉ Thu hút (sáng, chữ lớn), không chào; +1 lượt đi qua, không tính dừng lại.',
    buoc: [{ tu: 0, den: 1, dau: null }, { tu: 1, den: 7, dau: 3.2, cuoi: 2.8 }, { tu: 7, den: 9, dau: null }],
  },
  {
    ma: 'luot-qua', ten: 'Lướt qua sát màn hình',
    moTa: 'Một người đi vụt qua ở 0,8 m trong chưa đến nửa giây.',
    mongDoi: 'Chưa ở yên đủ 2 giây trong vùng gần nên không chào. Độ nhạy 5 trở xuống bộ lọc bỏ qua hẳn; 6 trở lên thì tính 1 lượt đi qua.',
    buoc: [{ tu: 0, den: 1, dau: null }, { tu: 1, den: 1.4, dau: 0.8 }, { tu: 1.4, den: 4, dau: null }],
  },
  {
    ma: 'dong-nguoi', ten: 'Nhiều người đến liên tục',
    moTa: 'Người thứ nhất đứng xem, rời đi; 3 giây sau người khác đến (chưa hết thời gian giữ).',
    mongDoi: 'Người sau đến khi chưa hết thời gian giữ: vẫn 1 lượt đi qua, chào đúng 1 lần (chống chào lặp 3 phút); màn hình không tắt mở chập chờn.',
    buoc: [{ tu: 0, den: 1, dau: null }, { tu: 1, den: 12, dau: 1.2 }, { tu: 12, den: 15, dau: null }, { tu: 15, den: 28, dau: 1 }, { tu: 28, den: 30, dau: null }],
  },
];
