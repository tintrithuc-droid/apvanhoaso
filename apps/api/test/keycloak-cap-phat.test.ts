import { afterEach, describe, expect, it, vi } from 'vitest';
import { taoCapPhatKeycloak } from '../src/keycloak-cap-phat.js';

afterEach(() => { vi.unstubAllGlobals(); });

describe('cấp phát realm Keycloak', () => {
  it('bước sau khi tạo realm lỗi thì xóa realm vừa tạo', async () => {
    const goi: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const m = init?.method ?? 'GET';
      goi.push(`${m} ${url.replace('https://auth.vi-du.test', '')}`);
      if (url.endsWith('/token')) return new Response(JSON.stringify({ access_token: 't', expires_in: 60 }));
      if (m === 'POST' && url.endsWith('/admin/realms')) return new Response(null, { status: 201 });
      if (m === 'PUT') return new Response(null, { status: 500 });
      return new Response(null, { status: 204 });
    }));
    const kc = taoCapPhatKeycloak({ goc: 'https://auth.vi-du.test', clientId: 'c', secret: 's' });
    await expect(kc.taoRealm({ realm: 'apvhs-x', tenHienThi: 'X', nguon: ['https://x.vi-du.test'], quanTri: { email: 'a@b.vn', hoTen: 'Lê Thị Hoa' } }))
      .rejects.toThrow(/500/);
    expect(goi.at(-1)).toBe('DELETE /admin/realms/apvhs-x');
  });
});

describe('luồng đăng nhập bắt buộc OTP', () => {
  it('chép luồng browser, OTP Form và nhánh chứa nó thành REQUIRED, tắt điều kiện đã cài, gán làm luồng đăng nhập', async () => {
    const ghi: { m: string; u: string; b?: Record<string, unknown> }[] = [];
    const buoc = [
      { id: 'cookie', requirement: 'ALTERNATIVE', level: 0, index: 0, providerId: 'auth-cookie' },
      { id: 'forms', requirement: 'ALTERNATIVE', level: 0, index: 1, authenticationFlow: true },
      { id: 'up', requirement: 'REQUIRED', level: 1, index: 0, providerId: 'auth-username-password-form' },
      { id: 'cond', requirement: 'CONDITIONAL', level: 1, index: 1, authenticationFlow: true },
      { id: 'dk', requirement: 'REQUIRED', level: 2, index: 0, providerId: 'conditional-user-configured' },
      { id: 'otp', requirement: 'REQUIRED', level: 2, index: 1, providerId: 'auth-otp-form' },
    ];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const m = init?.method ?? 'GET';
      const u = url.replace('https://auth.vi-du.test/admin/realms', '');
      if (url.endsWith('/token')) return new Response(JSON.stringify({ access_token: 't', expires_in: 60 }));
      ghi.push({ m, u, b: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (m === 'GET' && u.endsWith('/executions')) return new Response(JSON.stringify(buoc));
      if (m === 'GET' && u.includes('/roles/')) return new Response(JSON.stringify({ id: 'r', name: 'quan_tri_xa' }));
      if (m === 'POST' && u.endsWith('/users')) return new Response(null, { status: 201, headers: { location: 'https://x/users/u1' } });
      return new Response(null, { status: m === 'POST' ? 201 : 204 });
    }));
    const kc = taoCapPhatKeycloak({ goc: 'https://auth.vi-du.test', clientId: 'c', secret: 's' });
    await kc.taoRealm({ realm: 'apvhs-x', tenHienThi: 'X', nguon: ['https://x.vi-du.test'], quanTri: { email: 'a@b.vn', hoTen: 'Lê Thị Hoa' } });
    expect(ghi.some((g) => g.m === 'POST' && g.u === '/apvhs-x/authentication/flows/browser/copy' && g.b?.newName === 'browser-otp-bat-buoc')).toBe(true);
    const doi = Object.fromEntries(ghi.filter((g) => g.m === 'PUT' && g.u.endsWith('/executions')).map((g) => [g.b!.id, g.b!.requirement]));
    expect(doi).toEqual({ cond: 'REQUIRED', dk: 'DISABLED', otp: 'REQUIRED' });
    expect(ghi.some((g) => g.m === 'PUT' && g.u === '/apvhs-x' && g.b?.browserFlow === 'browser-otp-bat-buoc')).toBe(true);
    expect(ghi.some((g) => g.m === 'PUT' && g.u.endsWith('/required-actions/delete_credential') && g.b?.enabled === false)).toBe(true);
  });
});
