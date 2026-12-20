import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { LoiApi } from './loi.js';

export const VAI_TRO = ['quan_tri_xa', 'duyet_noi_dung', 'can_bo_ap', 'chu_the_ocop', 'ky_thuat'] as const;
export type VaiTro = (typeof VAI_TRO)[number];

export interface NguoiDung {
  id: string;
  hoTen: string;
  vaiTro: VaiTro[];
  /** Mã ấp được phân công (thuộc tính "ap_ma" trên Keycloak); null = cấp xã. */
  apMa: string | null;
}

export interface TuyChonXacThuc {
  issuer: string;
  audience: string;
  /** Mặc định lấy JWKS từ Keycloak; kiểm thử truyền khóa cục bộ. */
  khoa?: JWTVerifyGetKey;
}

export function taoXacThuc(tc: TuyChonXacThuc) {
  const khoa = tc.khoa ?? createRemoteJWKSet(new URL(`${tc.issuer}/protocol/openid-connect/certs`), {
    cooldownDuration: 30_000,
    cacheMaxAge: 10 * 60_000,
  });

  return async function xacThuc(req: FastifyRequest): Promise<NguoiDung> {
    const h = req.headers.authorization;
    if (!h || !h.startsWith('Bearer ')) throw new LoiApi(401, 'chua_dang_nhap', 'Cần đăng nhập');
    let payload;
    try {
      ({ payload } = await jwtVerify(h.slice(7), khoa, {
        issuer: tc.issuer,
        audience: tc.audience,
        algorithms: ['RS256', 'PS256', 'ES256'],
        clockTolerance: 30,
      }));
    } catch {
      throw new LoiApi(401, 'token_khong_hop_le', 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn');
    }
    if (typeof payload.sub !== 'string' || !payload.sub) throw new LoiApi(401, 'token_khong_hop_le', 'Thiếu định danh');
    const ra = payload.realm_access as { roles?: unknown } | undefined;
    const ds = Array.isArray(ra?.roles) ? ra.roles : [];
    const vaiTro = VAI_TRO.filter((v) => ds.includes(v));
    const apMa = typeof payload.ap_ma === 'string' && payload.ap_ma ? payload.ap_ma : null;
    const hoTen = typeof payload.name === 'string' ? payload.name : typeof payload.preferred_username === 'string' ? payload.preferred_username : '';
    return { id: payload.sub, hoTen, vaiTro, apMa };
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
