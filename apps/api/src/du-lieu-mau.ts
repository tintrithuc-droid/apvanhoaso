import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type pg from 'pg';

/** Kết nối đã gắn phạm vi đơn vị (csdlDonVi): dữ liệu mẫu nạp vào đúng đơn vị đó. */
type NguonKetNoi = { connect(): Promise<pg.PoolClient> };

const TEP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../seed/du-lieu-mau.json');

type Nguoi = { id: string; ho_ten: string; vai_tro: string[]; ap?: string };
interface DuLieu {
  nguoi_mau: Record<string, Nguoi>;
  ap: { ma: string; ten: string; thu_tu: number; gioi_thieu?: string; vi_do?: number; kinh_do?: number; anh_bia?: string; dia_chi_nvh?: string }[];
  noi_dung: (Record<string, unknown> & { ap: string | null; trang_thai?: string; nguoi?: string; trang?: Record<string, unknown>[] })[];
  diem: (Record<string, unknown> & { ap: string | null; trang_thai?: string; nguoi?: string })[];
  san_pham: (Record<string, unknown> & { ap: string | null; diem?: string; trang_thai?: string; nguoi?: string })[];
}

/** Nạp bộ dữ liệu mẫu (một lần). Mọi bản ghi mang cờ du_lieu_mau để xóa gọn bằng xoaDuLieuMau. */
export async function napDuLieuMau(pool: NguonKetNoi, tep = TEP): Promise<string> {
  const du = JSON.parse(await readFile(tep, 'utf8')) as DuLieu;
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    // Khóa để hai lệnh nạp chạy cùng lúc không nạp trùng.
    await c.query(`SELECT pg_advisory_xact_lock(hashtext('apvhs:du-lieu-mau'))`);
    // Điều kiện don_vi_id lặp lại RLS: phòng khi lệnh chạy bằng tài khoản vượt RLS.
    const daCo = await c.query(`SELECT 1 FROM noi_dung WHERE du_lieu_mau AND don_vi_id = app_don_vi()
      UNION ALL SELECT 1 FROM diem WHERE du_lieu_mau AND don_vi_id = app_don_vi()
      UNION ALL SELECT 1 FROM san_pham WHERE du_lieu_mau AND don_vi_id = app_don_vi() LIMIT 1`);
    if (daCo.rowCount) { await c.query('ROLLBACK'); return 'Dữ liệu mẫu đã có, không nạp lại'; }

    const apId = new Map<string, number>();
    for (const a of du.ap) {
      const r = await c.query<{ id: number }>(
        `INSERT INTO ap (ma, ten, thu_tu, gioi_thieu, vi_do, kinh_do, anh_bia, dia_chi_nvh, du_lieu_mau)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
         ON CONFLICT (don_vi_id, ma) DO UPDATE SET ma = EXCLUDED.ma RETURNING id`,
        [a.ma, a.ten, a.thu_tu, a.gioi_thieu ?? '', a.vi_do ?? null, a.kinh_do ?? null, a.anh_bia ?? null, a.dia_chi_nvh ?? '']);
      apId.set(a.ma, r.rows[0]!.id);
    }
    const ap = (ma: string | null | undefined) => (ma ? apId.get(ma) ?? null : null);
    const nguoi = (k?: string) => du.nguoi_mau[k ?? 'he-thong']!.id;
    for (const n of Object.values(du.nguoi_mau)) {
      await c.query(`INSERT INTO nguoi_dung (id, ho_ten, vai_tro, ap_id) VALUES ($1, $2, $3, $4) ON CONFLICT (don_vi_id, id) DO UPDATE SET ap_id = EXCLUDED.ap_id`,
        [n.id, n.ho_ten, n.vai_tro, ap(n.ap)]);
    }
    const duyet = (tt: string) => (tt === 'da_duyet' ? nguoi('bien-tap') : tt === 'tra_lai' ? nguoi('bien-tap') : null);

    // Thời điểm giãn đều trong 10 ngày gần đây để danh sách trông tự nhiên.
    let i = 0;
    const moc = () => new Date(Date.now() - (++i) * 9 * 3600_000).toISOString();

    // Kệ của sách mẫu: xã chưa có kệ trùng tên thì thêm (không đụng kệ xã đã đặt).
    const tenKe = [...new Set(du.noi_dung.map((n) => n.ke).filter((k): k is string => typeof k === 'string'))];
    for (const [k, ten] of tenKe.entries()) {
      await c.query(`INSERT INTO ke_sach (ten, thu_tu) SELECT $1::text, $2 WHERE NOT EXISTS (SELECT 1 FROM ke_sach WHERE lower(btrim(ten)) = lower(btrim($1::text)))`, [ten, k + 1]);
    }
    for (const n of du.noi_dung) {
      const tt = n.trang_thai ?? 'da_duyet';
      const t = moc();
      const r = await c.query<{ id: number }>(
        `INSERT INTO noi_dung (loai, tieu_de, tom_tat, than_bai, ap_id, trang_thai, ly_do, nguoi_gui, nguoi_duyet, ngay_duyet,
           anh_bia, nguon, du_lieu_mau, ngay_tao, ngay_sua, tac_gia, ke_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, true, $13, $13, $14,
           (SELECT id FROM ke_sach WHERE lower(btrim(ten)) = lower(btrim($15::text)) ORDER BY id LIMIT 1)) RETURNING id`,
        [n.loai, n.tieu_de, n.tom_tat ?? '', n.than_bai ?? '', ap(n.ap), tt, n.ly_do ?? null, nguoi(n.nguoi), duyet(tt),
          tt === 'da_duyet' ? t : null, n.anh_bia ?? null, n.nguon ?? '', t, n.tac_gia ?? '', n.ke ?? null]);
      for (const [k, tr] of (n.trang ?? []).entries()) {
        await c.query('INSERT INTO sach_trang (noi_dung_id, so_trang, tieu_de, noi_dung, anh, chu_thich) VALUES ($1, $2, $3, $4, $5, $6)',
          [r.rows[0]!.id, k + 1, tr.tieu_de, tr.noi_dung, tr.anh ?? null, tr.chu_thich ?? '']);
      }
    }

    const diemId = new Map<string, number>();
    for (const d of du.diem) {
      const tt = d.trang_thai ?? 'da_duyet';
      const t = moc();
      const r = await c.query<{ id: number }>(
        `INSERT INTO diem (loai, ten, mo_ta, ap_id, dia_chi, vi_do, kinh_do, gio_mo_cua, lien_he, cong_khai_lien_he, anh_bia, nguon,
           du_lieu_mau, trang_thai, nguoi_gui, nguoi_duyet, ngay_duyet, ngay_tao, ngay_sua,
           ds_anh, noi_bat, phi_tham_quan, gui_xe, loi_xe_lan, gio_theo_ngay, duong_vao)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, true, $13, $14, $15, $16, $17, $17,
           $18, $19, $20, $21, $22, $23, $24) RETURNING id`,
        [d.loai, d.ten, d.mo_ta ?? '', ap(d.ap), d.dia_chi ?? '', d.vi_do, d.kinh_do, d.gio_mo_cua ?? '', d.lien_he ?? '',
          d.cong_khai_lien_he ?? false, d.anh_bia ?? null, d.nguon ?? '', tt, nguoi(d.nguoi), duyet(tt), tt === 'da_duyet' ? t : null, t,
          JSON.stringify(d.ds_anh ?? []), d.noi_bat ?? '', d.phi_tham_quan ?? '', d.gui_xe ?? '', d.loi_xe_lan ?? 'chua_ro',
          d.gio_theo_ngay ? JSON.stringify(d.gio_theo_ngay) : null, d.duong_vao ?? '']);
      diemId.set(d.ten as string, r.rows[0]!.id);
    }

    for (const s of du.san_pham) {
      const tt = s.trang_thai ?? 'da_duyet';
      const t = moc();
      await c.query(
        `INSERT INTO san_pham (ten, chu_the, ap_id, diem_id, hang_sao, nam_cong_nhan, mua_vu, mo_ta, gia_tham_khao, lien_he,
           cong_khai_lien_he, anh_bia, nguon, du_lieu_mau, trang_thai, nguoi_gui, nguoi_duyet, ngay_duyet, ngay_tao, ngay_sua)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, true, $14, $15, $16, $17, $18, $18)`,
        [s.ten, s.chu_the, ap(s.ap), s.diem ? diemId.get(s.diem) ?? null : null, s.hang_sao ?? null, s.nam_cong_nhan ?? null,
          s.mua_vu ?? '', s.mo_ta ?? '', s.gia_tham_khao ?? '', s.lien_he ?? '', s.cong_khai_lien_he ?? false, s.anh_bia ?? null,
          s.nguon ?? '', tt, nguoi(s.nguoi), duyet(tt), tt === 'da_duyet' ? t : null, t]);
    }
    await c.query(`INSERT INTO nhat_ky (nguoi, hanh_dong, doi_tuong, sau) VALUES ($1, 'nap_du_lieu_mau', 'he_thong:0', $2)`,
      [nguoi(), JSON.stringify({ ap: du.ap.length, noi_dung: du.noi_dung.length, diem: du.diem.length, san_pham: du.san_pham.length })]);
    await c.query('COMMIT');
    return `Đã nạp ${du.ap.length} ấp, ${du.noi_dung.length} nội dung, ${du.diem.length} điểm, ${du.san_pham.length} sản phẩm`;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** Xóa toàn bộ bản ghi gắn cờ dữ liệu mẫu (ấp mẫu chỉ xóa khi không còn dữ liệu thật tham chiếu). */
export async function xoaDuLieuMau(pool: NguonKetNoi): Promise<string> {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query(`SELECT pg_advisory_xact_lock(hashtext('apvhs:du-lieu-mau'))`);
    // Bản ghi mẫu đã được người thật sửa thì mất cờ du_lieu_mau (xem PUT quy trình duyệt), nên không bị xóa ở đây.
    const sp = (await c.query('DELETE FROM san_pham WHERE du_lieu_mau AND don_vi_id = app_don_vi()')).rowCount;
    const d = (await c.query('DELETE FROM diem WHERE du_lieu_mau AND don_vi_id = app_don_vi()')).rowCount;
    const nd = (await c.query('DELETE FROM noi_dung WHERE du_lieu_mau AND don_vi_id = app_don_vi()')).rowCount;
    // Tài khoản mẫu được giữ lại (nhật ký và người gửi còn tham chiếu) nhưng bỏ gắn ấp để xóa được ấp mẫu.
    await c.query(`UPDATE nguoi_dung SET ap_id = NULL WHERE id LIKE 'du-lieu-mau:%' AND don_vi_id = app_don_vi()`);
    const ap =(await c.query(`DELETE FROM ap a WHERE a.du_lieu_mau AND a.don_vi_id = app_don_vi()
      AND NOT EXISTS (SELECT 1 FROM noi_dung WHERE ap_id = a.id) AND NOT EXISTS (SELECT 1 FROM diem WHERE ap_id = a.id)
      AND NOT EXISTS (SELECT 1 FROM san_pham WHERE ap_id = a.id) AND NOT EXISTS (SELECT 1 FROM nguoi_dung WHERE ap_id = a.id AND id NOT LIKE 'du-lieu-mau:%')`)).rowCount;
    await c.query(`INSERT INTO nhat_ky (nguoi, hanh_dong, doi_tuong, sau) VALUES ('he-thong', 'xoa_du_lieu_mau', 'he_thong:0', $1)`,
      [JSON.stringify({ san_pham: sp, diem: d, noi_dung: nd, ap })]);
    await c.query('COMMIT');
    return `Đã xóa ${nd} nội dung, ${d} điểm, ${sp} sản phẩm, ${ap} ấp mẫu`;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
