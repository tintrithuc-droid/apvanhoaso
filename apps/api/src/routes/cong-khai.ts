import type { FastifyPluginAsync } from 'fastify';
import { LoiApi } from '../loi.js';
import { LOAI, apSchema, idParams, noiDungCongKhaiSchema } from './schema.js';

const COT = `n.id, n.loai, n.tieu_de, n.tom_tat, n.than_bai, a.ma AS ap_ma, n.ngay_duyet, n.ngon_ngu, n.ai_ho_tro`;
const DANG_HIEN = `n.trang_thai = 'da_duyet'
  AND (n.lich_dang IS NULL OR n.lich_dang <= now())
  AND (n.lich_go IS NULL OR n.lich_go > now())`;

export const tuyenCongKhai: FastifyPluginAsync = async (app) => {
  app.get('/ap', {
    schema: { tags: ['Công khai'], summary: 'Danh sách ấp', response: { 200: { type: 'array', items: apSchema } } },
  }, async () => (await app.pool.query('SELECT id, ma, ten, thu_tu FROM ap ORDER BY thu_tu, ten')).rows);

  app.get<{ Querystring: { ap?: string; loai?: (typeof LOAI)[number]; trang: number; so_luong: number } }>('/noi-dung', {
    schema: {
      tags: ['Công khai'],
      summary: 'Nội dung đã duyệt, trong thời gian đăng; lọc theo ấp thì gồm cả nội dung chung của xã',
      querystring: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ap: { type: 'string', pattern: '^[a-z0-9-]{2,40}$' },
          loai: { type: 'string', enum: LOAI },
          trang: { type: 'integer', minimum: 1, maximum: 1000, default: 1 },
          so_luong: { type: 'integer', minimum: 1, maximum: 50, default: 20 },
        },
      },
      response: { 200: { type: 'array', items: noiDungCongKhaiSchema } },
    },
  }, async (req) => {
    const { ap, loai, trang, so_luong } = req.query;
    const dk: string[] = [DANG_HIEN];
    const ts: unknown[] = [];
    if (ap) { ts.push(ap); dk.push(`(n.ap_id IS NULL OR a.ma = $${ts.length})`); }
    if (loai) { ts.push(loai); dk.push(`n.loai = $${ts.length}`); }
    ts.push(so_luong, (trang - 1) * so_luong);
    const { rows } = await app.pool.query(
      `SELECT ${COT} FROM noi_dung n LEFT JOIN ap a ON a.id = n.ap_id
       WHERE ${dk.join(' AND ')} ORDER BY n.ngay_duyet DESC, n.id DESC
       LIMIT $${ts.length - 1} OFFSET $${ts.length}`, ts);
    return rows;
  });

  app.get<{ Params: { id: number } }>('/noi-dung/:id', {
    schema: { tags: ['Công khai'], params: idParams, response: { 200: noiDungCongKhaiSchema } },
  }, async (req) => {
    const { rows } = await app.pool.query(
      `SELECT ${COT} FROM noi_dung n LEFT JOIN ap a ON a.id = n.ap_id WHERE n.id = $1 AND ${DANG_HIEN}`, [req.params.id]);
    if (!rows[0]) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy nội dung');
    return rows[0];
  });
};
