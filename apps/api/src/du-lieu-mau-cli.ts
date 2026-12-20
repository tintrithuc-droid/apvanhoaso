import pg from 'pg';
import { napDuLieuMau, xoaDuLieuMau } from './du-lieu-mau.js';
import { chayMigration } from './migrate.js';

const lenh = process.argv[2];
if (lenh !== 'nap' && lenh !== 'xoa') {
  console.error('Dùng: node dist/du-lieu-mau-cli.js nap | xoa');
  process.exit(2);
}
const url = process.env.DATABASE_URL;
if (!url) throw new Error('Thiếu DATABASE_URL');
const pool = new pg.Pool({ connectionString: url });
await chayMigration(pool);
console.log(lenh === 'nap' ? await napDuLieuMau(pool) : await xoaDuLieuMau(pool));
await pool.end();
