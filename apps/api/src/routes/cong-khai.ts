import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyPluginAsync } from 'fastify';
import { LoiApi } from '../loi.js';
import {
  LOAI, LOAI_DIEM, apSchema, diemCongKhaiSchema, hoSoApSchema, idParams, noiDungCongKhaiSchema, sanPhamCongKhaiSchema, trangSachSchema,
} from './schema.js';

const THU_MUC_ANH_MAU = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../seed/anh');
const KIEU_ANH: Record<string, string> = { svg: 'image/svg+xml', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

const COT_ND = `n.id, n.loai, n.tieu_de, n.tom_tat, n.than_bai, a.ma AS ap_ma, n.ngay_duyet, n.ngon_ngu, n.ai_ho_tro, n.anh_bia,
  n.nguon, n.du_lieu_mau, (SELECT count(*)::int FROM sach_trang s WHERE s.noi_dung_id = n.id) AS so_trang`;
const DANG_HIEN = `n.trang_thai = 'da_duyet'
  AND (n.lich_dang IS NULL OR n.lich_dang <= now())
  AND (n.lich_go IS NULL OR n.lich_go > now())`;
const ma = { type: 'string', pattern: '^[a-z0-9-]{2,40}$' } as const;

/** Liên hệ chỉ công khai khi chủ cơ sở đồng ý. */
const LIEN_HE = `CASE WHEN x.cong_khai_lien_he THEN x.lien_he ELSE NULL END AS lien_he`;
const COT_DIEM = `x.id, x.loai, x.ten, x.mo_ta, x.ap_id, a.ma AS ap_ma, a.ten AS ap_ten, x.dia_chi, x.vi_do::float8 AS vi_do,
  x.kinh_do::float8 AS kinh_do, x.gio_mo_cua, x.anh_bia, x.nguon, x.du_lieu_mau, ${LIEN_HE}`;
const COT_SP = `x.id, x.ten, x.chu_the, x.ap_id, a.ma AS ap_ma, a.ten AS ap_ten, d.id AS diem_id, d.ten AS diem_ten, x.hang_sao, x.nam_cong_nhan,
  x.mua_vu, x.mo_ta, x.gia_tham_khao, x.anh_bia, x.nguon, x.du_lieu_mau, ${LIEN_HE}`;

export const tuyenCongKhai: FastifyPluginAsync = async (app) => {
  const tag = { tags: ['Công khai'] };

  app.get('/ap', {
    schema: { ...tag, summary: 'Danh sách ấp', response: { 200: { type: 'array', items: apSchema } } },
  }, async () => (await app.pool.query('SELECT id, ma, ten, thu_tu FROM ap ORDER BY thu_tu, ten')).rows);

  app.get<{ Params: { ma: string } }>('/ap/:ma', {
    schema: { ...tag, summary: 'Hồ sơ một ấp', params: { type: 'object', required: ['ma'], properties: { ma } }, response: { 200: hoSoApSchema } },
  }, async (req) => {
    const row = (await app.pool.query(`SELECT id, ma, ten, thu_tu, gioi_thieu, so_ho, so_dan, dia_chi_nvh, vi_do::float8 AS vi_do,
      kinh_do::float8 AS kinh_do, anh_bia, du_lieu_mau FROM ap WHERE ma = $1`, [req.params.ma])).rows[0];
    if (!row) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy ấp');
    return row;
  });

  app.get<{ Querystring: { ap?: string; loai?: string; trang: number; so_luong: number } }>('/noi-dung', {
    schema: {
      ...tag, summary: 'Nội dung đã duyệt, trong thời gian đăng; lọc theo ấp thì gồm cả nội dung chung của xã',
      querystring: {
        type: 'object', additionalProperties: false,
        properties: {
          ap: ma, loai: { type: 'string', enum: LOAI },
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
    return (await app.pool.query(
      `SELECT ${COT_ND} FROM noi_dung n LEFT JOIN ap a ON a.id = n.ap_id
       WHERE ${dk.join(' AND ')} ORDER BY n.ngay_duyet DESC, n.id DESC
       LIMIT $${ts.length - 1} OFFSET $${ts.length}`, ts)).rows;
  });

  app.get<{ Params: { id: number } }>('/noi-dung/:id', {
    schema: { ...tag, params: idParams, response: { 200: noiDungCongKhaiSchema } },
  }, async (req) => {
    const { rows } = await app.pool.query(
      `SELECT ${COT_ND} FROM noi_dung n LEFT JOIN ap a ON a.id = n.ap_id WHERE n.id = $1 AND ${DANG_HIEN}`, [req.params.id]);
    if (!rows[0]) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy nội dung');
    return rows[0];
  });

  app.get<{ Params: { id: number } }>('/noi-dung/:id/trang', {
    schema: { ...tag, summary: 'Các trang của sách lật trang', params: idParams, response: { 200: { type: 'array', items: trangSachSchema } } },
  }, async (req) => {
    const ok = await app.pool.query(`SELECT 1 FROM noi_dung n WHERE n.id = $1 AND n.loai = 'sach' AND ${DANG_HIEN}`, [req.params.id]);
    if (!ok.rowCount) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy sách');
    return (await app.pool.query('SELECT so_trang, tieu_de, noi_dung, anh, chu_thich FROM sach_trang WHERE noi_dung_id = $1 ORDER BY so_trang', [req.params.id])).rows;
  });

  // Bản đồ: GeoJSON FeatureCollection (RFC 7946), tọa độ [kinh độ, vĩ độ].
  app.get<{ Querystring: { ap?: string; loai?: string; bbox?: string } }>('/diem', {
    schema: {
      ...tag, summary: 'Các điểm đã duyệt dạng GeoJSON',
      querystring: {
        type: 'object', additionalProperties: false,
        properties: {
          ap: ma, loai: { type: 'string', enum: LOAI_DIEM },
          bbox: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?(,-?\\d+(\\.\\d+)?){3}$' },
        },
      },
    },
  }, async (req, reply) => {
    const { ap, loai, bbox } = req.query;
    const dk = [`x.trang_thai = 'da_duyet'`];
    const ts: unknown[] = [];
    if (ap) { ts.push(ap); dk.push(`a.ma = $${ts.length}`); }
    if (loai) { ts.push(loai); dk.push(`x.loai = $${ts.length}`); }
    if (bbox) {
      const [w, s, e, n] = bbox.split(',').map(Number);
      ts.push(w, s, e, n);
      dk.push(`x.vi_tri && ST_MakeEnvelope($${ts.length - 3}, $${ts.length - 2}, $${ts.length - 1}, $${ts.length}, 4326)`);
    }
    const { rows } = await app.pool.query(`SELECT ${COT_DIEM} FROM diem x LEFT JOIN ap a ON a.id = x.ap_id WHERE ${dk.join(' AND ')} ORDER BY x.ten LIMIT 2000`, ts);
    reply.type('application/geo+json');
    return {
      type: 'FeatureCollection',
      features: rows.map(({ vi_do, kinh_do, ...p }) => ({ type: 'Feature', id: p.id, geometry: { type: 'Point', coordinates: [kinh_do, vi_do] }, properties: p })),
    };
  });

  app.get<{ Params: { id: number } }>('/diem/:id', {
    schema: { ...tag, params: idParams, response: { 200: diemCongKhaiSchema } },
  }, async (req) => {
    const row = (await app.pool.query(`SELECT ${COT_DIEM} FROM diem x LEFT JOIN ap a ON a.id = x.ap_id WHERE x.id = $1 AND x.trang_thai = 'da_duyet'`, [req.params.id])).rows[0];
    if (!row) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy điểm');
    return row;
  });

  app.get<{ Querystring: { ap?: string; ocop?: boolean } }>('/san-pham', {
    schema: {
      ...tag, summary: 'Sản phẩm OCOP, sản phẩm đặc trưng đã duyệt',
      querystring: { type: 'object', additionalProperties: false, properties: { ap: ma, ocop: { type: 'boolean' } } },
      response: { 200: { type: 'array', items: sanPhamCongKhaiSchema } },
    },
  }, async (req) => {
    const { ap, ocop } = req.query;
    const dk = [`x.trang_thai = 'da_duyet'`];
    const ts: unknown[] = [];
    if (ap) { ts.push(ap); dk.push(`a.ma = $${ts.length}`); }
    if (ocop !== undefined) { ts.push(ocop); dk.push(`(x.hang_sao IS NOT NULL) = $${ts.length}`); }
    return (await app.pool.query(`SELECT ${COT_SP} FROM san_pham x LEFT JOIN ap a ON a.id = x.ap_id LEFT JOIN diem d ON d.id = x.diem_id AND d.trang_thai = 'da_duyet'
      WHERE ${dk.join(' AND ')} ORDER BY x.hang_sao DESC NULLS LAST, x.ten LIMIT 500`, ts)).rows;
  });

  app.get<{ Params: { id: number } }>('/san-pham/:id', {
    schema: { ...tag, params: idParams, response: { 200: sanPhamCongKhaiSchema } },
  }, async (req) => {
    const row = (await app.pool.query(`SELECT ${COT_SP} FROM san_pham x LEFT JOIN ap a ON a.id = x.ap_id LEFT JOIN diem d ON d.id = x.diem_id AND d.trang_thai = 'da_duyet'
      WHERE x.id = $1 AND x.trang_thai = 'da_duyet'`, [req.params.id])).rows[0];
    if (!row) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy sản phẩm');
    return row;
  });

  // Ảnh minh họa của bộ dữ liệu mẫu (tên tệp kiểm tra chặt, chỉ đọc trong thư mục ảnh mẫu).
  app.get<{ Params: { ten: string } }>('/anh-mau/:ten', {
    schema: { hide: true, params: { type: 'object', required: ['ten'], properties: { ten: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{0,80}\\.(svg|jpg|png|webp)$' } } } },
  }, async (req, reply) => {
    const duoi = req.params.ten.split('.').pop()!;
    let du: Buffer;
    try {
      du = await readFile(path.join(THU_MUC_ANH_MAU, path.basename(req.params.ten)));
    } catch {
      throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy ảnh');
    }
    return reply.type(KIEU_ANH[duoi]!).header('Cache-Control', 'public, max-age=86400')
      .header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox").send(du);
  });
};
