import pg from 'pg';
import { chayMigration } from './migrate.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('Thiếu DATABASE_URL');
const pool = new pg.Pool({ connectionString: url });
const moi = await chayMigration(pool);
console.log(moi.length ? `Đã chạy: ${moi.join(', ')}` : 'Cơ sở dữ liệu đã mới nhất');
await pool.end();
