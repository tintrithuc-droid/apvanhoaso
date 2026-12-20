import { UserManager, WebStorageStateStore } from 'oidc-client-ts';

/** Đăng nhập Keycloak theo OIDC Authorization Code + PKCE; token giữ trong sessionStorage (mất khi đóng thẻ). */
export const quanLyDangNhap = new UserManager({
  authority: import.meta.env.VITE_OIDC_AUTHORITY ?? 'https://auth.apvanhoaso.trithucsoft.vn/realms/apvhs',
  client_id: import.meta.env.VITE_OIDC_CLIENT_ID ?? 'apvhs-admin',
  redirect_uri: `${window.location.origin}/quan-tri/`,
  post_logout_redirect_uri: `${window.location.origin}/quan-tri/`,
  response_type: 'code',
  scope: 'openid profile',
  automaticSilentRenew: true,
  userStore: new WebStorageStateStore({ store: window.sessionStorage }),
});

export async function layToken(): Promise<string | null> {
  const u = await quanLyDangNhap.getUser();
  return u && !u.expired ? u.access_token : null;
}
