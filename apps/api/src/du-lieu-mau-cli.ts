import pg from 'pg';
import { csdlDonVi } from './csdl.js';
import { napDuLieuMau, xoaDuLieuMau } from './du-lieu-mau.js';
import { chayMigration } from './migrate.js';

const [lenh, ma = process.env.DON_VI_MAC_DINH] = process.argv.slice(2);
if ((lenh !== 'nap' && lenh !== 'xoa') || !ma) {
  console.error('Dùng: node dist/du-lieu-mau-cli.js nap|xoa <mã đơn vị>   (ví dụ: nap chau-thanh)');
  process.exit(2);
}
const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
if (!url) throw new Error('Thiếu DATABASE_URL');
const pool = new pg.Pool({ connectionString: url });
await chayMigration(pool);
const dv = (await pool.query<{ id: number }>('SELECT id FROM don_vi WHERE ma = $1', [ma])).rows[0];
if (!dv) {
  console.error(`Không có đơn vị mã "${ma}". Tạo đơn vị trên cổng nhà sản xuất trước.`);
  process.exit(1);
}
const db = csdlDonVi(pool, dv.id);
console.log(lenh === 'nap' ? await napDuLieuMau(db) : await xoaDuLieuMau(db));
await pool.end();
