// Máy chủ OIDC giả lập chỉ để chụp hình hướng dẫn: phát JWKS và ký token cho các vai trò mẫu.
import http from 'node:http';
import fs from 'node:fs';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
const { publicKey, privateKey } = await generateKeyPair('RS256');
const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
const GOC = 'http://127.0.0.1:3900';
const NGUOI = {
  qtx: { sub: '00000000-0000-4000-8000-000000000001', name: 'Nguyễn Văn An', roles: ['quan_tri_xa', 'duyet_noi_dung', 'ky_thuat'] },
  duyet: { sub: '00000000-0000-4000-8000-000000000002', name: 'Trần Thị Bình', roles: ['duyet_noi_dung'] },
  ap: { sub: '00000000-0000-4000-8000-000000000003', name: 'Lê Văn Cường', roles: ['can_bo_ap'], ap_ma: 'nga-sau' },
  ocop: { sub: '00000000-0000-4000-8000-000000000004', name: 'Phạm Thị Dung', roles: ['chu_the_ocop'] },
  kt: { sub: '00000000-0000-4000-8000-000000000005', name: 'Võ Minh Em', roles: ['ky_thuat'] },
};
const tokens = {};
for (const [k, n] of Object.entries(NGUOI)) {
  tokens[k] = { ...n, token: await new SignJWT({ name: n.name, realm_access: { roles: n.roles }, ...(n.ap_ma ? { ap_ma: n.ap_ma } : {}) })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuer(`${GOC}/realms/apvhs`).setAudience('apvhs-api')
    .setSubject(n.sub).setIssuedAt().setExpirationTime('2d').sign(privateKey) };
}
fs.writeFileSync('/home/user/hd2/tokens.json', JSON.stringify(tokens));
http.createServer((req, res) => {
  if (req.url.endsWith('/protocol/openid-connect/certs')) { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ keys: [jwk] })); return; }
  res.statusCode = 404; res.end();
}).listen(3900, '127.0.0.1', () => console.log('oidc gia 3900'));
