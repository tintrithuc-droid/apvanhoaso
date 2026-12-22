import { randomBytes } from 'node:crypto';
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
  /** Tài khoản của một đơn vị (dùng cho cổng nhà sản xuất). */
  dsTaiKhoan(realm: string): Promise<TaiKhoanDonVi[]>;
  /** Tạo tài khoản với mật khẩu tạm (bắt đổi mật khẩu và cài xác thực hai lớp ở lần đăng nhập đầu). */
  taoTaiKhoan(realm: string, yc: YeuCauTaiKhoan): Promise<{ id: string; matKhauTam: string }>;
  datLaiMatKhau(realm: string, id: string): Promise<{ matKhauTam: string }>;
  batTatTaiKhoan(realm: string, id: string, bat: boolean): Promise<void>;
}

/** Vai trò được gán cho tài khoản của xã/phường (realm role trên Keycloak). */
export const VAI_TRO_DON_VI = ['quan_tri_xa', 'duyet_noi_dung', 'can_bo_ap', 'chu_the_ocop', 'ky_thuat'] as const;
export type VaiTroDonVi = (typeof VAI_TRO_DON_VI)[number];

export interface TaiKhoanDonVi {
  id: string; ten_dang_nhap: string; ho_ten: string; email: string | null; bat: boolean;
  vai_tro: VaiTroDonVi[]; ap_ma: string | null; viec_can_lam: string[]; ngay_tao: string | null;
}

export interface YeuCauTaiKhoan {
  tenDangNhap: string; hoTen: string; email?: string; vaiTro: VaiTroDonVi[]; apMa?: string | null;
}

interface KcNguoiDung {
  id: string; username: string; email?: string; enabled?: boolean; firstName?: string; lastName?: string;
  attributes?: Record<string, string[]>; requiredActions?: string[]; createdTimestamp?: number;
}

/** Tên luồng đăng nhập luôn hỏi mã xác thực hai lớp (cùng tên với luồng đã cấu hình tay trên realm apvhs, nha-san-xuat). */
export const LUONG_OTP = 'browser-otp-bat-buoc';
interface KcBuoc { id: string; requirement: string; level: number; index: number; providerId?: string; authenticationFlow?: boolean; displayName?: string }

const CHU_MAT_KHAU = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
/** Mật khẩu tạm 14 ký tự (đủ chính sách độ dài 12 của realm), luôn có chữ hoa, chữ thường, chữ số. */
export function taoMatKhauTam(): string {
  for (;;) {
    const b = randomBytes(14);
    const s = Array.from(b, (x) => CHU_MAT_KHAU[x % CHU_MAT_KHAU.length]).join('');
    if (/[A-Z]/.test(s) && /[a-z]/.test(s) && /[0-9]/.test(s)) return s;
  }
}

/** Họ tên tiếng Việt: chữ đầu là họ, phần còn lại là tên. */
function tachHoTen(hoTen: string) {
  const [ho = '', ...ten] = hoTen.trim().split(/\s+/);
  return { firstName: ten.join(' ') || ho, lastName: ten.length ? ho : '' };
}

export interface CauHinhCapPhat {
  /** Địa chỉ gốc Keycloak, ví dụ https://auth.apvanhoaso.trithucsoft.vn */
  goc: string;
  /** Client (realm master) có quyền create-realm, dùng client credentials. */
  clientId: string;
  secret: string;
}

export class LoiCapPhat extends Error {}
export class LoiTrungTaiKhoan extends Error {}
export class LoiKhongCoTaiKhoan extends Error {}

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
    async dsTaiKhoan(realm) {
      const r = encodeURIComponent(realm);
      const ds = (await (await goi('GET', `/${r}/users?briefRepresentation=false&max=1000`)).json()) as KcNguoiDung[];
      const vaiTroCua = new Map<string, VaiTroDonVi[]>();
      for (const v of VAI_TRO_DON_VI) {
        const res = await goi('GET', `/${r}/roles/${v}/users?max=1000&briefRepresentation=true`);
        if (res.status === 404) continue;
        for (const u of (await res.json()) as { id: string }[]) vaiTroCua.set(u.id, [...(vaiTroCua.get(u.id) ?? []), v]);
      }
      return ds.map((u) => ({
        id: u.id, ten_dang_nhap: u.username, email: u.email ?? null, bat: u.enabled !== false,
        ho_ten: [u.lastName, u.firstName].filter(Boolean).join(' ') || u.username,
        vai_tro: vaiTroCua.get(u.id) ?? [], ap_ma: u.attributes?.ap_ma?.[0] ?? null,
        viec_can_lam: u.requiredActions ?? [], ngay_tao: u.createdTimestamp ? new Date(u.createdTimestamp).toISOString() : null,
      }));
    },
    async taoTaiKhoan(realm, yc) {
      const r = encodeURIComponent(realm);
      const matKhauTam = taoMatKhauTam();
      const res = await fetch(`${goc}/admin/realms/${r}/users`, {
        method: 'POST', signal: AbortSignal.timeout(CHO_TOI_DA),
        headers: { Authorization: `Bearer ${await layToken()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: yc.tenDangNhap, enabled: true, ...tachHoTen(yc.hoTen),
          ...(yc.email ? { email: yc.email, emailVerified: true } : {}),
          ...(yc.apMa ? { attributes: { ap_ma: [yc.apMa] } } : {}),
          credentials: [{ type: 'password', value: matKhauTam, temporary: true }],
          requiredActions: ['UPDATE_PASSWORD', 'CONFIGURE_TOTP'],
        }),
      });
      if (res.status === 409) throw new LoiTrungTaiKhoan('Tên đăng nhập hoặc thư điện tử đã có trong đơn vị');
      if (!res.ok) throw new LoiCapPhat(`Keycloak POST /${realm}/users: ${res.status}`);
      const id = res.headers.get('location')?.split('/').pop();
      if (!id) throw new LoiCapPhat('Keycloak không trả về mã tài khoản');
      try {
        const vaiTro = await Promise.all(yc.vaiTro.map(async (v) => {
          const rv = await goi('GET', `/${r}/roles/${encodeURIComponent(v)}`);
          if (!rv.ok) throw new LoiCapPhat(`Realm ${realm} thiếu vai trò ${v} (${rv.status})`);
          return rv.json();
        }));
        const gan = await goi('POST', `/${r}/users/${id}/role-mappings/realm`, vaiTro);
        if (!gan.ok) throw new LoiCapPhat(`Keycloak gán vai trò: ${gan.status}`);
      } catch (e) {
        await goi('DELETE', `/${r}/users/${id}`).catch(() => undefined);
        throw e;
      }
      return { id, matKhauTam };
    },
    async datLaiMatKhau(realm, id) {
      const r = encodeURIComponent(realm);
      const matKhauTam = taoMatKhauTam();
      const res = await goi('PUT', `/${r}/users/${encodeURIComponent(id)}/reset-password`, { type: 'password', value: matKhauTam, temporary: true });
      if (res.status === 404) throw new LoiKhongCoTaiKhoan('Không tìm thấy tài khoản');
      return { matKhauTam };
    },
    async batTatTaiKhoan(realm, id, bat) {
      const r = encodeURIComponent(realm);
      const u = encodeURIComponent(id);
      // Gửi lại đủ hồ sơ người dùng (Keycloak 24+ kiểm tra hồ sơ khi PUT), chỉ đổi enabled.
      const hienTai = await goi('GET', `/${r}/users/${u}`);
      if (hienTai.status === 404) throw new LoiKhongCoTaiKhoan('Không tìm thấy tài khoản');
      if (!hienTai.ok) throw new LoiCapPhat(`Keycloak GET user: ${hienTai.status}`);
      const res = await goi('PUT', `/${r}/users/${u}`, { ...(await hienTai.json() as object), enabled: bat });
      if (res.status === 404) throw new LoiKhongCoTaiKhoan('Không tìm thấy tài khoản');
      if (!res.ok) throw new LoiCapPhat(`Keycloak PUT user: ${res.status}`);
      // Khóa thì đăng xuất mọi phiên đang mở.
      if (!bat) await goi('POST', `/${r}/users/${u}/logout`);
    },
  };

  /**
   * Luôn hỏi mã xác thực hai lớp khi đăng nhập: chép luồng "browser" mặc định (chỉ hỏi OTP khi người dùng đã cài),
   * đặt bước OTP Form là bắt buộc, tắt điều kiện "đã cài", rồi dùng luồng mới. Người dùng tự xóa OTP ở trang tài khoản
   * thì lần đăng nhập sau buộc cài lại, không đăng nhập chỉ bằng mật khẩu được.
   */
  async function batBuocOtp(r: string) {
    await goi('POST', `/${r}/authentication/flows/browser/copy`, { newName: LUONG_OTP });
    const luong = encodeURIComponent(LUONG_OTP);
    const ds = (await (await goi('GET', `/${r}/authentication/flows/${luong}/executions`)).json()) as KcBuoc[];
    const i = ds.findIndex((e) => e.providerId === 'auth-otp-form');
    if (i < 0) throw new LoiCapPhat('Luồng đăng nhập của Keycloak không có bước OTP Form');
    const otp = ds[i]!;
    const doiMuc = (e: KcBuoc, requirement: string) => goi('PUT', `/${r}/authentication/flows/${luong}/executions`, { ...e, requirement });
    // Nhánh con chứa OTP (mặc định CONDITIONAL) và mọi nhánh cha của nó thành REQUIRED; điều kiện "đã cài" bị tắt.
    let muc = otp.level;
    for (let j = i - 1; j >= 0 && muc > 0; j--) {
      const e = ds[j]!;
      if (e.level === muc - 1 && e.authenticationFlow) {
        if (e.requirement === 'CONDITIONAL') await doiMuc(e, 'REQUIRED');
        muc = e.level;
        if (e.level <= 1) break;
      }
    }
    for (let j = i - 1; j >= 0 && ds[j]!.level >= otp.level; j--) {
      if (ds[j]!.level === otp.level && ds[j]!.providerId === 'conditional-user-configured') await doiMuc(ds[j]!, 'DISABLED');
    }
    await doiMuc(otp, 'REQUIRED');
    await goi('PUT', `/${r}`, { browserFlow: LUONG_OTP });
    // Tắt việc người dùng tự xóa thông tin đăng nhập (gồm thiết bị OTP) ở trang tài khoản; realm cũ không có mục này thì Keycloak trả 404, bỏ qua.
    await goi('PUT', `/${r}/authentication/required-actions/delete_credential`,
      { alias: 'delete_credential', name: 'Delete Credential', providerId: 'delete_credential', enabled: false, defaultAction: false, priority: 100, config: {} });
  }

  async function hoanTatRealm(yc: YeuCauTaoRealm): Promise<KetQuaTaoRealm> {
      const r = encodeURIComponent(yc.realm);
      // Bắt buộc xác thực hai lớp với mọi tài khoản mới của đơn vị.
      await goi('PUT', `/${r}/authentication/required-actions/CONFIGURE_TOTP`,
        { alias: 'CONFIGURE_TOTP', name: 'Configure OTP', providerId: 'CONFIGURE_TOTP', enabled: true, defaultAction: true, priority: 10, config: {} });
      await batBuocOtp(r);
      const tao = await goi('POST', `/${r}/users`, {
        username: yc.quanTri.email, email: yc.quanTri.email, enabled: true, emailVerified: false,
        ...tachHoTen(yc.quanTri.hoTen),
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
  async dsTaiKhoan() { throw new LoiCapPhat('Máy chủ chưa cấu hình tài khoản cấp phát Keycloak (KC_CAP_PHAT_*)'); },
  async taoTaiKhoan() { throw new LoiCapPhat('Máy chủ chưa cấu hình tài khoản cấp phát Keycloak (KC_CAP_PHAT_*)'); },
  async datLaiMatKhau() { throw new LoiCapPhat('Máy chủ chưa cấu hình tài khoản cấp phát Keycloak (KC_CAP_PHAT_*)'); },
  async batTatTaiKhoan() { throw new LoiCapPhat('Máy chủ chưa cấu hình tài khoản cấp phát Keycloak (KC_CAP_PHAT_*)'); },
};
