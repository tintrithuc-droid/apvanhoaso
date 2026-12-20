import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MAU = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../keycloak/realm-mau.json');

export interface YeuCauTaoRealm {
  realm: string;
  tenHienThi: string;
  /** Các địa chỉ gốc (https://<tên miền>) được dùng trang quản trị của đơn vị. */
  nguon: string[];
  quanTri: { email: string; hoTen: string };
}

export interface KetQuaTaoRealm {
  /** Đã gửi thư mời đặt mật khẩu cho quản trị xã; false khi realm chưa cấu hình thư (cần gửi lại sau). */
  daGuiThu: boolean;
}

/** Tạo và dọn realm Keycloak cho từng đơn vị. Kiểm thử thay bằng bản giả. */
export interface CapPhatRealm {
  taoRealm(yc: YeuCauTaoRealm): Promise<KetQuaTaoRealm>;
  xoaRealm(realm: string): Promise<void>;
  capNhatNguon(realm: string, nguon: string[]): Promise<void>;
}

export interface CauHinhCapPhat {
  /** Địa chỉ gốc Keycloak, ví dụ https://auth.apvanhoaso.trithucsoft.vn */
  goc: string;
  /** Client (realm master) có quyền create-realm, dùng client credentials. */
  clientId: string;
  secret: string;
}

export class LoiCapPhat extends Error {}

/** Mỗi lệnh gọi Keycloak chờ tối đa 15 giây, để Keycloak treo không giữ khóa tạo đơn vị lâu. */
const CHO_TOI_DA = 15_000;

function apNguon(r: Record<string, unknown>, nguon: string[]) {
  const ds = nguon.map((n) => n.replace(/\/$/, ''));
  for (const c of r.clients as Record<string, unknown>[]) {
    if (c.clientId !== 'apvhs-admin') continue;
    c.rootUrl = ds[0];
    c.redirectUris = ds.map((n) => `${n}/quan-tri/*`);
    c.webOrigins = ds;
    (c.attributes as Record<string, string>)['post.logout.redirect.uris'] = ds.map((n) => `${n}/quan-tri/*`).join('##');
  }
}

export async function realmTuMau(yc: Pick<YeuCauTaoRealm, 'realm' | 'tenHienThi' | 'nguon'>): Promise<Record<string, unknown>> {
  const r = JSON.parse(await readFile(MAU, 'utf8')) as Record<string, unknown>;
  r.realm = yc.realm;
  r.displayName = yc.tenHienThi;
  apNguon(r, yc.nguon);
  return r;
}

export function taoCapPhatKeycloak(ch: CauHinhCapPhat): CapPhatRealm {
  const goc = ch.goc.replace(/\/$/, '');
  let token: { gt: string; het: number } | null = null;

  async function layToken() {
    if (token && token.het > Date.now() + 10_000) return token.gt;
    const r = await fetch(`${goc}/realms/master/protocol/openid-connect/token`, {
      method: 'POST',
      signal: AbortSignal.timeout(CHO_TOI_DA),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: ch.clientId, client_secret: ch.secret }),
    });
    if (!r.ok) throw new LoiCapPhat(`Không lấy được quyền quản trị Keycloak (${r.status})`);
    const du = (await r.json()) as { access_token: string; expires_in: number };
    token = { gt: du.access_token, het: Date.now() + du.expires_in * 1000 };
    return token.gt;
  }

  async function goi(method: string, duong: string, body?: unknown): Promise<Response> {
    const r = await fetch(`${goc}/admin/realms${duong}`, {
      method,
      signal: AbortSignal.timeout(CHO_TOI_DA),
      headers: { Authorization: `Bearer ${await layToken()}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!r.ok && r.status !== 404) throw new LoiCapPhat(`Keycloak ${method} ${duong}: ${r.status}`);
    return r;
  }

  return {
    async taoRealm(yc) {
      await goi('POST', '', await realmTuMau(yc));
      // Realm đã tạo: bước sau lỗi thì dọn realm ngay, để lần tạo lại không vướng realm dở dang.
      try {
        return await hoanTatRealm(yc);
      } catch (e) {
        const don = await goi('DELETE', `/${encodeURIComponent(yc.realm)}`).then(() => true, () => false);
        const ly = e instanceof Error ? e.message : String(e);
        throw new LoiCapPhat(don ? ly : `${ly}. Không dọn được realm ${yc.realm}: cần xóa tay trên Keycloak trước khi tạo lại`);
      }
    },
    async xoaRealm(realm) {
      await goi('DELETE', `/${encodeURIComponent(realm)}`);
    },
    async capNhatNguon(realm, nguon) {
      const r = encodeURIComponent(realm);
      const ds = (await (await goi('GET', `/${r}/clients?clientId=apvhs-admin`)).json()) as Record<string, unknown>[];
      const c = ds[0];
      if (!c) throw new LoiCapPhat('Realm thiếu client apvhs-admin');
      apNguon({ clients: [c] }, nguon);
      await goi('PUT', `/${r}/clients/${c.id as string}`, c);
    },
  };

  async function hoanTatRealm(yc: YeuCauTaoRealm): Promise<KetQuaTaoRealm> {
      const r = encodeURIComponent(yc.realm);
      // Bắt buộc xác thực hai lớp với mọi tài khoản mới của đơn vị.
      await goi('PUT', `/${r}/authentication/required-actions/CONFIGURE_TOTP`,
        { alias: 'CONFIGURE_TOTP', name: 'Configure OTP', providerId: 'CONFIGURE_TOTP', enabled: true, defaultAction: true, priority: 10, config: {} });
      // Họ tên tiếng Việt: chữ đầu là họ, phần còn lại là tên.
      const [ho = '', ...ten] = yc.quanTri.hoTen.trim().split(/\s+/);
      const tao = await goi('POST', `/${r}/users`, {
        username: yc.quanTri.email, email: yc.quanTri.email, enabled: true, emailVerified: false,
        firstName: ten.join(' ') || ho, lastName: ten.length ? ho : '',
        requiredActions: ['UPDATE_PASSWORD', 'CONFIGURE_TOTP', 'VERIFY_EMAIL'],
      });
      const id = tao.headers.get('location')?.split('/').pop();
      if (!id) throw new LoiCapPhat('Keycloak không trả về mã tài khoản quản trị');
      const vaiTro = await (await goi('GET', `/${r}/roles/quan_tri_xa`)).json();
      await goi('POST', `/${r}/users/${id}/role-mappings/realm`, [vaiTro]);
      const thu = await fetch(`${goc}/admin/realms/${r}/users/${id}/execute-actions-email?lifespan=259200`, {
        method: 'PUT',
        signal: AbortSignal.timeout(CHO_TOI_DA),
        headers: { Authorization: `Bearer ${await layToken()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(['UPDATE_PASSWORD', 'CONFIGURE_TOTP', 'VERIFY_EMAIL']),
      });
      return { daGuiThu: thu.ok };
  }
}

/** Dùng khi chưa cấu hình tài khoản cấp phát: báo rõ cho Superadmin thay vì lỗi mơ hồ. */
export const capPhatChuaCauHinh: CapPhatRealm = {
  async taoRealm() { throw new LoiCapPhat('Máy chủ chưa cấu hình tài khoản cấp phát Keycloak (KC_CAP_PHAT_*)'); },
  async xoaRealm() { /* không có gì để dọn */ },
  async capNhatNguon() { throw new LoiCapPhat('Máy chủ chưa cấu hình tài khoản cấp phát Keycloak (KC_CAP_PHAT_*)'); },
};
