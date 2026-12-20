import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import type pg from 'pg';

const THU_MUC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../migrations');

/** Chạy các tệp NNN_*.sql chưa áp dụng, mỗi tệp trong một giao dịch. Trả về danh sách đã chạy. */
export async function chayMigration(pool: pg.Pool, thuMuc = THU_MUC): Promise<string[]> {
  const c = await pool.connect();
  try {
    await c.query('SELECT pg_advisory_lock(727001)');
    await c.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      ten text PRIMARY KEY, ngay_chay timestamptz NOT NULL DEFAULT now())`);
    const daChay = new Set((await c.query<{ ten: string }>('SELECT ten FROM schema_migrations')).rows.map((r) => r.ten));
    const tep = (await readdir(thuMuc)).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();
    const moi: string[] = [];
    for (const f of tep) {
      if (daChay.has(f)) continue;
      const sql = await readFile(path.join(thuMuc, f), 'utf8');
      await c.query('BEGIN');
      try {
        await c.query(sql);
        await c.query('INSERT INTO schema_migrations (ten) VALUES ($1)', [f]);
        await c.query('COMMIT');
        moi.push(f);
      } catch (e) {
        await c.query('ROLLBACK');
        throw new Error(`Migration ${f} lỗi: ${(e as Error).message}`);
      }
    }
    return moi;
  } finally {
    await c.query('SELECT pg_advisory_unlock(727001)').catch(() => {});
    c.release();
  }
}
