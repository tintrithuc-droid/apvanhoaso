import pg from 'pg';
import { taoUngDung } from './app.js';
import { docCauHinh } from './config.js';
import { chayMigration } from './migrate.js';

const ch = docCauHinh();
const pool = new pg.Pool({ connectionString: ch.databaseUrl, max: 10 });
await chayMigration(pool);
const app = await taoUngDung({
  pool,
  xacThuc: { issuer: ch.oidcIssuer, audience: ch.oidcAudience },
  corsOrigins: ch.corsOrigins,
  logger: { level: ch.logLevel },
});
const dung = async () => { await app.close(); await pool.end(); process.exit(0); };
process.on('SIGTERM', dung);
process.on('SIGINT', dung);
await app.listen({ port: ch.port, host: ch.host });
