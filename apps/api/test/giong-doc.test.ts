import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { napDuLieuMau } from '../src/du-lieu-mau.js';
import { dungMoiTruong, TEN_MIEN_GOC } from './ho-tro.js';

// Máy đọc giả: ghi lại chữ nhận được, trả "âm thanh" cố định.
const nhan: { van_ban: string; toc_do: number }[] = [];
let mayDoc: Server;
let mt: Awaited<ReturnType<typeof dungMoiTruong>>;
const CT = `chau-thanh.${TEN_MIEN_GOC}`;
let khoa = '';

beforeAll(async () => {
  mayDoc = createServer((req, res) => {
    let s = '';
    req.on('data', (c) => { s += c; });
    req.on('end', () => {
      const j = JSON.parse(s);
      nhan.push(j);
      if (j.van_ban === 'lỗi') { res.writeHead(500); res.end(); return; }
      res.writeHead(200, { 'Content-Type': 'audio/wav' }); res.end(Buffer.from('RIFF-gia'));
    });
  });
  await new Promise<void>((ok) => mayDoc.listen(0, '127.0.0.1', ok));
  mt = await dungMoiTruong({ giongDocUrl: `http://127.0.0.1:${(mayDoc.address() as AddressInfo).port}/` });
  await napDuLieuMau(mt.db);
  const kt = await mt.token('ct-kt', ['ky_thuat']);
  await mt.app.inject({ method: 'GET', url: '/api/v1/quan-tri/toi', headers: { host: CT, authorization: `Bearer ${kt}` } });
  const ap = await mt.app.inject({ method: 'GET', url: '/api/v1/ap/nga-sau', headers: { host: CT } });
  const mh = await mt.app.inject({ method: 'POST', url: '/api/v1/quan-tri/man-hinh', headers: { host: CT, authorization: `Bearer ${kt}` }, payload: { ten: 'Thử giọng', ap_id: ap.json().id } });
  expect(mh.statusCode).toBe(201);
  const kh = await mt.app.inject({ method: 'POST', url: '/api/v1/may-tram/kich-hoat', headers: { host: CT }, payload: { ma_kich_hoat: mh.json().ma_kich_hoat } });
  khoa = `May-Tram ${kh.json().khoa}`;
});
afterAll(async () => { await mt.app.close(); await mt.pool.end(); mayDoc.close(); });

const doc = (payload: unknown, auth = khoa) => mt.app.inject({ method: 'POST', url: '/api/v1/may-tram/giong-doc', headers: { host: CT, ...(auth ? { authorization: auth } : {}) }, payload: payload as object });

describe('máy chủ đọc thành tiếng cho màn hình', () => {
  it('chỉ màn hình đã kích hoạt mới gọi được', async () => {
    expect((await doc({ van_ban: 'Xin chào' }, '')).statusCode).toBe(401);
  });
  it('trả âm thanh WAV của máy đọc, tốc độ mặc định 0,95', async () => {
    const r = await doc({ van_ban: 'Xin chào bà con' });
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toBe('audio/wav');
    expect(r.rawPayload.toString()).toBe('RIFF-gia');
    expect(nhan.at(-1)).toEqual({ van_ban: 'Xin chào bà con', toc_do: 0.95 });
  });
  it('chữ rỗng hoặc quá dài bị từ chối; máy đọc lỗi thì báo 502', async () => {
    expect((await doc({ van_ban: '' })).statusCode).toBe(400);
    expect((await doc({ van_ban: 'a'.repeat(1501) })).statusCode).toBe(400);
    expect((await doc({ van_ban: 'lỗi' })).statusCode).toBe(502);
  });
});
