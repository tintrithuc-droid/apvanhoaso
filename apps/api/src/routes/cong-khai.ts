import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyPluginAsync } from 'fastify';
import { LoiApi } from '../loi.js';
import { ghiThongKe } from './may-tram.js';
import { tuyenDocTep } from './tep.js';
import {
  LOAI, LOAI_DIEM, apSchema, diemCongKhaiSchema, hoSoApSchema, idParams, keSachSchema, noiDungCongKhaiSchema, sanPhamCongKhaiSchema, trangSachSchema,
} from './schema.js';

const THU_MUC_ANH_MAU = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../seed/anh');
const KIEU_ANH: Record<string, string> = { svg: 'image/svg+xml', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** Danh sách không trả thân bài (nặng); trang chi tiết trả đủ. */
const COT_ND_DS = `n.id, n.loai, n.tieu_de, n.tom_tat, a.ma AS ap_ma, n.ngay_duyet, n.ngon_ngu, n.ai_ho_tro, n.anh_bia,
  n.nguon, n.du_lieu_mau, (SELECT count(*)::int FROM sach_trang s WHERE s.noi_dung_id = n.id) AS so_trang,
  n.bat_dau, n.ket_thuc, n.dia_diem, n.ke_id, n.tac_gia, n.kieu_sach`;
/** Sự kiện còn hiệu lực: chưa kết thúc (không ghi giờ kết thúc thì tính 3 giờ sau khi bắt đầu). */
const SU_KIEN_CON = `coalesce(n.ket_thuc, n.bat_dau + interval '3 hours') >= now()`;
const COT_ND = `${COT_ND_DS.replace('n.tom_tat,', 'n.tom_tat, n.than_bai,')}`;
const DANG_HIEN = `n.trang_thai = 'da_duyet'
  AND (n.lich_dang IS NULL OR n.lich_dang <= now())
  AND (n.lich_go IS NULL OR n.lich_go > now())`;
const ma = { type: 'string', pattern: '^[a-z0-9-]{2,40}$' } as const;

/** Liên hệ chỉ công khai khi chủ cơ sở đồng ý. */
const LIEN_HE = `CASE WHEN x.cong_khai_lien_he THEN x.lien_he ELSE NULL END AS lien_he`;
const COT_DIEM = `x.id, x.loai, x.ten, x.mo_ta, x.ap_id, a.ma AS ap_ma, a.ten AS ap_ten, x.dia_chi, x.vi_do::float8 AS vi_do,
  x.kinh_do::float8 AS kinh_do, x.gio_mo_cua, x.anh_bia, x.nguon, x.du_lieu_mau, ${LIEN_HE},
  x.ds_anh, x.noi_bat, x.phi_tham_quan, x.gui_xe, x.loi_xe_lan, x.gio_theo_ngay, x.duong_vao, x.ngay_duyet AS ngay_cap_nhat`;
const COT_SP = `x.id, x.ten, x.chu_the, x.ap_id, a.ma AS ap_ma, a.ten AS ap_ten, d.id AS diem_id, d.ten AS diem_ten, x.hang_sao, x.nam_cong_nhan,
  x.mua_vu, x.mo_ta, x.gia_tham_khao, x.anh_bia, x.nguon, x.du_lieu_mau, ${LIEN_HE}`;

export const tuyenCongKhai: FastifyPluginAsync = async (app) => {
  const tag = { tags: ['Công khai'] };

  app.get('/ap', {
    schema: { ...tag, summary: 'Danh sách ấp', response: { 200: { type: 'array', items: apSchema } } },
  }, async (req) => (await req.db.query('SELECT id, ma, ten, thu_tu FROM ap ORDER BY thu_tu, ten')).rows);

  app.get<{ Params: { ma: string } }>('/ap/:ma', {
    schema: { ...tag, summary: 'Hồ sơ một ấp', params: { type: 'object', required: ['ma'], properties: { ma } }, response: { 200: hoSoApSchema } },
  }, async (req) => {
    const row = (await req.db.query(`SELECT id, ma, ten, thu_tu, gioi_thieu, so_ho, so_dan, dia_chi_nvh, vi_do::float8 AS vi_do,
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
    // Sự kiện: chỉ việc sắp tới hoặc đang diễn ra, gần nhất trước ("Tuần này ở ấp").
    if (loai === 'su_kien') dk.push(SU_KIEN_CON);
    ts.push(so_luong, (trang - 1) * so_luong);
    return (await req.db.query(
      `SELECT ${COT_ND_DS} FROM noi_dung n LEFT JOIN ap a ON a.id = n.ap_id
       WHERE ${dk.join(' AND ')} ORDER BY ${loai === 'su_kien' ? 'n.bat_dau ASC, n.id ASC' : 'n.ngay_duyet DESC, n.id DESC'}
       LIMIT $${ts.length - 1} OFFSET $${ts.length}`, ts)).rows;
  });

  app.get<{ Params: { id: number } }>('/noi-dung/:id', {
    schema: { ...tag, params: idParams, response: { 200: noiDungCongKhaiSchema } },
  }, async (req) => {
    const { rows } = await req.db.query(
      `SELECT ${COT_ND} FROM noi_dung n LEFT JOIN ap a ON a.id = n.ap_id WHERE n.id = $1 AND ${DANG_HIEN}`, [req.params.id]);
    if (!rows[0]) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy nội dung');
    return rows[0];
  });

  app.get<{ Params: { id: number } }>('/noi-dung/:id/trang', {
    schema: { ...tag, summary: 'Các trang của sách lật trang', params: idParams, response: { 200: { type: 'array', items: trangSachSchema } } },
  }, async (req) => {
    const ok = await req.db.query(`SELECT 1 FROM noi_dung n WHERE n.id = $1 AND n.loai = 'sach' AND ${DANG_HIEN}`, [req.params.id]);
    if (!ok.rowCount) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy sách');
    return (await req.db.query('SELECT so_trang, tieu_de, noi_dung, anh, chu_thich FROM sach_trang WHERE noi_dung_id = $1 ORDER BY so_trang', [req.params.id])).rows;
  });

  // Tủ sách: mọi kệ và mọi sách đang đăng (không kèm trang) trong một lần gọi; lọc theo ấp thì gồm cả sách chung của xã.
  app.get<{ Querystring: { ap?: string } }>('/ke-sach', {
    schema: {
      ...tag, summary: 'Tủ sách: các kệ và sách đang đăng',
      querystring: { type: 'object', additionalProperties: false, properties: { ap: ma } },
      response: {
        200: {
          type: 'object',
          properties: {
            ke: { type: 'array', items: keSachSchema },
            sach: { type: 'array', items: noiDungCongKhaiSchema },
          },
        },
      },
    },
  }, async (req) => {
    const ts: unknown[] = [];
    let dk = `${DANG_HIEN} AND n.loai = 'sach'`;
    if (req.query.ap) { ts.push(req.query.ap); dk += ' AND (n.ap_id IS NULL OR a.ma = $1)'; }
    const sach = (await req.db.query(
      `SELECT ${COT_ND_DS} FROM noi_dung n LEFT JOIN ap a ON a.id = n.ap_id WHERE ${dk} ORDER BY n.ngay_duyet DESC, n.id DESC LIMIT 1000`, ts)).rows;
    const ke = (await req.db.query('SELECT id, ten, thu_tu FROM ke_sach ORDER BY thu_tu, id')).rows;
    return { ke, sach };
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
    const { rows } = await req.db.query(`SELECT ${COT_DIEM} FROM diem x LEFT JOIN ap a ON a.id = x.ap_id WHERE ${dk.join(' AND ')} ORDER BY x.ten LIMIT 2000`, ts);
    reply.type('application/geo+json');
    return {
      type: 'FeatureCollection',
      features: rows.map(({ vi_do, kinh_do, ...p }) => ({ type: 'Feature', id: p.id, geometry: { type: 'Point', coordinates: [kinh_do, vi_do] }, properties: p })),
    };
  });

  app.get<{ Params: { id: number } }>('/diem/:id', {
    schema: { ...tag, params: idParams, response: { 200: diemCongKhaiSchema } },
  }, async (req) => {
    const row = (await req.db.query(`SELECT ${COT_DIEM} FROM diem x LEFT JOIN ap a ON a.id = x.ap_id WHERE x.id = $1 AND x.trang_thai = 'da_duyet'`, [req.params.id])).rows[0];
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
    return (await req.db.query(`SELECT ${COT_SP} FROM san_pham x LEFT JOIN ap a ON a.id = x.ap_id LEFT JOIN diem d ON d.id = x.diem_id AND d.trang_thai = 'da_duyet'
      WHERE ${dk.join(' AND ')} ORDER BY x.hang_sao DESC NULLS LAST, x.ten LIMIT 500`, ts)).rows;
  });

  app.get<{ Params: { id: number } }>('/san-pham/:id', {
    schema: { ...tag, params: idParams, response: { 200: sanPhamCongKhaiSchema } },
  }, async (req) => {
    const row = (await req.db.query(`SELECT ${COT_SP} FROM san_pham x LEFT JOIN ap a ON a.id = x.ap_id LEFT JOIN diem d ON d.id = x.diem_id AND d.trang_thai = 'da_duyet'
      WHERE x.id = $1 AND x.trang_thai = 'da_duyet'`, [req.params.id])).rows[0];
    if (!row) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy sản phẩm');
    return row;
  });

  await app.register(tuyenDocTep);

  // ---- Tuyến tham quan công khai ----
  const COT_TUYEN = `t.id, t.ten, t.mo_ta, t.ap_id, a.ma AS ap_ma, t.thoi_luong,
    (SELECT coalesce(json_agg(json_build_object('id', d.id, 'ten', d.ten, 'loai', d.loai, 'vi_do', d.vi_do::float8, 'kinh_do', d.kinh_do::float8, 'anh_bia', d.anh_bia)
       ORDER BY array_position(t.ds_diem, d.id)), '[]') FROM diem d WHERE d.id = ANY(t.ds_diem) AND d.trang_thai = 'da_duyet') AS diem`;
  app.get('/tuyen', { schema: { ...tag, summary: 'Tuyến tham quan đã công khai' } }, async (req) =>
    (await req.db.query(`SELECT ${COT_TUYEN} FROM tuyen t LEFT JOIN ap a ON a.id = t.ap_id WHERE t.cong_khai ORDER BY t.thu_tu, t.ten`)).rows);
  app.get<{ Params: { id: number } }>('/tuyen/:id', { schema: { ...tag, params: idParams } }, async (req) => {
    const row = (await req.db.query(`SELECT ${COT_TUYEN} FROM tuyen t LEFT JOIN ap a ON a.id = t.ap_id WHERE t.cong_khai AND t.id = $1`, [req.params.id])).rows[0];
    if (!row) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy tuyến');
    return row;
  });

  // ---- Lượt xem từ trang điện thoại (đếm theo ngày, không lưu địa chỉ IP hay định danh) ----
  app.post<{ Body: { loai: string; doi_tuong_id?: number; ap?: string } }>('/thong-ke/su-kien', {
    config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    schema: {
      ...tag, summary: 'Ghi một lượt xem từ trang điện thoại',
      body: {
        type: 'object', additionalProperties: false, required: ['loai'],
        properties: {
          loai: { type: 'string', enum: ['mo_trang', 'xem_noi_dung', 'xem_diem', 'xem_san_pham', 'nghe_doc'] },
          doi_tuong_id: { type: 'integer', minimum: 0, maximum: 9007199254740991 },
          ap: ma,
        },
      },
    },
  }, async (req, reply) => {
    const apId = req.body.ap ? (await req.db.query<{ id: number }>('SELECT id FROM ap WHERE ma = $1', [req.body.ap])).rows[0]?.id ?? 0 : 0;
    // Chỉ đếm lượt xem của dữ liệu đang công khai: số liệu không bị bơm bằng mã bất kỳ.
    const loai = req.body.loai;
    let doiTuong = loai === 'mo_trang' ? 0 : req.body.doi_tuong_id ?? 0;
    if (doiTuong) {
      const sql = loai === 'xem_diem' ? `SELECT 1 FROM diem WHERE id = $1 AND trang_thai = 'da_duyet'`
        : loai === 'xem_san_pham' ? `SELECT 1 FROM san_pham WHERE id = $1 AND trang_thai = 'da_duyet'`
          : loai === 'nghe_doc'
            // Nút nghe đọc có ở trang bài viết, điểm và sản phẩm: nhận mã của bất kỳ mục công khai nào.
            ? `SELECT 1 FROM noi_dung n WHERE n.id = $1 AND ${DANG_HIEN} UNION ALL SELECT 1 FROM diem WHERE id = $1 AND trang_thai = 'da_duyet'
               UNION ALL SELECT 1 FROM san_pham WHERE id = $1 AND trang_thai = 'da_duyet'`
            : `SELECT 1 FROM noi_dung n WHERE n.id = $1 AND ${DANG_HIEN}`;
      if (!(await req.db.query(sql, [doiTuong])).rowCount) return reply.status(204).send();
    } else if (loai !== 'mo_trang') {
      doiTuong = 0;
    }
    const ngay = (await req.db.query<{ d: string }>(`SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS d`)).rows[0]!.d;
    await ghiThongKe(req.db, [{ ngay, ap_id: apId, nguon: 'dien_thoai', loai, doi_tuong_id: doiTuong, so_luong: 1 }], 1);
    return reply.status(204).send();
  });

  // ---- Mã QR dán tại điểm, sản phẩm, nhà văn hóa: /d/<mã> (Caddy chuyển về đây) ----
  app.get<{ Params: { ma: string } }>('/qr/:ma', {
    schema: { ...tag, summary: 'Chuyển mã QR tới trang tương ứng và đếm lượt quét', params: { type: 'object', required: ['ma'], properties: { ma: { type: 'string', pattern: '^([dsnac][a-z0-9-]{1,60}|t[nsd][0-9]{1,15}(\\.[nsd][0-9]{1,15}){0,11}(_[a-z0-9-]{2,40})?)$' } } } },
  }, async (req, reply) => {
    const loai = req.params.ma[0]!;
    const phan = req.params.ma.slice(1);
    let dich = '/';
    let doiTuong = 0;
    let apId = 0;
    // c<id điểm>-<mã ấp>: mã QR "mang đường đi theo" trên màn hình tại ấp, mở chỉ đường từ nhà văn hóa ấp đó.
    const cd = loai === 'c' ? /^(\d{1,15})(?:-([a-z0-9-]{2,40}))?$/.exec(phan) : null;
    // t<n|s|d><id>.<…>_<mã ấp>: "Mang về điện thoại" – một mã cho mọi mục bà con đã lưu trên màn hình tại ấp.
    const tui = loai === 't' ? /^([nsd0-9.]+)(?:_([a-z0-9-]{2,40}))?$/.exec(phan) : null;
    if (tui) {
      const muc = [...new Set(tui[1]!.split('.'))].slice(0, 12).map((m) => ({ loai: m[0]!, id: Number(m.slice(1)) }));
      const BANG: Record<string, string> = { d: 'diem', s: 'san_pham', n: 'noi_dung' };
      const hop: string[] = [];
      for (const m of muc) {
        const dk = m.loai === 'n' ? `n.trang_thai = 'da_duyet' AND (n.lich_go IS NULL OR n.lich_go > now())` : `n.trang_thai = 'da_duyet'`;
        if ((await req.db.query(`SELECT 1 FROM ${BANG[m.loai]} n WHERE n.id = $1 AND ${dk}`, [m.id])).rowCount) hop.push(`${m.loai}${m.id}`);
      }
      const ap = tui[2] ? (await req.db.query<{ id: number }>('SELECT id FROM ap WHERE ma = $1', [tui[2]])).rows[0] : undefined;
      if (hop.length) {
        const ngay = (await req.db.query<{ d: string }>(`SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS d`)).rows[0]!.d;
        await ghiThongKe(req.db, hop.map((m) => ({ ngay, ap_id: ap?.id ?? 0, nguon: 'dien_thoai', loai: 'quet_qr', doi_tuong_id: Number(m.slice(1)), so_luong: 1 })), 1);
      }
      return reply.header('Cache-Control', 'no-store').redirect(`/mang-ve?ds=${hop.join('.')}&qr=1`, 302);
    }
    if (cd) {
      const r = (await req.db.query<{ ap_id: number | null }>(`SELECT ap_id FROM diem WHERE id = $1 AND trang_thai = 'da_duyet'`, [Number(cd[1])])).rows[0];
      if (r) {
        // Lượt quét tính cho ấp đặt màn hình (nơi người dân quét); mã ấp không có thì bỏ, mở chỉ đường từ vị trí người dùng.
        const ap = cd[2] ? (await req.db.query<{ id: number }>('SELECT id FROM ap WHERE ma = $1', [cd[2]])).rows[0] : undefined;
        dich = `/chi-duong/${cd[1]}${ap ? `?tu=${cd[2]}&` : '?'}`;
        doiTuong = Number(cd[1]); apId = ap?.id ?? r.ap_id ?? 0;
      }
    } else if (loai === 'a') {
      const a = (await req.db.query<{ id: number }>('SELECT id FROM ap WHERE ma = $1', [phan])).rows[0];
      if (a) { dich = `/ap/${phan}`; apId = a.id; doiTuong = a.id; }
    } else if (loai === 'n' && /^\d{1,15}p\d{1,3}$/.test(phan)) {
      // n<id>p<trang>: "Đọc tiếp trên điện thoại" từ màn hình tại ấp, mở sách đúng trang đang đọc.
      const [id, trang] = phan.split('p').map(Number) as [number, number];
      const r = (await req.db.query<{ ap_id: number | null }>(`SELECT ap_id FROM noi_dung WHERE id = $1 AND trang_thai = 'da_duyet'`, [id])).rows[0];
      if (r) { dich = `/noi-dung/${id}?trang=${trang}&`; doiTuong = id; apId = r.ap_id ?? 0; }
    } else if (/^\d{1,15}$/.test(phan)) {
      const bang = { d: 'diem', s: 'san_pham', n: 'noi_dung' }[loai]!;
      const duong = { d: 'diem', s: 'san-pham', n: 'noi-dung' }[loai]!;
      const r = (await req.db.query<{ ap_id: number | null }>(`SELECT ap_id FROM ${bang} WHERE id = $1 AND trang_thai = 'da_duyet'`, [Number(phan)])).rows[0];
      if (r) { dich = `/${duong}/${phan}`; doiTuong = Number(phan); apId = r.ap_id ?? 0; }
    }
    if (doiTuong) {
      const ngay = (await req.db.query<{ d: string }>(`SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS d`)).rows[0]!.d;
      await ghiThongKe(req.db, [{ ngay, ap_id: apId, nguon: 'dien_thoai', loai: 'quet_qr', doi_tuong_id: doiTuong, so_luong: 1 }], 1);
    }
    return reply.header('Cache-Control', 'no-store').redirect(`${dich}${dich.includes('?') ? '' : '?'}qr=1`, 302);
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
