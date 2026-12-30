/** Bộ biểu tượng nét (stroke) đồng bộ, 24×24, luôn kèm chữ hoặc aria-hidden. */
const D: Record<string, string> = {
  tongQuan: 'M3 13h8V3H3zM13 21h8V11h-8zM13 3v6h8V3zM3 21h8v-6H3z',
  hangCho: 'M12 8v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  noiDung: 'M4 4h16v16H4zM8 8h8M8 12h8M8 16h5',
  sach: 'M3 5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v16a2 2 0 0 0-2-2H3zM21 5a2 2 0 0 0-2-2h-5a2 2 0 0 0-2 2v16a2 2 0 0 1 2-2h7z',
  diem: 'M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5',
  sanPham: 'M20 7l-8-4-8 4v10l8 4 8-4zM4 7l8 4 8-4M12 11v10',
  ap: 'M3 21V9l9-6 9 6v12M9 21v-7h6v7',
  nhatKy: 'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v0a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2M9 12h6M9 16h4',
  them: 'M12 5v14M5 12h14',
  sua: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  xoa: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  gui: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
  duyet: 'M5 12l5 5L20 7',
  traLai: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  go: 'M18.4 5.6L5.6 18.4M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  xem: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  ngoai: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  trai: 'M15 18l-6-6 6-6',
  phai: 'M9 18l6-6-6-6',
  len: 'M18 15l-6-6-6 6',
  xuong: 'M6 9l6 6 6-6',
  canhBao: 'M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0',
  dangXuat: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  sao: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z',
  dong: 'M18 6L6 18M6 6l12 12',
  menu: 'M4 6h16M4 12h16M4 18h16',
  manHinh: 'M6 2h12a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM10 19h4',
  lich: 'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4',
  giaoDien: 'M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.6 0-1.2-1-1.4-1-2.4 0-.9.7-1.5 1.6-1.5H17a4 4 0 0 0 4-4c0-4.7-4-8.5-9-8.5zM7.5 11a1 1 0 1 0 0-2 1 1 0 0 0 0 2M12 7.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2M16.5 11a1 1 0 1 0 0-2 1 1 0 0 0 0 2',
  thongKe: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  tuyen: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4M18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4M6 15V9a4 4 0 0 1 4-4h6M18 9v6a4 4 0 0 1-4 4H8',
  deNghi: 'M4 4h16v12H8l-4 4zM8 9h8M8 12h5',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2v2h-2zM18 14h2v2h-2z',
  taiVe: 'M12 4v12M7 11l5 5 5-5M4 20h16',
  taiLen: 'M12 20V8M7 13l5-5 5 5M4 4h16',
  hoiDap: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
};
export type TenBieuTuong = keyof typeof D;
export function BieuTuong({ ten, co = 20 }: { ten: TenBieuTuong; co?: number }) {
  return (
    <svg width={co} height={co} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={D[ten]} /></svg>
  );
}
