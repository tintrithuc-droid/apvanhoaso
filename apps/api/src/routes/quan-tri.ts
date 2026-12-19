import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { canVaiTro, coVaiTro, type NguoiDung } from '../auth.js';
import { LoiApi } from '../loi.js';
import { LOAI, TRANG_THAI, apSchema, idParams, lyDoDauVao, noiDungDauVao, noiDungQuanTriSchema, noiDungSuaDauVao } from './schema.js';

interface NguoiDungPhamVi extends NguoiDung {
  apId: number | null;
}

type LoaiNoiDung = (typeof LOAI)[number];
type TrangThai = (typeof TRANG_THAI)[number];
interface NoiDungVao {
  loai: LoaiNoiDung; tieu_de: string; tom_tat: string; than_bai: string; ap_id: number | null;
  lich_dang: string | null; lich_go: string | null; ngon_ngu: string; ai_ho_tro: boolean;
}
interface DongNoiDung extends Record<string, unknown> {
  id: number; ap_id: number | null; trang_thai: TrangThai; nguoi_gui: string; nguoi_sua_cuoi: string | null;
}

const COT = `n.id, n.loai, n.tieu_de, n.tom_tat, n.than_bai, n.ap_id, a.ma AS ap_ma, n.trang_thai, n.ly_do,
  n.nguoi_gui, g.ho_ten AS nguoi_gui_ten, n.nguoi_sua_cuoi, n.nguoi_duyet, n.ngay_duyet, n.lich_dang, n.lich_go, n.ngon_ngu,
  n.ai_ho_tro, n.ngay_tao, n.ngay_sua`;
const TU = `FROM noi_dung n LEFT JOIN ap a ON a.id = n.ap_id LEFT JOIN nguoi_dung g ON g.id = n.nguoi_gui`;

const VAI_TRO_NOI_DUNG = ['quan_tri_xa', 'duyet_noi_dung', 'can_bo_ap'] as const;
const laNguoiDuyet = (nd: NguoiDung) => coVaiTro(nd, 'quan_tri_xa', 'duyet_noi_dung');

async function giaoDich<T>(pool: pg.Pool, fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const kq = await fn(c);
    await c.query('COMMIT');
    return kq;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

async function ghiNhatKy(c: pg.PoolClient, nguoi: string, hanhDong: string, doiTuong: string, truoc: unknown, sau: unknown) {
  await c.query('INSERT INTO nhat_ky (nguoi, hanh_dong, doi_tuong, truoc, sau) VALUES ($1, $2, $3, $4, $5)',
    [nguoi, hanhDong, doiTuong, truoc === null ? null : JSON.stringify(truoc), sau === null ? null : JSON.stringify(sau)]);
}

function nguoi(req: FastifyRequest): NguoiDungPhamVi {
  return req.nguoiDung as NguoiDungPhamVi;
}

/** Cán bộ ấp chỉ thao tác trong ấp của mình; người duyệt và quản trị xã thao tác toàn xã. */
function kiemPhamVi(nd: NguoiDungPhamVi, apId: number | null) {
  if (laNguoiDuyet(nd)) return;
  if (nd.apId === null || apId !== nd.apId) throw new LoiApi(403, 'ngoai_pham_vi', 'Nội dung không thuộc ấp được phân công');
}

async function layKhoa(c: pg.PoolClient, id: number): Promise<DongNoiDung> {
  const { rows } = await c.query<DongNoiDung>('SELECT * FROM noi_dung WHERE id = $1 FOR UPDATE', [id]);
  if (!rows[0]) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy nội dung');
  return rows[0];
}

async function docMot(c: pg.Pool | pg.PoolClient, id: number) {
  return (await c.query(`SELECT ${COT} ${TU} WHERE n.id = $1`, [id])).rows[0];
}

function kiemLich(b: NoiDungVao) {
  if (b.lich_dang && b.lich_go && new Date(b.lich_go) <= new Date(b.lich_dang)) {
    throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Thời điểm gỡ phải sau thời điểm đăng');
  }
}

export const tuyenQuanTri: FastifyPluginAsync = async (app) => {
  // Mọi tuyến quản trị đều cần đăng nhập; đồng bộ hồ sơ người dùng vào CSDL.
  app.addHook('onRequest', async (req) => {
    const nd = await app.xacThuc(req);
    if (nd.vaiTro.length === 0) throw new LoiApi(403, 'chua_phan_quyen', 'Tài khoản chưa được phân quyền trong hệ thống');
    let apId: number | null = null;
    if (nd.apMa) {
      const r = await app.pool.query<{ id: number }>('SELECT id FROM ap WHERE ma = $1', [nd.apMa]);
      apId = r.rows[0]?.id ?? null;
    }
    await app.pool.query(
      `INSERT INTO nguoi_dung (id, ho_ten, vai_tro, ap_id, lan_cuoi) VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (id) DO UPDATE SET ho_ten = EXCLUDED.ho_ten, vai_tro = EXCLUDED.vai_tro, ap_id = EXCLUDED.ap_id, lan_cuoi = now()`,
      [nd.id, nd.hoTen, nd.vaiTro, apId]);
    req.nguoiDung = { ...nd, apId } as NguoiDungPhamVi;
  });

  const bao = { security: [{ oidc: [] }] };

  app.get('/toi', {
    schema: { tags: ['Quản trị'], summary: 'Thông tin tài khoản đang đăng nhập', ...bao },
  }, async (req) => {
    const nd = nguoi(req);
    return { id: nd.id, ho_ten: nd.hoTen, vai_tro: nd.vaiTro, ap_ma: nd.apMa, ap_id: nd.apId };
  });

  // ---- Ấp ----
  const apDauVao = {
    type: 'object', additionalProperties: false, required: ['ma', 'ten'],
    properties: {
      ma: { type: 'string', pattern: '^[a-z0-9-]{2,40}$' },
      ten: { type: 'string', minLength: 2, maxLength: 120 },
      thu_tu: { type: 'integer', minimum: 0, maximum: 1000, default: 0 },
    },
  } as const;

  app.post<{ Body: { ma: string; ten: string; thu_tu: number } }>('/ap', {
    schema: { tags: ['Quản trị'], summary: 'Thêm ấp', body: apDauVao, response: { 201: apSchema }, ...bao },
  }, async (req, reply) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa');
    const ap = await giaoDich(app.pool, async (c) => {
      const dup = await c.query('SELECT 1 FROM ap WHERE ma = $1', [req.body.ma]);
      if (dup.rowCount) throw new LoiApi(409, 'trung_ma', 'Mã ấp đã tồn tại');
      const { rows } = await c.query('INSERT INTO ap (ma, ten, thu_tu) VALUES ($1, $2, $3) RETURNING id, ma, ten, thu_tu',
        [req.body.ma, req.body.ten, req.body.thu_tu]);
      await ghiNhatKy(c, nd.id, 'them_ap', `ap:${rows[0].id}`, null, rows[0]);
      return rows[0];
    });
    return reply.status(201).send(ap);
  });

  app.put<{ Params: { id: number }; Body: { ma: string; ten: string; thu_tu: number } }>('/ap/:id', {
    schema: { tags: ['Quản trị'], summary: 'Sửa ấp', params: idParams, body: apDauVao, response: { 200: apSchema }, ...bao },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa');
    return giaoDich(app.pool, async (c) => {
      const cu = (await c.query('SELECT id, ma, ten, thu_tu FROM ap WHERE id = $1 FOR UPDATE', [req.params.id])).rows[0];
      if (!cu) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy ấp');
      const dup = await c.query('SELECT 1 FROM ap WHERE ma = $1 AND id <> $2', [req.body.ma, req.params.id]);
      if (dup.rowCount) throw new LoiApi(409, 'trung_ma', 'Mã ấp đã tồn tại');
      const { rows } = await c.query('UPDATE ap SET ma = $2, ten = $3, thu_tu = $4 WHERE id = $1 RETURNING id, ma, ten, thu_tu',
        [req.params.id, req.body.ma, req.body.ten, req.body.thu_tu]);
      await ghiNhatKy(c, nd.id, 'sua_ap', `ap:${cu.id}`, cu, rows[0]);
      return rows[0];
    });
  });

  // ---- Nội dung ----
  app.get<{ Querystring: { trang_thai?: TrangThai; loai?: LoaiNoiDung; ap_id?: number; q?: string; trang: number; so_luong: number } }>('/noi-dung', {
    schema: {
      tags: ['Quản trị'], summary: 'Danh sách nội dung theo phạm vi tài khoản', ...bao,
      querystring: {
        type: 'object', additionalProperties: false,
        properties: {
          trang_thai: { type: 'string', enum: TRANG_THAI },
          loai: { type: 'string', enum: LOAI },
          ap_id: { type: 'integer', minimum: 1 },
          q: { type: 'string', minLength: 1, maxLength: 100 },
          trang: { type: 'integer', minimum: 1, maximum: 10000, default: 1 },
          so_luong: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
        },
      },
      response: { 200: { type: 'object', properties: { tong: { type: 'integer' }, muc: { type: 'array', items: noiDungQuanTriSchema } } } },
    },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, ...VAI_TRO_NOI_DUNG);
    const { trang_thai, loai, ap_id, q, trang, so_luong } = req.query;
    const dk: string[] = ['TRUE'];
    const ts: unknown[] = [];
    const them = (sql: string, v: unknown) => { ts.push(v); dk.push(sql.replace('?', `$${ts.length}`)); };
    if (!laNguoiDuyet(nd)) {
      if (nd.apId === null) return { tong: 0, muc: [] };
      them('n.ap_id = ?', nd.apId);
    }
    if (trang_thai) them('n.trang_thai = ?', trang_thai);
    if (loai) them('n.loai = ?', loai);
    if (ap_id) them('n.ap_id = ?', ap_id);
    if (q) them(`n.tieu_de ILIKE ?`, `%${q.replace(/[\\%_]/g, '\\$&')}%`);
    const where = dk.join(' AND ');
    const tong = Number((await app.pool.query(`SELECT count(*) ${TU} WHERE ${where}`, ts)).rows[0].count);
    const muc = (await app.pool.query(
      `SELECT ${COT} ${TU} WHERE ${where} ORDER BY n.ngay_sua DESC, n.id DESC LIMIT $${ts.length + 1} OFFSET $${ts.length + 2}`,
      [...ts, so_luong, (trang - 1) * so_luong])).rows;
    return { tong, muc };
  });

  app.get('/hang-cho', {
    schema: {
      tags: ['Quản trị'], summary: 'Hàng chờ duyệt, cũ nhất trước', ...bao,
      response: { 200: { type: 'array', items: noiDungQuanTriSchema } },
    },
  }, async (req) => {
    canVaiTro(nguoi(req), 'quan_tri_xa', 'duyet_noi_dung');
    return (await app.pool.query(`SELECT ${COT} ${TU} WHERE n.trang_thai = 'cho_duyet' ORDER BY n.ngay_sua ASC, n.id ASC LIMIT 200`)).rows;
  });

  app.get<{ Params: { id: number } }>('/noi-dung/:id', {
    schema: { tags: ['Quản trị'], params: idParams, response: { 200: noiDungQuanTriSchema }, ...bao },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, ...VAI_TRO_NOI_DUNG);
    const row = await docMot(app.pool, req.params.id);
    if (!row) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy nội dung');
    kiemPhamVi(nd, row.ap_id);
    return row;
  });

  app.post<{ Body: NoiDungVao }>('/noi-dung', {
    schema: { tags: ['Quản trị'], summary: 'Tạo nội dung (bản nháp)', body: noiDungDauVao, response: { 201: noiDungQuanTriSchema }, ...bao },
  }, async (req, reply) => {
    const nd = nguoi(req);
    canVaiTro(nd, ...VAI_TRO_NOI_DUNG);
    const b = req.body;
    const apId = b.ap_id ?? (laNguoiDuyet(nd) ? null : nd.apId);
    kiemPhamVi(nd, apId);
    kiemLich(b);
    const row = await giaoDich(app.pool, async (c) => {
      const { rows } = await c.query<{ id: number }>(
        `INSERT INTO noi_dung (loai, tieu_de, tom_tat, than_bai, ap_id, lich_dang, lich_go, ngon_ngu, ai_ho_tro, nguoi_gui)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
        [b.loai, b.tieu_de.trim(), b.tom_tat, b.than_bai, apId, b.lich_dang, b.lich_go, b.ngon_ngu, b.ai_ho_tro, nd.id]);
      const moi = await docMot(c, rows[0]!.id);
      await ghiNhatKy(c, nd.id, 'tao', `noi_dung:${moi.id}`, null, moi);
      return moi;
    });
    return reply.status(201).send(row);
  });

  app.put<{ Params: { id: number }; Body: NoiDungVao }>('/noi-dung/:id', {
    schema: { tags: ['Quản trị'], summary: 'Sửa nội dung', params: idParams, body: noiDungSuaDauVao, response: { 200: noiDungQuanTriSchema }, ...bao },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, ...VAI_TRO_NOI_DUNG);
    const b = req.body;
    kiemLich(b);
    return giaoDich(app.pool, async (c) => {
      const cu = await layKhoa(c, req.params.id);
      kiemPhamVi(nd, cu.ap_id);
      const apMoi = laNguoiDuyet(nd) ? b.ap_id : cu.ap_id;
      // Đang chờ duyệt thì không sửa: người duyệt trả lại kèm lý do để người gửi sửa.
      const choSua: TrangThai[] = laNguoiDuyet(nd) ? ['nhap', 'tra_lai', 'go'] : ['nhap', 'tra_lai'];
      if (!choSua.includes(cu.trang_thai)) {
        throw new LoiApi(409, 'sai_trang_thai', 'Nội dung ở trạng thái này không sửa được; cần gỡ trước khi sửa');
      }
      const truoc = await docMot(c, cu.id);
      await c.query(
        `UPDATE noi_dung SET loai = $2, tieu_de = $3, tom_tat = $4, than_bai = $5, ap_id = $6, lich_dang = $7, lich_go = $8,
           ngon_ngu = $9, ai_ho_tro = $10, nguoi_sua_cuoi = $11, ngay_sua = now() WHERE id = $1`,
        [cu.id, b.loai, b.tieu_de.trim(), b.tom_tat, b.than_bai, apMoi, b.lich_dang, b.lich_go, b.ngon_ngu, b.ai_ho_tro, nd.id]);
      const sau = await docMot(c, cu.id);
      await ghiNhatKy(c, nd.id, 'sua', `noi_dung:${cu.id}`, truoc, sau);
      return sau;
    });
  });

  app.delete<{ Params: { id: number } }>('/noi-dung/:id', {
    schema: { tags: ['Quản trị'], summary: 'Xóa bản nháp', params: idParams, ...bao },
  }, async (req, reply) => {
    const nd = nguoi(req);
    canVaiTro(nd, ...VAI_TRO_NOI_DUNG);
    await giaoDich(app.pool, async (c) => {
      const cu = await layKhoa(c, req.params.id);
      kiemPhamVi(nd, cu.ap_id);
      if (cu.trang_thai !== 'nhap') throw new LoiApi(409, 'sai_trang_thai', 'Chỉ xóa được bản nháp; nội dung đã gửi thì dùng Gỡ');
      const truoc = await docMot(c, cu.id);
      await c.query('DELETE FROM noi_dung WHERE id = $1', [cu.id]);
      await ghiNhatKy(c, nd.id, 'xoa', `noi_dung:${cu.id}`, truoc, null);
    });
    return reply.status(204).send();
  });

  // ---- Chuyển trạng thái ----
  type ChuyenDoi = {
    duong: string; hanhDong: string; tu: TrangThai[]; den: TrangThai;
    chiNguoiDuyet: boolean; canLyDo: boolean;
  };
  const CHUYEN: ChuyenDoi[] = [
    { duong: 'gui-duyet', hanhDong: 'gui_duyet', tu: ['nhap', 'tra_lai', 'go'], den: 'cho_duyet', chiNguoiDuyet: false, canLyDo: false },
    { duong: 'duyet', hanhDong: 'duyet', tu: ['cho_duyet'], den: 'da_duyet', chiNguoiDuyet: true, canLyDo: false },
    { duong: 'tra-lai', hanhDong: 'tra_lai', tu: ['cho_duyet'], den: 'tra_lai', chiNguoiDuyet: true, canLyDo: true },
    { duong: 'go', hanhDong: 'go', tu: ['da_duyet'], den: 'go', chiNguoiDuyet: true, canLyDo: true },
  ];

  for (const cd of CHUYEN) {
    app.post<{ Params: { id: number }; Body: { ly_do?: string } }>(`/noi-dung/:id/${cd.duong}`, {
      schema: {
        tags: ['Quản trị'], params: idParams, ...bao,
        summary: `Chuyển trạng thái: ${cd.tu.join(', ')} → ${cd.den}`,
        ...(cd.canLyDo ? { body: lyDoDauVao } : {}),
        response: { 200: noiDungQuanTriSchema },
      },
    }, async (req) => {
      const nd = nguoi(req);
      canVaiTro(nd, ...(cd.chiNguoiDuyet ? (['quan_tri_xa', 'duyet_noi_dung'] as const) : VAI_TRO_NOI_DUNG));
      return giaoDich(app.pool, async (c) => {
        const cu = await layKhoa(c, req.params.id);
        kiemPhamVi(nd, cu.ap_id);
        if (!cd.tu.includes(cu.trang_thai)) {
          throw new LoiApi(409, 'sai_trang_thai', `Không thể ${cd.hanhDong.replace('_', ' ')} nội dung đang ở trạng thái ${cu.trang_thai}`);
        }
        if (cd.hanhDong === 'duyet' && (cu.nguoi_gui === nd.id || cu.nguoi_sua_cuoi === nd.id)) {
          throw new LoiApi(409, 'tu_duyet', 'Người tạo hoặc người sửa sau cùng không tự duyệt nội dung này');
        }
        const truoc = await docMot(c, cu.id);
        if (cd.den === 'da_duyet') {
          await c.query(`UPDATE noi_dung SET trang_thai = 'da_duyet', ly_do = NULL, nguoi_duyet = $2, ngay_duyet = now(), ngay_sua = now() WHERE id = $1`, [cu.id, nd.id]);
        } else if (cd.canLyDo) {
          await c.query(`UPDATE noi_dung SET trang_thai = $2, ly_do = $3, nguoi_duyet = $4, ngay_sua = now() WHERE id = $1`, [cu.id, cd.den, req.body!.ly_do!.trim(), nd.id]);
        } else {
          await c.query(`UPDATE noi_dung SET trang_thai = $2, ngay_sua = now() WHERE id = $1`, [cu.id, cd.den]);
        }
        const sau = await docMot(c, cu.id);
        await ghiNhatKy(c, nd.id, cd.hanhDong, `noi_dung:${cu.id}`, truoc, sau);
        return sau;
      });
    });
  }

  // ---- Nhật ký ----
  app.get<{ Querystring: { doi_tuong?: string; so_luong: number } }>('/nhat-ky', {
    schema: {
      tags: ['Quản trị'], summary: 'Nhật ký thao tác', ...bao,
      querystring: {
        type: 'object', additionalProperties: false,
        properties: {
          doi_tuong: { type: 'string', pattern: '^[a-z_]+:[0-9]+$' },
          so_luong: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
        },
      },
    },
  }, async (req) => {
    canVaiTro(nguoi(req), 'quan_tri_xa', 'duyet_noi_dung');
    const { doi_tuong, so_luong } = req.query;
    const { rows } = doi_tuong
      ? await app.pool.query(`SELECT k.*, d.ho_ten AS nguoi_ten FROM nhat_ky k LEFT JOIN nguoi_dung d ON d.id = k.nguoi WHERE doi_tuong = $1 ORDER BY thoi_diem DESC, k.id DESC LIMIT $2`, [doi_tuong, so_luong])
      : await app.pool.query(`SELECT k.*, d.ho_ten AS nguoi_ten FROM nhat_ky k LEFT JOIN nguoi_dung d ON d.id = k.nguoi ORDER BY thoi_diem DESC, k.id DESC LIMIT $1`, [so_luong]);
    return rows;
  });
};
