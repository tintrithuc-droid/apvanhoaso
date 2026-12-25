import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { LoiApi } from './loi.js';

export const VAI_TRO = ['quan_tri_xa', 'duyet_noi_dung', 'can_bo_ap', 'chu_the_ocop', 'ky_thuat'] as const;
export type VaiTro = (typeof VAI_TRO)[number];
/** Vai trò trong realm của nhà sản xuất (cổng Superadmin). */
export const VAI_TRO_NSX = ['quan_ly_cao_nhat', 'ky_thuat_nsx'] as const;
export type VaiTroNsx = (typeof VAI_TRO_NSX)[number];
export const REALM_NHA_SAN_XUAT = 'nha-san-xuat';

export interface NguoiDung {
  id: string;
  hoTen: string;
  vaiTro: VaiTro[];
  /** Mã ấp được phân công (thuộc tính "ap_ma" trên Keycloak); null = cấp xã. */
  apMa: string | null;
}

export interface TuyChonXacThuc {
  /** Địa chỉ gốc Keycloak, ví dụ https://auth.apvanhoaso.trithucsoft.vn; issuer = <gốc>/realms/<realm>. */
  oidcGoc: string;
  audience: string;
  /** Mặc định lấy JWKS từ Keycloak theo từng realm; kiểm thử truyền khóa cục bộ. */
  khoa?: JWTVerifyGetKey;
}

export const issuerCua = (oidcGoc: string, realm: string) => `${oidcGoc.replace(/\/$/, '')}/realms/${realm}`;

export interface NguoiDungNsx { id: string; hoTen: string; vaiTro: VaiTroNsx[] }

/**
 * Mỗi đơn vị một realm: token chỉ hợp lệ khi issuer đúng realm của đơn vị đang truy cập,
 * nên token của xã này không dùng được ở xã khác hay ở cổng nhà sản xuất.
 */
const CLIENT_XA = ['apvhs-admin'];
const CLIENT_NSX = ['apvhs-nsx'];

export function taoXacThuc(tc: TuyChonXacThuc) {
  const boKhoa = new Map<string, JWTVerifyGetKey>();
  const khoaCua = (issuer: string) => {
    if (tc.khoa) return tc.khoa;
    let k = boKhoa.get(issuer);
    if (!k) {
      k = createRemoteJWKSet(new URL(`${issuer}/protocol/openid-connect/certs`), { cooldownDuration: 30_000, cacheMaxAge: 10 * 60_000 });
      boKhoa.set(issuer, k);
    }
    return k;
  };

  async function docToken(req: FastifyRequest, realm: string) {
    const issuer = issuerCua(tc.oidcGoc, realm);
    const h = req.headers.authorization;
    if (!h || !h.startsWith('Bearer ')) throw new LoiApi(401, 'chua_dang_nhap', 'Cần đăng nhập');
    let payload;
    try {
      ({ payload } = await jwtVerify(h.slice(7), khoaCua(issuer), {
        issuer,
        audience: tc.audience,
        algorithms: ['RS256', 'PS256', 'ES256'],
        clockTolerance: 30,
        // Keycloak luôn đặt exp/iat/sub: token thiếu các trường này (không bao giờ hết hạn) bị từ chối.
        requiredClaims: ['exp', 'iat', 'sub'],
      }));
    } catch {
      throw new LoiApi(401, 'token_khong_hop_le', 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn');
    }
    if (typeof payload.sub !== 'string' || !payload.sub) throw new LoiApi(401, 'token_khong_hop_le', 'Thiếu định danh');
    // Token phải do đúng trang quản trị cấp (client apvhs-admin của xã, apvhs-nsx của nhà sản xuất), không nhận token của client khác trong realm.
    const azp = payload.azp;
    const choPhep = realm === REALM_NHA_SAN_XUAT ? CLIENT_NSX : CLIENT_XA;
    if (azp !== undefined && !choPhep.includes(String(azp))) throw new LoiApi(401, 'token_khong_hop_le', 'Phiên đăng nhập không thuộc trang quản trị');
    const ra = payload.realm_access as { roles?: unknown } | undefined;
    const ds: unknown[] = Array.isArray(ra?.roles) ? ra.roles : [];
    const hoTen = typeof payload.name === 'string' ? payload.name : typeof payload.preferred_username === 'string' ? payload.preferred_username : '';
    return { payload, ds, hoTen, sub: payload.sub };
  }

  return {
    async donVi(req: FastifyRequest, realm: string): Promise<NguoiDung> {
      if (realm === REALM_NHA_SAN_XUAT) throw new LoiApi(500, 'cau_hinh_sai', 'Realm đơn vị trùng realm nhà sản xuất');
      const { payload, ds, hoTen, sub } = await docToken(req, realm);
      const vaiTro = VAI_TRO.filter((v) => ds.includes(v));
      const apMa = typeof payload.ap_ma === 'string' && payload.ap_ma ? payload.ap_ma : null;
      return { id: sub, hoTen, vaiTro, apMa };
    },
    async nhaSanXuat(req: FastifyRequest): Promise<NguoiDungNsx> {
      const { ds, hoTen, sub } = await docToken(req, REALM_NHA_SAN_XUAT);
      return { id: sub, hoTen, vaiTro: VAI_TRO_NSX.filter((v) => ds.includes(v)) };
    },
  };
}

export function coVaiTro(nd: NguoiDung, ...ds: VaiTro[]): boolean {
  return ds.some((v) => nd.vaiTro.includes(v));
}

export function canVaiTro(nd: NguoiDung, ...ds: VaiTro[]): void {
  if (!coVaiTro(nd, ...ds)) throw new LoiApi(403, 'khong_du_quyen', 'Tài khoản không có quyền thực hiện thao tác này');
}

export type HamXacThuc = ReturnType<typeof taoXacThuc>;
export type { FastifyReply };
