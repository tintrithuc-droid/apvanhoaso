import pg from 'pg';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { taoUngDung } from '../src/app.js';
import { chayMigration } from '../src/migrate.js';

export const ISSUER = 'https://auth.vi-du.test/realms/apvhs';
export const AUD = 'apvhs-api';

export async function dungMoiTruong() {
  const url = process.env.TEST_DATABASE_URL ?? 'postgres://apvhs@localhost:5432/apvhs_test';
  const pool = new pg.Pool({ connectionString: url });
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await chayMigration(pool);
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  const app = await taoUngDung({ pool, xacThuc: { issuer: ISSUER, audience: AUD, khoa: createLocalJWKSet({ keys: [jwk] }) } });
  const khac = await generateKeyPair('RS256');

  async function token(sub: string, roles: string[], tc: { ap_ma?: string; iss?: string; aud?: string; khoaLa?: boolean; het?: string } = {}) {
    return new SignJWT({ realm_access: { roles }, name: `Người ${sub}`, ...(tc.ap_ma ? { ap_ma: tc.ap_ma } : {}) })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setSubject(sub).setIssuer(tc.iss ?? ISSUER).setAudience(tc.aud ?? AUD)
      .setIssuedAt().setExpirationTime(tc.het ?? '5m')
      .sign(tc.khoaLa ? khac.privateKey : privateKey);
  }
  return { app, pool, token };
}
