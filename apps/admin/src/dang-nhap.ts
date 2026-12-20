import { UserManager, WebStorageStateStore } from 'oidc-client-ts';

export interface DonViCauHinh {
  ma: string; ten: string; loai: 'xa' | 'phuong' | 'dac_khu'; tinh: string; ten_goi_co_so: string;
  giao_dien: string; logo: string | null; phan_he: Record<string, boolean>;
}
export type CauHinh =
  | { che_do: 'don_vi'; don_vi: DonViCauHinh; oidc: { authority: string; client_id: string } }
  | { che_do: 'nsx'; oidc: { authority: string; client_id: string } };

/** Đăng nhập Keycloak theo OIDC Authorization Code + PKCE; token giữ trong sessionStorage (mất khi đóng thẻ). */
export let quanLyDangNhap: UserManager;

/**
 * Đọc cấu hình theo tên miền đang mở: mỗi xã phường đăng nhập vào realm riêng của mình,
 * cổng nhà sản xuất (quantri.*) đăng nhập realm nhà sản xuất.
 */
export async function napCauHinh(): Promise<CauHinh> {
  const r = await fetch('/api/v1/cau-hinh');
  const du = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(du.thong_bao ?? 'Không đọc được cấu hình của đơn vị');
  const ch = du as CauHinh;
  quanLyDangNhap = new UserManager({
    authority: ch.oidc.authority,
    client_id: ch.oidc.client_id,
    redirect_uri: `${window.location.origin}/quan-tri/`,
    post_logout_redirect_uri: `${window.location.origin}/quan-tri/`,
    response_type: 'code',
    scope: 'openid profile',
    automaticSilentRenew: true,
    userStore: new WebStorageStateStore({ store: window.sessionStorage }),
  });
  return ch;
}

export async function layToken(): Promise<string | null> {
  const u = await quanLyDangNhap.getUser();
  return u && !u.expired ? u.access_token : null;
}
