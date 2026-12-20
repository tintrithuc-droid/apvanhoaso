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
