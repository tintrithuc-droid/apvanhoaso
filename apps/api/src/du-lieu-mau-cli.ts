import pg from 'pg';
import { csdlDonVi, kiemTaiKhoanCsdl } from './csdl.js';
import { napDuLieuMau, xoaDuLieuMau } from './du-lieu-mau.js';
import { chayMigration } from './migrate.js';

const [lenh, ma = process.env.DON_VI_MAC_DINH] = process.argv.slice(2);
if ((lenh !== 'nap' && lenh !== 'xoa') || !ma) {
  console.error('Dùng: node dist/du-lieu-mau-cli.js nap|xoa <mã đơn vị>   (ví dụ: nap chau-thanh)');
  process.exit(2);
}
const url = process.env.DATABASE_URL;
if (!url) throw new Error('Thiếu DATABASE_URL');
// Migration bằng tài khoản chủ sở hữu; nạp/xóa bằng tài khoản thường của API để RLS giữ đúng phạm vi đơn vị.
const poolMigration = new pg.Pool({ connectionString: process.env.MIGRATION_DATABASE_URL || url, max: 1 });
await chayMigration(poolMigration);
await poolMigration.end();
const pool = new pg.Pool({ connectionString: url });
await kiemTaiKhoanCsdl(pool);
const dv = (await pool.query<{ id: number }>('SELECT id FROM nhan_dien_don_vi($1, NULL)', [ma])).rows[0];
if (!dv) {
  console.error(`Không có đơn vị mã "${ma}". Tạo đơn vị trên cổng nhà sản xuất trước.`);
  process.exit(1);
}
const db = csdlDonVi(pool, dv.id);
console.log(lenh === 'nap' ? await napDuLieuMau(db) : await xoaDuLieuMau(db));
await pool.end();
