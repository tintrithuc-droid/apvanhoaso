import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { chayMigration } from '../src/migrate.js';

const url = process.env.TEST_DATABASE_URL ?? 'postgres://apvhs@localhost:5432/apvhs_test';
const pool = new pg.Pool({ connectionString: url });
const goc = path.resolve(import.meta.dirname, '../migrations');
afterAll(async () => { await pool.end(); });

describe('nâng cấp hệ thống một đơn vị lên nhiều đơn vị', () => {
  it('dữ liệu cũ thuộc đơn vị Châu Thành, giữ realm cũ "apvhs"', async () => {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    const tam = await mkdtemp(path.join(tmpdir(), 'mig-'));
    for (const f of ['001_khoi_tao.sql', '002_ban_do_ocop_sach.sql']) await cp(path.join(goc, f), path.join(tam, f));
    await chayMigration(pool, tam);
    await pool.query(`INSERT INTO ap (ma, ten) VALUES ('nga-sau', 'Ấp Ngã Sáu');
      INSERT INTO nguoi_dung (id, ho_ten, vai_tro, ap_id) VALUES ('u1', 'Cán bộ', '{can_bo_ap}', 1);
      INSERT INTO noi_dung (loai, tieu_de, ap_id, nguoi_gui) VALUES ('tin', 'Bài cũ', 1, 'u1');
      INSERT INTO nhat_ky (nguoi, hanh_dong, doi_tuong) VALUES ('u1', 'them', 'noi_dung:1');`);
    await rm(tam, { recursive: true });
    expect(await chayMigration(pool)).toEqual(['003_nhieu_don_vi.sql', '004_danh_sach_ten_mien.sql', '005_may_tram_ocop_thong_ke.sql', '006_tep_anh.sql', '007_rang_buoc_anh_nhat_ky.sql', '008_gioi_thieu_diem.sql', '009_tuong_tac.sql', '010_ke_sach.sql']);
    const dv = (await pool.query('SELECT id, ma, realm, trang_thai FROM don_vi')).rows;
    expect(dv).toEqual([{ id: 1, ma: 'chau-thanh', realm: 'apvhs', trang_thai: 'chay_thu' }]);
    for (const b of ['ap', 'nguoi_dung', 'noi_dung', 'nhat_ky']) {
      expect((await pool.query(`SELECT count(*)::int AS n FROM ${b} WHERE don_vi_id = 1`)).rows[0].n).toBe(1);
    }
    // Xã đang chạy nhận sẵn 5 kệ sách mặc định; sách cũ chưa xếp kệ, kiểu soạn trang.
    expect((await pool.query('SELECT ten FROM ke_sach WHERE don_vi_id = 1 ORDER BY thu_tu')).rows.map((r) => r.ten))
      .toEqual(['Quê hương – Lịch sử', 'Kỹ năng số', 'Nông nghiệp – OCOP', 'Pháp luật – Đời sống', 'Thiếu nhi']);
    expect((await pool.query('SELECT ke_id, tac_gia, kieu_sach FROM noi_dung')).rows).toEqual([{ ke_id: null, tac_gia: '', kieu_sach: 'soan' }]);
  });

  it('chỉ bảng tệp có dữ liệu vẫn nâng cấp được', async () => {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    const tam = await mkdtemp(path.join(tmpdir(), 'mig-'));
    for (const f of ['001_khoi_tao.sql', '002_ban_do_ocop_sach.sql']) await cp(path.join(goc, f), path.join(tam, f));
    await chayMigration(pool, tam);
    await pool.query(`INSERT INTO tep (s3_key, loai, kich_co) VALUES ('a/b.jpg', 'image/jpeg', 10)`);
    await rm(tam, { recursive: true });
    await chayMigration(pool);
    expect((await pool.query('SELECT don_vi_id FROM tep')).rows).toEqual([{ don_vi_id: 1 }]);
  });

  it('hệ thống mới tinh: không tự tạo đơn vị nào', async () => {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await chayMigration(pool);
    expect((await pool.query('SELECT count(*)::int AS n FROM don_vi')).rows[0].n).toBe(0);
  });
});
