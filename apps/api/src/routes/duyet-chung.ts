import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { canVaiTro, coVaiTro, type NguoiDung, type VaiTro } from '../auth.js';
import type { Csdl } from '../csdl.js';
import { LoiApi } from '../loi.js';
import { TRANG_THAI, idParams, lyDoDauVao } from './schema.js';

export type TrangThai = (typeof TRANG_THAI)[number];
export interface NguoiDungPhamVi extends NguoiDung { apId: number | null }
interface Dong extends Record<string, unknown> {
  id: number; ap_id: number | null; trang_thai: TrangThai; nguoi_gui: string; nguoi_sua_cuoi: string | null;
}

export const VAI_TRO_SOAN = ['quan_tri_xa', 'duyet_noi_dung', 'can_bo_ap'] as const satisfies readonly VaiTro[];
export const laNguoiDuyet = (nd: NguoiDung) => coVaiTro(nd, 'quan_tri_xa', 'duyet_noi_dung');
export const nguoi = (req: FastifyRequest) => req.nguoiDung as NguoiDungPhamVi;

export async function giaoDich<T>(pool: { connect(): Promise<pg.PoolClient> }, fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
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

export async function ghiNhatKy(c: pg.PoolClient, nguoiId: string, hanhDong: string, doiTuong: string, truoc: unknown, sau: unknown) {
  await c.query('INSERT INTO nhat_ky (nguoi, hanh_dong, doi_tuong, truoc, sau) VALUES ($1, $2, $3, $4, $5)',
    [nguoiId, hanhDong, doiTuong, truoc == null ? null : JSON.stringify(truoc), sau == null ? null : JSON.stringify(sau)]);
}

/** Cán bộ ấp chỉ thao tác trong ấp của mình; người duyệt và quản trị xã thao tác toàn xã. */
export function kiemPhamVi(nd: NguoiDungPhamVi, apId: number | null, ten = 'Dữ liệu') {
  if (laNguoiDuyet(nd)) return;
  if (nd.apId === null || apId !== nd.apId) throw new LoiApi(403, 'ngoai_pham_vi', `${ten} không thuộc ấp được phân công`);
}

/** Mô tả một loại dữ liệu đi qua quy trình nháp → chờ duyệt → đã đăng / trả lại / gỡ. */
export interface TaiNguyen {
  duong: string;          // đoạn URL, ví dụ 'noi-dung'
  bang: string;           // tên bảng
  ten: string;            // tên hiển thị trong thông báo
  chon: string;           // danh sách cột đọc, bảng chính có bí danh x
  tu: string;             // mệnh đề FROM, bảng chính bí danh x
  cotGhi: string[];       // cột lấy từ thân yêu cầu khi tạo/sửa
  timTheo: string;        // cột tìm kiếm
  dauVao: object;
  dauVaoSua: object;
  schemaRa: object;
  locThem?: Record<string, { schema: object; sql: string }>;
  kiemTra?: (b: Record<string, unknown>) => void;
  sauGhi?: (c: pg.PoolClient, id: number) => Promise<void>;
  /** Kiểm tra cần đọc CSDL (ví dụ khóa ngoại thuộc phạm vi người dùng), chạy trong giao dịch trước khi ghi. */
  kiemGhi?: (c: pg.PoolClient, nd: NguoiDungPhamVi, b: Record<string, unknown>) => Promise<void>;
}

/** Ô một dòng: bỏ khoảng trắng hai đầu. Ô nhiều dòng (thân bài, mô tả) giữ nguyên để không mất định dạng. */
const MOT_DONG = ['tieu_de', 'ten', 'chu_the', 'tom_tat', 'nguon', 'lien_he', 'dia_chi', 'gio_mo_cua', 'mua_vu', 'gia_tham_khao', 'phi_tham_quan', 'gui_xe', 'dia_diem'];
const TOI_THIEU: Record<string, number> = { tieu_de: 3, ten: 3, chu_the: 2 };
/** Ký tự định dạng vô hình (zero-width, dấu hướng chữ…) và khoảng trắng ở hai đầu ô một dòng. */
const DAU_CUOI_VO_HINH = /^[\s\p{Cf}]+|[\s\p{Cf}]+$/gu;
function chuanHoa(b: Record<string, unknown>) {
  // Ký tự NUL không lưu được vào CSDL và không có nghĩa trong văn bản: bỏ ở mọi ô chữ.
  for (const [k, v] of Object.entries(b)) if (typeof v === 'string' && v.includes('\u0000')) b[k] = v.replaceAll('\u0000', '');
  for (const k of MOT_DONG) { const v = b[k]; if (typeof v === 'string') b[k] = v.replace(DAU_CUOI_VO_HINH, ''); }
  for (const [k, n] of Object.entries(TOI_THIEU)) {
    const v = b[k];
    // Đếm ký tự nhìn thấy được: tiêu đề toàn ký tự vô hình không được nhận.
    if (typeof v === 'string' && v.replace(/[\s\p{Cf}]/gu, '').length < n) throw new LoiApi(400, 'du_lieu_khong_hop_le', `Tên hoặc tiêu đề cần tối thiểu ${n} ký tự, không tính khoảng trắng`);
  }
}

const CHUYEN = [
  { duong: 'gui-duyet', hanhDong: 'gui_duyet', tu: ['nhap', 'tra_lai', 'go'], den: 'cho_duyet', chiNguoiDuyet: false, canLyDo: false },
  { duong: 'duyet', hanhDong: 'duyet', tu: ['cho_duyet'], den: 'da_duyet', chiNguoiDuyet: true, canLyDo: false },
  { duong: 'tra-lai', hanhDong: 'tra_lai', tu: ['cho_duyet'], den: 'tra_lai', chiNguoiDuyet: true, canLyDo: true },
  { duong: 'go', hanhDong: 'go', tu: ['da_duyet'], den: 'go', chiNguoiDuyet: true, canLyDo: true },
] as const satisfies readonly { tu: readonly TrangThai[]; den: TrangThai; [k: string]: unknown }[];

export function dangKyTaiNguyen(app: FastifyInstance, t: TaiNguyen) {
  const bao = { security: [{ oidc: [] }] };
  const doiTuong = (id: number) => `${t.bang}:${id}`;
  const docMot = async (c: { query: Csdl['query'] }, id: number) =>
    (await c.query(`SELECT ${t.chon} ${t.tu} WHERE x.id = $1`, [id])).rows[0];
  const layKhoa = async (c: pg.PoolClient, id: number): Promise<Dong> => {
    const { rows } = await c.query<Dong>(`SELECT * FROM ${t.bang} WHERE id = $1 FOR UPDATE`, [id]);
    if (!rows[0]) throw new LoiApi(404, 'khong_tim_thay', `Không tìm thấy ${t.ten}`);
    return rows[0];
  };

  app.get<{ Querystring: Record<string, string | number | undefined> & { trang: number; so_luong: number } }>(`/${t.duong}`, {
    schema: {
      tags: ['Quản trị'], summary: `Danh sách ${t.ten} theo phạm vi tài khoản`, ...bao,
      querystring: {
        type: 'object', additionalProperties: false,
        properties: {
          trang_thai: { type: 'string', enum: TRANG_THAI },
          ap_id: { type: 'integer', minimum: 1 },
          q: { type: 'string', minLength: 1, maxLength: 100 },
          trang: { type: 'integer', minimum: 1, maximum: 10000, default: 1 },
          so_luong: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
          ...Object.fromEntries(Object.entries(t.locThem ?? {}).map(([k, v]) => [k, v.schema])),
        },
      },
      response: { 200: { type: 'object', properties: { tong: { type: 'integer' }, muc: { type: 'array', items: t.schemaRa } } } },
    },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, ...VAI_TRO_SOAN);
    const { trang_thai, ap_id, q, trang, so_luong } = req.query;
    const dk: string[] = ['TRUE'];
    const ts: unknown[] = [];
    const them = (sql: string, v: unknown) => { ts.push(v); dk.push(sql.replace('?', `$${ts.length}`)); };
    if (!laNguoiDuyet(nd)) {
      if (nd.apId === null) return { tong: 0, muc: [] };
      them('x.ap_id = ?', nd.apId);
    }
    if (trang_thai) them('x.trang_thai = ?', trang_thai);
    if (ap_id) them('x.ap_id = ?', ap_id);
    if (q) them(`${t.timTheo} ILIKE ?`, `%${String(q).replace(/[\\%_]/g, '\\$&')}%`);
    for (const [k, v] of Object.entries(t.locThem ?? {})) if (req.query[k] !== undefined) them(v.sql, req.query[k]);
    const where = dk.join(' AND ');
    const tong = Number((await req.db.query(`SELECT count(*) ${t.tu} WHERE ${where}`, ts)).rows[0].count);
    const muc = (await req.db.query(
      `SELECT ${t.chon} ${t.tu} WHERE ${where} ORDER BY x.ngay_sua DESC, x.id DESC LIMIT $${ts.length + 1} OFFSET $${ts.length + 2}`,
      [...ts, so_luong, (trang - 1) * so_luong])).rows;
    return { tong, muc };
  });

  app.get<{ Params: { id: number } }>(`/${t.duong}/:id`, {
    schema: { tags: ['Quản trị'], params: idParams, response: { 200: t.schemaRa }, ...bao },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, ...VAI_TRO_SOAN);
    const row = await docMot(req.db, req.params.id);
    if (!row) throw new LoiApi(404, 'khong_tim_thay', `Không tìm thấy ${t.ten}`);
    kiemPhamVi(nd, row.ap_id, t.ten);
    return row;
  });

  app.post<{ Body: Record<string, unknown> }>(`/${t.duong}`, {
    schema: { tags: ['Quản trị'], summary: `Tạo ${t.ten} (bản nháp)`, body: t.dauVao, response: { 201: t.schemaRa }, ...bao },
  }, async (req, reply) => {
    const nd = nguoi(req);
    canVaiTro(nd, ...VAI_TRO_SOAN);
    const b = { ...req.body };
    b.ap_id = (b.ap_id as number | null) ?? (laNguoiDuyet(nd) ? null : nd.apId);
    kiemPhamVi(nd, b.ap_id as number | null, t.ten);
    chuanHoa(b);
    t.kiemTra?.(b);
    const row = await giaoDich(req.db, async (c) => {
      await t.kiemGhi?.(c, nd, b);
      const cot = [...t.cotGhi, 'nguoi_gui'];
      const { rows } = await c.query<{ id: number }>(
        `INSERT INTO ${t.bang} (${cot.join(', ')}) VALUES (${cot.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
        [...t.cotGhi.map((k) => b[k] ?? null), nd.id]);
      const id = rows[0]!.id;
      await t.sauGhi?.(c, id);
      const moi = await docMot(c, id);
      await ghiNhatKy(c, nd.id, 'tao', doiTuong(id), null, moi);
      return moi;
    });
    return reply.status(201).send(row);
  });

  app.put<{ Params: { id: number }; Body: Record<string, unknown> }>(`/${t.duong}/:id`, {
    schema: { tags: ['Quản trị'], summary: `Sửa ${t.ten}`, params: idParams, body: t.dauVaoSua, response: { 200: t.schemaRa }, ...bao },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, ...VAI_TRO_SOAN);
    const b = { ...req.body };
    chuanHoa(b);
    t.kiemTra?.(b);
    return giaoDich(req.db, async (c) => {
      const cu = await layKhoa(c, req.params.id);
      kiemPhamVi(nd, cu.ap_id, t.ten);
      if (!laNguoiDuyet(nd)) b.ap_id = cu.ap_id;
      // Đang chờ duyệt hoặc đã đăng thì không sửa: trả lại hoặc gỡ trước.
      const choSua: TrangThai[] = laNguoiDuyet(nd) ? ['nhap', 'tra_lai', 'go'] : ['nhap', 'tra_lai'];
      if (!choSua.includes(cu.trang_thai)) {
        throw new LoiApi(409, 'sai_trang_thai', `${t.ten[0]!.toUpperCase()}${t.ten.slice(1)} ở trạng thái này không sửa được`);
      }
      await t.kiemGhi?.(c, nd, b);
      const truoc = await docMot(c, cu.id);
      const gan = t.cotGhi.map((k, i) => `${k} = $${i + 2}`).join(', ');
      // Người thật sửa một bản ghi mẫu thì bản ghi trở thành dữ liệu thật, lệnh xóa dữ liệu mẫu không đụng tới nữa.
      const nNd = t.cotGhi.length + 2;
      await c.query(
        `UPDATE ${t.bang} SET ${gan}, nguoi_sua_cuoi = $${nNd}, ngay_sua = now(),
           du_lieu_mau = du_lieu_mau AND $${nNd}::text LIKE 'du-lieu-mau:%' WHERE id = $1`,
        [cu.id, ...t.cotGhi.map((k) => b[k] ?? null), nd.id]);
      await t.sauGhi?.(c, cu.id);
      const sau = await docMot(c, cu.id);
      await ghiNhatKy(c, nd.id, 'sua', doiTuong(cu.id), truoc, sau);
      return sau;
    });
  });

  app.delete<{ Params: { id: number } }>(`/${t.duong}/:id`, {
    schema: { tags: ['Quản trị'], summary: `Xóa bản nháp ${t.ten}`, params: idParams, ...bao },
  }, async (req, reply) => {
    const nd = nguoi(req);
    canVaiTro(nd, ...VAI_TRO_SOAN);
    await giaoDich(req.db, async (c) => {
      const cu = await layKhoa(c, req.params.id);
      kiemPhamVi(nd, cu.ap_id, t.ten);
      if (cu.trang_thai !== 'nhap') throw new LoiApi(409, 'sai_trang_thai', 'Chỉ xóa được bản nháp; dữ liệu đã gửi thì dùng Gỡ');
      const truoc = await docMot(c, cu.id);
      await c.query(`DELETE FROM ${t.bang} WHERE id = $1`, [cu.id]);
      await ghiNhatKy(c, nd.id, 'xoa', doiTuong(cu.id), truoc, null);
    });
    return reply.status(204).send();
  });

  for (const cd of CHUYEN) {
    app.post<{ Params: { id: number }; Body: { ly_do?: string } }>(`/${t.duong}/:id/${cd.duong}`, {
      schema: {
        tags: ['Quản trị'], params: idParams, ...bao,
        summary: `${t.ten}: ${cd.tu.join(', ')} → ${cd.den}`,
        ...(cd.canLyDo ? { body: lyDoDauVao } : {}),
        response: { 200: t.schemaRa },
      },
    }, async (req) => {
      const nd = nguoi(req);
      canVaiTro(nd, ...(cd.chiNguoiDuyet ? (['quan_tri_xa', 'duyet_noi_dung'] as const) : VAI_TRO_SOAN));
      if (cd.canLyDo && (req.body?.ly_do ?? '').trim().length < 5) {
        throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Lý do cần tối thiểu 5 ký tự');
      }
      return giaoDich(req.db, async (c) => {
        const cu = await layKhoa(c, req.params.id);
        kiemPhamVi(nd, cu.ap_id, t.ten);
        if (!(cd.tu as readonly TrangThai[]).includes(cu.trang_thai)) {
          throw new LoiApi(409, 'sai_trang_thai', `Không thể chuyển ${t.ten} từ trạng thái ${cu.trang_thai}`);
        }
        if (cd.hanhDong === 'duyet' && (cu.nguoi_gui === nd.id || cu.nguoi_sua_cuoi === nd.id)) {
          throw new LoiApi(409, 'tu_duyet', 'Người tạo hoặc người sửa sau cùng không tự duyệt dữ liệu này');
        }
        // Bốn mắt: người đã tạo hoặc sửa nội dung kể từ lần duyệt trước (kể cả khi người khác sửa thêm sau đó) cũng không tự duyệt.
        if (cd.hanhDong === 'duyet') {
          const daSua = await c.query(
            `SELECT 1 FROM nhat_ky k WHERE k.doi_tuong = $1 AND k.nguoi = $2 AND k.hanh_dong IN ('tao', 'sua', 'sua_trang')
               AND k.id > COALESCE((SELECT max(d.id) FROM nhat_ky d WHERE d.doi_tuong = $1 AND d.hanh_dong = 'duyet'), 0)
             LIMIT 1`, [doiTuong(cu.id), nd.id]);
          if (daSua.rowCount) throw new LoiApi(409, 'tu_duyet', 'Anh/chị đã soạn hoặc sửa dữ liệu này nên không tự duyệt; nhờ người duyệt khác');
        }
        const truoc = await docMot(c, cu.id);
        if (cd.den === 'da_duyet') {
          await c.query(`UPDATE ${t.bang} SET trang_thai = 'da_duyet', ly_do = NULL, nguoi_duyet = $2, ngay_duyet = now(), ngay_sua = now() WHERE id = $1`, [cu.id, nd.id]);
        } else if (cd.canLyDo) {
          await c.query(`UPDATE ${t.bang} SET trang_thai = $2, ly_do = $3, nguoi_duyet = $4, ngay_sua = now() WHERE id = $1`, [cu.id, cd.den, req.body!.ly_do!.trim(), nd.id]);
        } else {
          await c.query(`UPDATE ${t.bang} SET trang_thai = $2, ngay_sua = now() WHERE id = $1`, [cu.id, cd.den]);
        }
        const sau = await docMot(c, cu.id);
        await ghiNhatKy(c, nd.id, cd.hanhDong, doiTuong(cu.id), truoc, sau);
        return sau;
      });
    });
  }
}
