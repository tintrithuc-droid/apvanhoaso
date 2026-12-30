import { catVua, mauBia, type MatGiay } from './logic';

export interface TrangNguon { so_trang: number; tieu_de: string; noi_dung: string; anh: string | null; chu_thich: string }
export interface SachDoc {
  id: number; tieu_de: string; tac_gia?: string; kieu_sach?: 'soan' | 'anh'; anh_bia: string | null; trang: TrangNguon[];
}

const tao = <K extends keyof HTMLElementTagNameMap>(the: K, lop?: string, chu?: string) => {
  const e = document.createElement(the);
  if (lop) e.className = lop;
  if (chu !== undefined) e.textContent = chu;
  return e;
};

/** Bìa trước: ảnh bìa nếu có, không thì bìa màu có tựa và tác giả (không để bìa trống). */
export function taoBia(s: Pick<SachDoc, 'id' | 'tieu_de' | 'tac_gia' | 'anh_bia'>, lop = 'ls-bia-chu'): HTMLElement {
  if (s.anh_bia) {
    const img = tao('img', 'ls-bia-anh');
    img.src = s.anh_bia; img.alt = ''; img.decoding = 'async';
    return img;
  }
  const b = tao('div', lop);
  b.style.setProperty('--mau-bia', mauBia(s.id));
  if (s.tac_gia) b.append(tao('em', undefined, s.tac_gia));
  b.append(tao('span', undefined, s.tieu_de), tao('b', undefined, '❦'));
  return b;
}

/** Tách đoạn: dòng trống ngăn đoạn; xuống dòng đơn giữ nguyên (thơ, ca dao). */
export const tachDoan = (s: string) => s.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/).map((d) => d.trim()).filter(Boolean);

export interface KetQuaDan { phanTu: HTMLElement[]; mat: MatGiay[] }

/**
 * Dàn sách thành các mặt giấy cố định kích thước: bìa, các trang nội dung, (trang trắng cho chẵn), bìa sau.
 * Trang soạn dài hơn một mặt giấy thì chia sang mặt sau, cắt tại ranh giới từ (đo thật trên trang, nên đúng cả khi bật Chữ to).
 * Các phần tử được gắn tạm vào `noi` (đã có kích thước chữ của sách) để đo.
 */
export function danTrang(s: SachDoc, noi: HTMLElement, kt: { w: number; h: number }, chanBiaSau: string): KetQuaDan {
  const phanTu: HTMLElement[] = [];
  const mat: MatGiay[] = [];
  const tongTrang = s.trang.length;
  const moMat = (loai: MatGiay['loai'], trang: number, lop = '') => {
    const p = tao('div', `ls-trang ${lop}`.trim());
    p.style.width = `${kt.w}px`; p.style.height = `${kt.h}px`;
    if (loai === 'bia' || loai === 'bia_sau') p.dataset.density = 'hard';
    noi.append(p);
    phanTu.push(p);
    const m: MatGiay = { loai, trang, vanBan: '' };
    mat.push(m);
    return { p, m };
  };

  const bia = moMat('bia', 0, 'ls-mat-bia');
  bia.p.append(taoBia(s));
  bia.m.vanBan = [s.tieu_de, s.tac_gia].filter(Boolean).join('. ');

  for (const tr of s.trang) {
    if (s.kieu_sach === 'anh') {
      const { p, m } = moMat('noi', tr.so_trang, 'ls-trang-anh');
      if (tr.anh) { const img = tao('img'); img.src = tr.anh; img.alt = `Trang ${tr.so_trang}`; img.loading = 'lazy'; img.decoding = 'async'; p.append(img); }
      m.vanBan = tr.noi_dung;
      continue;
    }
    let cur = moMat('noi', tr.so_trang);
    let than = tao('div', 'ls-noi');
    cur.p.append(than, tao('div', 'ls-chan-trang', `— ${tr.so_trang} —`));
    const tran = () => than.scrollHeight > than.clientHeight + 1;
    const matMoi = () => {
      cur = moMat('noi', tr.so_trang);
      than = tao('div', 'ls-noi');
      cur.p.append(than, tao('div', 'ls-chan-trang', `— ${tr.so_trang} —`));
    };
    const ghiChu = (c: string) => { cur.m.vanBan = cur.m.vanBan ? `${cur.m.vanBan} ${c}` : c; };
    if (tr.anh) {
      const f = tao('figure');
      const img = tao('img'); img.src = tr.anh; img.alt = tr.chu_thich || tr.tieu_de; img.decoding = 'async';
      f.append(img);
      if (tr.chu_thich) f.append(tao('figcaption', undefined, tr.chu_thich));
      than.append(f);
    }
    if (tr.tieu_de) {
      const h = tao('h3', undefined, tr.tieu_de);
      than.append(h);
      // Tựa trang không đứng trơ trọi cuối mặt giấy: cần chỗ cho ít nhất một dòng chữ theo sau.
      const thu = tao('p', undefined, 'Mẫu');
      than.append(thu);
      const khongVua = tran();
      thu.remove();
      if (khongVua && than.childElementCount > 1) { h.remove(); matMoi(); than.append(h); }
      ghiChu(`${tr.tieu_de.trim().replace(/[.:!?]+$/, '')}.`);
    }
    for (const [k, doan] of tachDoan(tr.noi_dung).entries()) {
      let conLai = doan;
      let tiep = false;
      for (let lan = 0; conLai && lan < 200; lan++) {
        const p = tao('p', tiep ? 'ls-tiep' : k === 0 && !tr.tieu_de ? 'ls-dau' : undefined, conLai);
        than.append(p);
        if (!tran()) { ghiChu(conLai); conLai = ''; break; }
        const [dau, sau] = catVua(conLai, (x) => { p.textContent = x; return !tran(); });
        if (!dau) {
          p.remove();
          if (than.childElementCount === 0) { p.textContent = conLai; than.append(p); ghiChu(conLai); conLai = ''; break; }
          matMoi(); tiep = false;
          continue;
        }
        p.textContent = dau;
        ghiChu(dau);
        conLai = sau;
        if (conLai) { matMoi(); tiep = true; }
      }
    }
  }
  // StPageFlip (showCover): bìa trước đứng riêng bên phải, bìa sau đứng riêng: tổng số mặt phải chẵn.
  if ((phanTu.length + 1) % 2 === 1) moMat('trong', tongTrang, 'ls-mat-trong');
  const sau = moMat('bia_sau', tongTrang, 'ls-mat-bia');
  const bs = tao('div', 'ls-bia-sau');
  bs.append(tao('div', 'ls-bia-sau-dau', s.tieu_de), tao('div', undefined, chanBiaSau));
  sau.p.append(bs);
  return { phanTu, mat };
}
