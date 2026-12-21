/** Ngày giờ theo giờ Việt Nam, dù máy đặt múi giờ nào. */
const MUI_GIO = 'Asia/Ho_Chi_Minh';
export function ngayVN(iso: string | null | undefined, kieu: 'ngan' | 'dai' = 'ngan', n: 'vi' | 'en' = 'vi') {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString(n === 'en' ? 'en-GB' : 'vi-VN', kieu === 'dai'
    ? { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: MUI_GIO }
    : { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: MUI_GIO });
}
export function gioVN(d: Date) {
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: MUI_GIO });
}
/** Thứ trong tuần theo giờ Việt Nam: 1 = Thứ Hai … 7 = Chủ nhật (giống cột ngay_trong_tuan). */
export function thuVN(d: Date): number {
  const s = d.toLocaleDateString('en-US', { weekday: 'short', timeZone: MUI_GIO });
  return ({ Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 } as Record<string, number>)[s] ?? 1;
}
/** Ngày dạng YYYY-MM-DD và giờ HH:MM theo giờ Việt Nam. */
export function ngayGioVN(d: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: MUI_GIO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(d).map((x) => [x.type, x.value]));
  const gio = p.hour === '24' ? '00' : p.hour;
  return { ngay: `${p.year}-${p.month}-${p.day}`, gio: `${gio}:${p.minute}` };
}

/** Tách thân bài thành đoạn văn (mỗi dòng một đoạn). */
export const doanVan = (s: string) => s.split(/\n+/).map((x) => x.trim()).filter(Boolean);

/** Đường dẫn chỉ đường: ứng dụng bản đồ trên điện thoại tự mở. */
export const duongChiDuong = (vi: number, kinh: number) => `https://www.google.com/maps/dir/?api=1&destination=${vi},${kinh}`;

/** Video: chỉ nhúng tệp video trực tiếp (mp4, webm) cùng máy chủ hoặc https; trang ngoài thì mở liên kết. */
export function timVideo(thanBai: string): { tep?: string; lien?: string } {
  const url = thanBai.match(/https?:\/\/\S+|\/api\/v1\/tep\/\S+/)?.[0];
  if (!url) return {};
  if (/\.(mp4|webm)(\?|$)/i.test(url)) return { tep: url };
  return url.startsWith('https://') ? { lien: url } : {};
}

// ---------------- Đọc to bằng giọng tiếng Việt có sẵn trên máy ----------------
export function coTheDoc() { return typeof window !== 'undefined' && 'speechSynthesis' in window; }
export function docTo(vanBan: string, amLuong = 1, xong?: () => void) {
  if (!coTheDoc()) return false;
  const s = window.speechSynthesis;
  s.cancel();
  // Chia câu để trình đọc không bị ngắt với bài dài (một số máy Android giới hạn độ dài).
  const cau = vanBan.match(/[^.!?\n]+[.!?]?/g)?.map((c) => c.trim()).filter(Boolean) ?? [vanBan];
  const giong = s.getVoices().find((v) => v.lang.toLowerCase().startsWith('vi'));
  cau.forEach((c, i) => {
    const u = new SpeechSynthesisUtterance(c);
    u.lang = 'vi-VN'; u.rate = 0.95; u.volume = Math.max(0, Math.min(1, amLuong));
    if (giong) u.voice = giong;
    if (i === cau.length - 1 && xong) u.onend = xong;
    s.speak(u);
  });
  return true;
}
export function dungDoc() { if (coTheDoc()) window.speechSynthesis.cancel(); }
