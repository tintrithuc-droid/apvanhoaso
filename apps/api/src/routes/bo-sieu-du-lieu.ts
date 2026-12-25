/**
 * Bỏ siêu dữ liệu ảnh (EXIF có thể chứa vị trí GPS, tên máy, giờ chụp; XMP; chú thích) trước khi lưu và công khai.
 * Chỉ cắt các khối siêu dữ liệu, không giải mã lại điểm ảnh nên ảnh giữ nguyên chất lượng.
 * Cấu trúc tệp hỏng hoặc lạ thì trả null để từ chối ảnh.
 */
export function boSieuDuLieu(b: Buffer, kieu: 'image/jpeg' | 'image/png' | 'image/webp'): Buffer | null {
  try {
    if (kieu === 'image/jpeg') return jpeg(b);
    if (kieu === 'image/png') return png(b);
    return webp(b);
  } catch {
    return null;
  }
}

function jpeg(b: Buffer): Buffer | null {
  const phan: Buffer[] = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1]!;
    if (m === 0xff) { i++; continue; } // byte đệm
    if (m === 0xda) { phan.push(b.subarray(i)); return Buffer.concat(phan); } // bắt đầu dữ liệu ảnh: giữ nguyên phần còn lại
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { phan.push(b.subarray(i, i + 2)); i += 2; continue; }
    const dai = b.readUInt16BE(i + 2);
    if (dai < 2 || i + 2 + dai > b.length) return null;
    // APP1 (EXIF/XMP), APP3–APP15 (siêu dữ liệu riêng của hãng), COM (chú thích): bỏ. Giữ APP0 (JFIF), APP2 (hồ sơ màu ICC), APP14 (Adobe, cần để giải mã màu).
    const bo = m === 0xe1 || m === 0xfe || (m >= 0xe3 && m <= 0xef && m !== 0xee);
    if (!bo) phan.push(b.subarray(i, i + 2 + dai));
    i += 2 + dai;
  }
  return null;
}

const PNG_BO = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME']);
function png(b: Buffer): Buffer | null {
  const phan: Buffer[] = [b.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= b.length) {
    const dai = b.readUInt32BE(i);
    const loai = b.toString('latin1', i + 4, i + 8);
    const het = i + 12 + dai;
    if (het > b.length) return null;
    if (!PNG_BO.has(loai)) phan.push(b.subarray(i, het));
    i = het;
    if (loai === 'IEND') return Buffer.concat(phan);
  }
  return null;
}

function webp(b: Buffer): Buffer | null {
  if (b.length < 12) return null;
  const phan: Buffer[] = [];
  let i = 12;
  let vp8x: Buffer | null = null;
  while (i + 8 <= b.length) {
    const loai = b.toString('latin1', i, i + 4);
    const dai = b.readUInt32LE(i + 4);
    const het = i + 8 + dai + (dai & 1);
    if (i + 8 + dai > b.length) return null;
    const khoi = Buffer.from(b.subarray(i, Math.min(het, b.length)));
    if (loai === 'VP8X') vp8x = khoi;
    if (loai !== 'EXIF' && loai !== 'XMP ') phan.push(khoi);
    i = het;
  }
  // Cờ trong VP8X báo có EXIF (0x08) và XMP (0x04): xóa cờ vì đã bỏ khối.
  if (vp8x) vp8x[8] = vp8x[8]! & ~0x0c;
  const than = Buffer.concat(phan);
  const dau = Buffer.alloc(12);
  dau.write('RIFF', 0, 'latin1');
  dau.writeUInt32LE(than.length + 4, 4);
  dau.write('WEBP', 8, 'latin1');
  return Buffer.concat([dau, than]);
}
