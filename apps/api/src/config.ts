export interface CauHinh {
  databaseUrl: string;
  port: number;
  host: string;
  /** Issuer của realm Keycloak, ví dụ https://auth.apvanhoaso.trithucsoft.vn/realms/apvhs */
  oidcIssuer: string;
  /** Giá trị aud phải có trong token (client của API). */
  oidcAudience: string;
  /** Các nguồn được gọi API từ trình duyệt. */
  corsOrigins: string[];
  logLevel: string;
}

function bat(ten: string): string {
  const v = process.env[ten];
  if (!v) throw new Error(`Thiếu biến môi trường ${ten}`);
  return v;
}

export function docCauHinh(): CauHinh {
  return {
    databaseUrl: bat('DATABASE_URL'),
    port: Number(process.env.PORT ?? 3000),
    host: process.env.HOST ?? '0.0.0.0',
    oidcIssuer: bat('OIDC_ISSUER'),
    oidcAudience: process.env.OIDC_AUDIENCE ?? 'apvhs-api',
    corsOrigins: (process.env.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    logLevel: process.env.LOG_LEVEL ?? 'info',
  };
}
