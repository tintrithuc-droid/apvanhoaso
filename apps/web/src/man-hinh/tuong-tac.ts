/**
 * Thang tương tác 5 tầng giữa radar, màn hình và người dân (Kịch bản thử nghiệm thực tế, mục II):
 *   0 Nghỉ       – không có ai trong vùng xa quá "nghỉ sau" giây: giảm sáng; ngoài giờ chỉ đếm.
 *   1 Thu hút    – có người trong vùng xa: sáng đủ, trình chiếu chữ lớn, không tiếng.
 *   2 Mời        – người vào vùng gần và ở yên đủ "ở yên" giây: lời chào, nút lớn "Chạm để xem" (chào tối đa 1 lần mỗi "chào cách" phút).
 *   3 Đang dùng  – có thao tác chạm.
 *   4 Tạm biệt   – không chạm "tạm biệt sau" giây và vùng gần vắng "giữ sau khi rời" giây: lời cảm ơn + mã QR của mục vừa xem.
 * Chế độ đông người (họp ấp): có người liên tục quá "đông người" phút, khung giờ họp, hoặc cán bộ bật tay → không chào, không tiếng.
 *
 * Bộ máy thuần (không phụ thuộc React, không hẹn giờ riêng): màn hình gọi nhan/cham/nhip với thời điểm hiện tại
 * và nhận lại danh sách việc cần làm. Nhờ vậy kiểm thử được bằng thời gian giả.
 * Radar chỉ báo có người và khoảng cách: không hình ảnh, không nhận dạng, không lưu dữ liệu cá nhân.
 */
export type Tang = 'nghi' | 'thu_hut' | 'moi' | 'dung' | 'tam_biet';
export const SO_TANG: Record<Tang, number> = { nghi: 0, thu_hut: 1, moi: 2, dung: 3, tam_biet: 4 };
export const TEN_TANG: Record<Tang, string> = { nghi: 'Nghỉ', thu_hut: 'Thu hút', moi: 'Mời', dung: 'Đang dùng', tam_biet: 'Tạm biệt' };

export interface CauHinhTuongTac {
  bat: boolean;               // dùng thang 5 tầng (tắt: chào ngay khi có người như bản trước)
  vung_xa_m: number;          // bán kính vùng xa (thu hút)
  vung_gan_m: number;         // bán kính vùng gần (mời)
  o_yen_giay: number;         // ở yên trong vùng gần bao lâu thì mời
  giu_sau_roi_giay: number;   // vùng gần vắng bao lâu thì coi là đã rời
  tam_biet_giay: number;      // không chạm bao lâu (và đã rời) thì tạm biệt
  hien_tam_biet_giay: number; // thời gian hiện lời cảm ơn
  nghi_sau_giay: number;      // vùng xa vắng bao lâu thì nghỉ (giảm sáng)
  giam_sang: boolean;         // tầng nghỉ trong giờ: giảm sáng thay vì để sáng đủ
  chao_cach_phut: number;     // chống chào lặp
  dong_nguoi_phut: number;    // có người liên tục bao lâu thì chuyển chế độ đông người (0 = không tự chuyển)
  het_dong_nguoi_phut: number;// phòng vắng bao lâu thì hết chế độ đông người
  nhat_ky_thu: boolean;       // chế độ thử nghiệm: ghi nhật ký sự kiện chi tiết gửi về máy chủ
  luan_phien_cho: boolean;    // luân phiên kiểu nội dung màn hình chờ A/B/C theo ngày
}
export const TUONG_TAC_MAC_DINH: CauHinhTuongTac = {
  bat: true, vung_xa_m: 4, vung_gan_m: 1.2, o_yen_giay: 2, giu_sau_roi_giay: 10, tam_biet_giay: 30, hien_tam_biet_giay: 5,
  nghi_sau_giay: 30, giam_sang: true, chao_cach_phut: 3, dong_nguoi_phut: 5, het_dong_nguoi_phut: 10, nhat_ky_thu: false, luan_phien_cho: false,
};

/** Một lần radar báo (qua ứng dụng Android hoặc môi trường thử). khoangCachM null = không biết khoảng cách. */
export interface LanBao { coNguoi: boolean; khoangCachM: number | null }

export type ViecTuongTac =
  | { loai: 'doi_tang'; tang: Tang; truoc: Tang }
  | { loai: 'chao' }
  | { loai: 'dem'; dem: 'co_nguoi_den' | 'dung_lai' }
  | { loai: 'dong_nguoi'; bat: boolean; ly_do: 'tu_dong' | 'tay' | 'lich_hop' };

/** Sự kiện đưa vào nhật ký thử nghiệm (không có hình ảnh, chỉ thời điểm, tầng, khoảng cách). */
export interface SuKienNhatKy { luc: string; su_kien: string; tang: number; khoang_cach_m: number | null }

export class BoTuongTac {
  tang: Tang = 'nghi';
  dongNguoi = false;
  /** Dữ liệu có khoảng cách liên tục (ứng dụng 1.3.0 trở lên); chưa có thì mọi lần "có người" coi như đứng gần. */
  coLuong = false;
  khoangCach: number | null = null;
  private coNguoi = false;
  private lanThayXa = 0;          // lần cuối thấy người trong vùng xa
  private lanThayGan = 0;         // lần cuối thấy người trong vùng gần
  private ganTu: number | null = null;   // bắt đầu ở liên tục trong vùng gần
  private coNguoiTu: number | null = null; // bắt đầu có người liên tục (đông người)
  private lanCham = 0;
  private lanGiuDoc = -Infinity;  // lần cuối được giữ lượt vì đang đọc thành tiếng
  private daCoRadar = false;      // đã từng nhận báo từ radar (màn hình có cảm biến)
  private lanChao = -Infinity;
  private vaoTamBiet = 0;
  private daDemDungLai = false;
  private dongNguoiTay: true | null = null;
  private lichHop = false;
  private boQuaLichHop = false;
  private tayTu = -Infinity;
  private lyDoDong: 'tu_dong' | 'tay' | 'lich_hop' = 'tu_dong';

  constructor(public ch: CauHinhTuongTac = TUONG_TAC_MAC_DINH) {
    this.lanThayXa = -Infinity; this.lanThayGan = -Infinity; this.lanCham = -Infinity;
  }

  private gan(bao: LanBao) {
    if (!bao.coNguoi) return false;
    if (!this.coLuong || bao.khoangCachM == null) return true;
    return bao.khoangCachM <= this.ch.vung_gan_m;
  }
  private xa(bao: LanBao) {
    if (!bao.coNguoi) return false;
    if (!this.coLuong || bao.khoangCachM == null) return true;
    return bao.khoangCachM <= this.ch.vung_xa_m;
  }

  private doi(tang: Tang, viec: ViecTuongTac[], bay: number) {
    if (tang === this.tang) return;
    viec.push({ loai: 'doi_tang', tang, truoc: this.tang });
    if (tang === 'tam_biet') this.vaoTamBiet = bay;
    this.tang = tang;
  }

  /** Radar báo một lần (đổi trạng thái hoặc khoảng cách mới). */
  nhan(bao: LanBao, bay: number, luong = false): ViecTuongTac[] {
    const viec: ViecTuongTac[] = [];
    if (luong) this.coLuong = true;
    this.daCoRadar = true;
    this.khoangCach = bao.coNguoi ? bao.khoangCachM : null;
    const xa = this.xa(bao);
    const gan = this.gan(bao);
    if (xa) this.lanThayXa = bay;
    if (gan) { this.lanThayGan = bay; if (this.ganTu == null) this.ganTu = bay; } else this.ganTu = null;
    if (bao.coNguoi && !this.coNguoi) { viec.push({ loai: 'dem', dem: 'co_nguoi_den' }); this.daDemDungLai = false; this.coNguoiTu = bay; }
    if (!bao.coNguoi) this.coNguoiTu = null;
    this.coNguoi = bao.coNguoi;
    viec.push(...this.nhip(bay));
    return viec;
  }

  /** Có thao tác chạm trên màn hình. */
  cham(bay: number): ViecTuongTac[] {
    const viec: ViecTuongTac[] = [];
    this.lanCham = bay;
    // Có người đang dùng màn hình thì không phải buổi họp: đếm lại thời gian "có người liên tục" từ đầu,
    // và tắt chế độ đông người đã TỰ bật (bật tay hoặc theo lịch họp thì giữ nguyên).
    if (this.coNguoiTu != null) this.coNguoiTu = bay;
    // Người chạm chắc chắn đang đứng gần, kể cả khi radar đặt lệch không thấy.
    this.lanThayGan = bay; this.lanThayXa = bay;
    this.doi('dung', viec, bay);
    return viec;
  }

  /**
   * Màn hình đang đọc thành tiếng: bà con đang đứng nghe, chưa chạm nên đừng tạm biệt giữa chừng.
   * Có radar thì chỉ giữ khi radar còn thấy người ở vùng gần; không có radar thì giữ, nhưng tối đa 15 phút từ lần chạm cuối.
   */
  giuKhiDoc(bay: number) {
    if (this.tang !== 'dung' || bay - this.lanCham > 15 * 60_000) return;
    if (this.daCoRadar && bay - this.lanThayGan >= this.ch.giu_sau_roi_giay * 1000) return;
    this.lanGiuDoc = bay;
  }

  /** Bật/tắt chế độ đông người bằng tay (cán bộ giữ góc màn hình 5 giây). */
  datDongNguoiTay(bat: boolean, bay: number): ViecTuongTac[] {
    this.dongNguoiTay = bat ? true : null;
    this.tayTu = bay;
    // Tắt tay giữa buổi đông người: đếm lại từ đầu để không tự bật lại ngay; lịch họp đang chạy thì bỏ qua lịch tới khi hết khung.
    if (!bat) { if (this.coNguoiTu != null) this.coNguoiTu = bay; this.boQuaLichHop = this.lichHop; }
    return this.nhip(bay);
  }

  /** Cán bộ cho về màn hình chờ ngay (giữ góc màn hình): bỏ lượt dùng đang có. */
  veCho(bay: number): ViecTuongTac[] {
    const viec: ViecTuongTac[] = [];
    this.lanCham = -Infinity;
    this.doi(bay - this.lanThayXa < 1000 ? 'thu_hut' : 'nghi', viec, bay);
    return viec;
  }

  /** Khung giờ họp theo lịch phát đang hiệu lực. */
  datLichHop(hop: boolean) {
    if (!hop) this.boQuaLichHop = false;
    this.lichHop = hop && !this.boQuaLichHop;
  }

  /** Gọi định kỳ (mỗi giây): chuyển tầng theo thời gian. */
  nhip(bay: number): ViecTuongTac[] {
    const viec: ViecTuongTac[] = [];
    const c = this.ch;
    // ---- Chế độ đông người ----
    const vangXaPhut = (bay - this.lanThayXa) / 60_000;
    const lauCoNguoi = c.dong_nguoi_phut > 0 && this.coNguoiTu != null && bay - this.coNguoiTu >= c.dong_nguoi_phut * 60_000;
    // Bật tay: giữ đến khi tắt tay hoặc phòng vắng đủ lâu.
    if (this.dongNguoiTay === true && (bay - Math.max(this.lanThayXa, this.tayTu)) / 60_000 >= c.het_dong_nguoi_phut) this.dongNguoiTay = null;
    let dong: boolean; let lyDo: 'tu_dong' | 'tay' | 'lich_hop';
    if (this.dongNguoiTay === true) { dong = true; lyDo = 'tay'; }
    else if (this.lichHop) { dong = true; lyDo = 'lich_hop'; }
    else if (lauCoNguoi) { dong = true; lyDo = 'tu_dong'; }
    else {
      // Hết khung giờ họp, bị tắt tay, hoặc phòng vắng đủ lâu thì về bình thường.
      lyDo = this.lyDoDong;
      // dong_nguoi_phut = 0: quản trị vừa tắt chế độ tự bật thì tắt ngay, không chờ phòng vắng.
      dong = this.dongNguoi && this.lyDoDong === 'tu_dong' && c.dong_nguoi_phut > 0 && vangXaPhut < c.het_dong_nguoi_phut;
    }
    // Vừa có người chạm (đang dùng màn hình) thì tắt chế độ đông người tự bật.
    if (dong && lyDo === 'tu_dong' && this.dongNguoiTay !== true && !this.lichHop && bay - this.lanCham < c.dong_nguoi_phut * 60_000) dong = false;
    if (dong !== this.dongNguoi) { this.dongNguoi = dong; viec.push({ loai: 'dong_nguoi', bat: dong, ly_do: lyDo }); }
    if (dong) this.lyDoDong = lyDo;

    const vangXa = bay - this.lanThayXa;
    const vangGan = bay - this.lanThayGan;
    switch (this.tang) {
      case 'nghi':
        if (vangXa >= 1000) break;
        this.doi('thu_hut', viec, bay);
      // falls through: vừa sáng lên cũng xét mời ngay
      case 'thu_hut':
        if (this.ganTu != null && bay - this.ganTu >= c.o_yen_giay * 1000) {
          this.doi('moi', viec, bay);
          if (!this.daDemDungLai) { viec.push({ loai: 'dem', dem: 'dung_lai' }); this.daDemDungLai = true; }
          if (!this.dongNguoi && bay - this.lanChao >= c.chao_cach_phut * 60_000) { this.lanChao = bay; viec.push({ loai: 'chao' }); }
        } else if (vangXa >= c.nghi_sau_giay * 1000) this.doi('nghi', viec, bay);
        break;
      case 'moi':
        if (vangGan >= c.giu_sau_roi_giay * 1000) this.doi(vangXa >= 1000 ? 'nghi' : 'thu_hut', viec, bay);
        break;
      case 'dung': {
        const khongCham = bay - Math.max(this.lanCham, this.lanGiuDoc);
        // Đã rời (vùng gần vắng đủ lâu) và không chạm; hoặc không chạm quá lâu dù radar vẫn thấy (người/vật đứng yên).
        if ((khongCham >= c.tam_biet_giay * 1000 && vangGan >= c.giu_sau_roi_giay * 1000) || khongCham >= c.tam_biet_giay * 4000) {
          this.doi('tam_biet', viec, bay);
        }
        break;
      }
      case 'tam_biet':
        if (bay - this.vaoTamBiet >= c.hien_tam_biet_giay * 1000) {
          this.ganTu = vangGan < 1000 ? bay : null;
          this.doi(vangXa < 1000 ? 'thu_hut' : 'nghi', viec, bay);
        }
        break;
    }
    return viec;
  }
}

/** Kiểu nội dung màn hình chờ luân phiên theo ngày (mục V.2): A Tin ấp hôm nay, B Tự hào của ấp, C Việc cần làm. */
export type KieuCho = 'A' | 'B' | 'C';
export const TEN_KIEU_CHO: Record<KieuCho, string> = { A: 'Tin ấp hôm nay', B: 'Tự hào của ấp', C: 'Việc cần làm' };
/** Theo ngày lịch Việt Nam: cùng một ngày mọi màn hình cùng kiểu, để so sánh giữa các ngày. */
export function kieuChoTheoNgay(ngay: string): KieuCho {
  const so = Math.floor(Date.UTC(Number(ngay.slice(0, 4)), Number(ngay.slice(5, 7)) - 1, Number(ngay.slice(8, 10))) / 86_400_000);
  return (['A', 'B', 'C'] as const)[((so % 3) + 3) % 3]!;
}
