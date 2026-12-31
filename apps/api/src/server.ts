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
// Kết nối rỗi bị CSDL đóng (khởi động lại PostgreSQL, sao lưu, mạng chập chờn): pool tự bỏ kết nối hỏng và mở kết nối mới.
// Không bắt sự kiện này thì Node coi là lỗi không xử lý và thoát hẳn tiến trình API.
let ghiLoiCsdl: (e: Error) => void = (e) => console.error('Kết nối CSDL rỗi bị đóng:', e.message);
pool.on('error', (e) => ghiLoiCsdl(e));
await kiemTaiKhoanCsdl(pool);
const app = await taoUngDung({
  pool,
  xacThuc: { oidcGoc: ch.oidcGoc, audience: ch.oidcAudience },
  donVi: { tenMienGoc: ch.tenMienGoc, donViMacDinh: ch.donViMacDinh },
  capPhat: ch.kcCapPhat ? taoCapPhatKeycloak({ goc: ch.oidcGoc, ...ch.kcCapPhat }) : capPhatChuaCauHinh,
  corsOrigins: ch.corsOrigins,
  // Tài liệu API liệt kê mọi tuyến (kể cả quản trị): chỉ công bố khi chủ động bật.
  taiLieuApi: process.env.MO_TAI_LIEU_API === '1',
  logger: { level: ch.logLevel },
  chiDuong: ch.chiDuong,
  giongDocUrl: ch.giongDocUrl,
});
ghiLoiCsdl = (e) => app.log.warn({ err: e }, 'Kết nối CSDL rỗi bị đóng, sẽ mở kết nối mới');
const dung = async () => { await app.close(); await pool.end(); process.exit(0); };
process.on('SIGTERM', dung);
process.on('SIGINT', dung);
await app.listen({ port: ch.port, host: ch.host });
