import pg from 'pg';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { taoUngDung, type TuyChonUngDung } from '../src/app.js';
import { csdlDonVi, kiemTaiKhoanCsdl } from '../src/csdl.js';
import { LoiKhongCoTaiKhoan, LoiTrungTaiKhoan, type CapPhatRealm, type TaiKhoanDonVi, type YeuCauTaiKhoan, type YeuCauTaoRealm } from '../src/keycloak-cap-phat.js';
import { chayMigration } from '../src/migrate.js';

export const OIDC_GOC = 'https://auth.vi-du.test';
export const ISSUER = `${OIDC_GOC}/realms/apvhs-chau-thanh`;
export const AUD = 'apvhs-api';
export const TEN_MIEN_GOC = 'apvanhoaso.test';
/** Tài khoản CSDL thường của API trong kiểm thử: không superuser, không BYPASSRLS, nên RLS có hiệu lực. */
const VAI_UNG_DUNG = 'apvhs_ung_dung_kt';

export async function dungMoiTruong(them: Pick<TuyChonUngDung, 'chiDuong' | 'giongDocUrl'> = {}) {
  const url = process.env.TEST_DATABASE_URL ?? 'postgres://apvhs@localhost:5432/apvhs_test';
  const pool = new pg.Pool({ connectionString: url });
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await chayMigration(pool);
  await pool.query(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${VAI_UNG_DUNG}') THEN
        CREATE ROLE ${VAI_UNG_DUNG} LOGIN PASSWORD 'kiem-thu' NOSUPERUSER NOBYPASSRLS;
      END IF; END $$;
    GRANT USAGE ON SCHEMA public TO ${VAI_UNG_DUNG};
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${VAI_UNG_DUNG};
    GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO ${VAI_UNG_DUNG};`);
  // Hai đơn vị để kiểm tra tách dữ liệu.
  const dv = (await pool.query<{ id: number; ma: string }>(`INSERT INTO don_vi (ma, ten, tinh, realm) VALUES
      ('chau-thanh', 'Xã Châu Thành', 'Thành phố Cần Thơ', 'apvhs-chau-thanh'),
      ('vi-thanh', 'Phường Vị Thanh', 'Thành phố Cần Thơ', 'apvhs-vi-thanh') RETURNING id, ma`)).rows;
  const idDonVi = Object.fromEntries(dv.map((r) => [r.ma, r.id])) as Record<'chau-thanh' | 'vi-thanh', number>;

  const u = new URL(url);
  u.username = VAI_UNG_DUNG;
  u.password = 'kiem-thu';
  const poolUngDung = new pg.Pool({ connectionString: u.toString() });
  await kiemTaiKhoanCsdl(poolUngDung);

  const capPhat = {
    da: [] as { lenh: string; yc: unknown }[],
    loi: null as Error | null,
    async taoRealm(yc: YeuCauTaoRealm) {
      this.da.push({ lenh: 'tao', yc });
      if (this.loi) throw this.loi;
      return { daGuiThu: true };
    },
    async xoaRealm(realm: string) { this.da.push({ lenh: 'xoa', yc: realm }); },
    async capNhatNguon(realm: string, nguon: string[]) { this.da.push({ lenh: 'nguon', yc: { realm, nguon } }); },
    taiKhoan: [] as TaiKhoanDonVi[],
    async dsTaiKhoan(realm: string) { this.da.push({ lenh: 'ds_tk', yc: realm }); return this.taiKhoan; },
    async taoTaiKhoan(realm: string, yc: YeuCauTaiKhoan) {
      this.da.push({ lenh: 'tao_tk', yc: { realm, ...yc } });
      if (this.taiKhoan.some((t) => t.ten_dang_nhap === yc.tenDangNhap)) throw new LoiTrungTaiKhoan('Tên đăng nhập đã có');
      const id = `00000000-0000-4000-8000-${String(this.taiKhoan.length + 1).padStart(12, '0')}`;
      this.taiKhoan.push({ id, ten_dang_nhap: yc.tenDangNhap, ho_ten: yc.hoTen, email: yc.email ?? null, bat: true,
        vai_tro: yc.vaiTro, ap_ma: yc.apMa ?? null, viec_can_lam: ['UPDATE_PASSWORD', 'CONFIGURE_TOTP'], ngay_tao: null });
      return { id, matKhauTam: 'TamThoi123456' };
    },
    async datLaiMatKhau(realm: string, id: string) {
      this.da.push({ lenh: 'dat_lai', yc: { realm, id } });
      if (!this.taiKhoan.some((t) => t.id === id)) throw new LoiKhongCoTaiKhoan('Không tìm thấy tài khoản');
      return { matKhauTam: 'MoiTam1234567' };
    },
    async batTatTaiKhoan(realm: string, id: string, bat: boolean) {
      this.da.push({ lenh: 'bat_tat', yc: { realm, id, bat } });
      const t = this.taiKhoan.find((x) => x.id === id);
      if (!t) throw new LoiKhongCoTaiKhoan('Không tìm thấy tài khoản');
      t.bat = bat;
    },
  } satisfies CapPhatRealm & Record<string, unknown>;

  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  const app = await taoUngDung({
    pool: poolUngDung,
    xacThuc: { oidcGoc: OIDC_GOC, audience: AUD, khoa: createLocalJWKSet({ keys: [jwk] }) },
    donVi: { tenMienGoc: TEN_MIEN_GOC, donViMacDinh: 'chau-thanh' },
    capPhat,
    ...them,
  });
  app.addHook('onClose', async () => { await poolUngDung.end(); });
  const khac = await generateKeyPair('RS256');

  async function token(sub: string, roles: string[], tc: { ap_ma?: string; iss?: string; realm?: string; aud?: string; khoaLa?: boolean; het?: string } = {}) {
    return new SignJWT({ realm_access: { roles }, name: `Người ${sub}`, ...(tc.ap_ma ? { ap_ma: tc.ap_ma } : {}) })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setSubject(sub).setIssuer(tc.iss ?? (tc.realm ? `${OIDC_GOC}/realms/${tc.realm}` : ISSUER)).setAudience(tc.aud ?? AUD)
      .setIssuedAt().setExpirationTime(tc.het ?? '5m')
      .sign(tc.khoaLa ? khac.privateKey : privateKey);
  }
  /** Token tùy biến trường (azp…) hoặc không có hạn, để thử các ca xác thực đặc biệt. */
  async function tokenTuy(them: Record<string, unknown>, tc: { khongHan?: boolean } = {}) {
    let j = new SignJWT({ realm_access: { roles: ['quan_tri_xa'] }, name: 'Người tùy biến', ...them })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setSubject('tuy-bien').setIssuer(ISSUER).setAudience(AUD).setIssuedAt();
    if (!tc.khongHan) j = j.setExpirationTime('5m');
    return j.sign(privateKey);
  }
  /** Kết nối trong phạm vi Châu Thành (dùng để nạp dữ liệu mẫu qua RLS). */
  const db = csdlDonVi(poolUngDung, idDonVi['chau-thanh']);
  return { app, pool, poolUngDung, db, idDonVi, capPhat, token, tokenTuy };
}
