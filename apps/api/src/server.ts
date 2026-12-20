import pg from 'pg';
import { taoUngDung } from './app.js';
import { docCauHinh } from './config.js';
import { kiemTaiKhoanCsdl } from './csdl.js';
import { capPhatChuaCauHinh, taoCapPhatKeycloak } from './keycloak-cap-phat.js';
import { chayMigration } from './migrate.js';

const ch = docCauHinh();
// Migration chạy bằng tài khoản chủ sở hữu bảng; API chạy bằng tài khoản thường để RLS có hiệu lực.
const poolMigration = new pg.Pool({ connectionString: ch.migrationDatabaseUrl, max: 1 });
await chayMigration(poolMigration);
await poolMigration.end();

const pool = new pg.Pool({ connectionString: ch.databaseUrl, max: 10 });
await kiemTaiKhoanCsdl(pool);
const app = await taoUngDung({
  pool,
  xacThuc: { oidcGoc: ch.oidcGoc, audience: ch.oidcAudience },
  donVi: { tenMienGoc: ch.tenMienGoc, donViMacDinh: ch.donViMacDinh },
  capPhat: ch.kcCapPhat ? taoCapPhatKeycloak({ goc: ch.oidcGoc, ...ch.kcCapPhat }) : capPhatChuaCauHinh,
  corsOrigins: ch.corsOrigins,
  logger: { level: ch.logLevel },
});
const dung = async () => { await app.close(); await pool.end(); process.exit(0); };
process.on('SIGTERM', dung);
process.on('SIGINT', dung);
await app.listen({ port: ch.port, host: ch.host });
