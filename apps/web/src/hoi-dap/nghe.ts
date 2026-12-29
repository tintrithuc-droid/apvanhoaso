/**
 * Nhận giọng nói tiếng Việt bằng bộ nhận giọng có sẵn của trình duyệt (Web Speech API).
 * - Chỉ nghe khi người dùng chạm nút, tự dừng khi người nói ngừng; không nghe liên tục.
 * - Hệ thống của xã không nhận, không lưu tiếng nói: chỉ nhận lại dòng chữ trình duyệt trả về, và dòng chữ này cũng không gửi đi đâu.
 * - Trình duyệt gửi tiếng nói tới dịch vụ nhận giọng của hãng (Google trên Chrome, Apple trên Safari) và trả lại chữ.
 */

interface KetQuaNghe { readonly isFinal: boolean; readonly length: number; [i: number]: { transcript: string; confidence: number } }
interface SuKienNghe { resultIndex: number; results: { length: number; [i: number]: KetQuaNghe } }
interface BoNhanGiong {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number; processLocally?: boolean;
  onresult: ((e: SuKienNghe) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
  onspeechstart?: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
interface LopNhanGiong { new (): BoNhanGiong }

const lop = (): LopNhanGiong | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: LopNhanGiong; webkitSpeechRecognition?: LopNhanGiong };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
export const coTheNghe = () => lop() !== null;

/**
 * 'tren_may': tiếng nói xử lý ngay trên điện thoại; 'dich_vu': qua dịch vụ nhận giọng của trình duyệt.
 * Chưa dò bộ nhận giọng trên máy (SpeechRecognition.available): hàm này còn mới, đã làm sập thẻ trình duyệt Chromium 159
 * khi máy không có dịch vụ nhận giọng. Bản thử dùng dịch vụ của trình duyệt; bật lại khi hàm ổn định.
 */
export type CachNghe = 'tren_may' | 'dich_vu';
export async function cachNghe(): Promise<CachNghe | null> {
  return lop() ? 'dich_vu' : null;
}

export const LOI_NGHE: Record<string, string> = {
  'not-allowed': 'Điện thoại chưa cho dùng micro. Anh/chị bấm vào biểu tượng ổ khóa cạnh địa chỉ trang, cho phép Micro rồi chạm lại.',
  'service-not-allowed': 'Trình duyệt chưa cho nhận giọng nói. Anh/chị thử bằng Chrome (Android) hoặc Safari (iPhone), hoặc gõ câu hỏi.',
  'no-speech': 'Chưa nghe thấy tiếng. Anh/chị chạm nút rồi nói gần điện thoại hơn.',
  'audio-capture': 'Không mở được micro. Anh/chị kiểm tra micro hoặc tắt ứng dụng khác đang dùng micro.',
  network: 'Cần có mạng để nhận giọng nói. Anh/chị kiểm tra mạng hoặc gõ câu hỏi.',
  'language-not-supported': 'Điện thoại này chưa nhận được giọng tiếng Việt. Anh/chị gõ câu hỏi bên dưới.',
};

export interface PhienNghe { dung(): void; huy(): void }

/** Bắt đầu nghe một câu. tam: chữ đang nghe được; xong: các bản nghe (tốt nhất trước); loi: mã lỗi; ket: luôn gọi khi phiên đóng. */
export function batDauNghe(o: { tam: (chu: string) => void; xong: (ban: string[]) => void; loi: (ma: string) => void; ket: () => void; tren_may?: boolean }): PhienNghe | null {
  const L = lop();
  if (!L) return null;
  const r = new L();
  r.lang = 'vi-VN';
  r.continuous = false;
  r.interimResults = true;
  r.maxAlternatives = 3;
  if (o.tren_may) r.processLocally = true;
  let daXong = false;
  r.onresult = (e) => {
    let tam = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const kq = e.results[i]!;
      if (kq.isFinal) {
        const ban: string[] = [];
        for (let j = 0; j < kq.length; j++) if (kq[j]?.transcript.trim()) ban.push(kq[j]!.transcript.trim());
        if (ban.length && !daXong) { daXong = true; o.xong(ban); }
      } else tam += kq[0]?.transcript ?? '';
    }
    if (tam && !daXong) o.tam(tam);
  };
  r.onerror = (e) => { if (e.error !== 'aborted') o.loi(e.error); };
  r.onend = () => o.ket();
  try { r.start(); } catch { o.loi('audio-capture'); o.ket(); return null; }
  return { dung: () => r.stop(), huy: () => r.abort() };
}
