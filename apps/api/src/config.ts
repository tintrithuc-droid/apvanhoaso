export interface CauHinh {
  databaseUrl: string;
  port: number;
  host: string;
  /** Tài khoản chạy migration (cần quyền tạo bảng); mặc định trùng databaseUrl. */
  migrationDatabaseUrl: string;
  /** Địa chỉ gốc Keycloak, ví dụ https://auth.apvanhoaso.trithucsoft.vn (issuer = <gốc>/realms/<realm của đơn vị>). */
  oidcGoc: string;
  /** Tên miền gốc: đơn vị ở <mã>.<gốc>, nhà sản xuất ở quantri.<gốc>. */
  tenMienGoc: string;
  /** Mã đơn vị khi tên miền không khớp (cài một đơn vị, máy phát triển). */
  donViMacDinh?: string;
  /** Client realm master có quyền tạo realm; thiếu thì Superadmin không tạo được đơn vị mới. */
  kcCapPhat?: { clientId: string; secret: string };
  /** Giá trị aud phải có trong token (client của API). */
  oidcAudience: string;
  /** Các nguồn được gọi API từ trình duyệt. */
  corsOrigins: string[];
  logLevel: string;
  /** Bộ tìm đường OSRM (xem infra/chi-duong/README.md). */
  chiDuong: { xe_may?: string; di_bo?: string };
  /** Máy đọc tiếng Việt (xem infra/giong-doc/README.md); thiếu thì màn hình chỉ dùng giọng cài trên máy. */
  giongDocUrl?: string;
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
    migrationDatabaseUrl: process.env.MIGRATION_DATABASE_URL || bat('DATABASE_URL'),
    oidcGoc: bat('OIDC_GOC'),
    tenMienGoc: bat('TEN_MIEN_GOC').toLowerCase(),
    donViMacDinh: process.env.DON_VI_MAC_DINH || undefined,
    kcCapPhat: process.env.KC_CAP_PHAT_CLIENT_ID && process.env.KC_CAP_PHAT_SECRET
      ? { clientId: process.env.KC_CAP_PHAT_CLIENT_ID, secret: process.env.KC_CAP_PHAT_SECRET } : undefined,
    oidcAudience: process.env.OIDC_AUDIENCE ?? 'apvhs-api',
    corsOrigins: (process.env.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    logLevel: process.env.LOG_LEVEL ?? 'info',
    chiDuong: { xe_may: process.env.CHI_DUONG_XE_MAY_URL || undefined, di_bo: process.env.CHI_DUONG_DI_BO_URL || undefined },
    giongDocUrl: process.env.GIONG_DOC_URL || undefined,
  };
}
