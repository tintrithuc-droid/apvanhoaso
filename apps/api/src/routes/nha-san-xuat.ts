import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import type pg from 'pg';
import type { NguoiDungNsx, VaiTroNsx } from '../auth.js';
import { COT_DON_VI } from '../don-vi.js';
import { LoiCapPhat, LoiKhongCoTaiKhoan, LoiTrungTaiKhoan, VAI_TRO_DON_VI, type VaiTroDonVi } from '../keycloak-cap-phat.js';
import { LoiApi } from '../loi.js';
import { giaoDich } from './duyet-chung.js';
import { bam, taoMaKichHoat } from './may-tram.js';
import { KE_SACH_MAC_DINH } from './schema.js';

declare module 'fastify' {
  interface FastifyRequest { nhaSanXuat?: NguoiDungNsx }
}

const maDonVi = { type: 'string', pattern: '^[a-z][a-z0-9-]{1,38}[a-z0-9]$' } as const;
const tenMien = { type: 'string', pattern: '^(?=.{4,253}$)([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\\.)+[a-zA-Z]{2,63}$' } as const;
const phanHe = {
  type: 'object', additionalProperties: false,
  properties: {
    van_hoa_so: { type: 'boolean' }, ban_do_ocop: { type: 'boolean' },
    nhan_biet_nguoi_den: { type: 'boolean' }, ai_ho_tro: { type: 'boolean' },
  },
} as const;
const hanMuc = {
  type: 'object', additionalProperties: false,
  properties: {
    dung_luong_gb: { type: 'integer', minimum: 1, maximum: 10000 },
    so_man_hinh: { type: 'integer', minimum: 0, maximum: 1000 },
    ai_luot_thang: { type: 'integer', minimum: 0, maximum: 1_000_000 },
  },
} as const;

/** Thông tin cấu hình đơn vị (dùng chung cho tạo và sửa). */
const cauHinhDauVao = {
  ten: { type: 'string', minLength: 2, maxLength: 120 },
  loai: { type: 'string', enum: ['xa', 'phuong', 'dac_khu'] },
  tinh: { type: 'string', maxLength: 120 },
  co_quan_chu_quan: { type: 'string', maxLength: 200 },
  ten_goi_co_so: { type: 'string', minLength: 2, maxLength: 30 },
  giao_dien: { type: 'string', enum: ['O', 'A', 'B', 'C'] },
  phan_he: phanHe,
  han_muc: hanMuc,
  ten_mien_rieng: { type: 'array', maxItems: 5, uniqueItems: true, items: tenMien },
  ngay_het_bao_hanh: { type: ['string', 'null'], format: 'date' },
  ghi_chu: { type: 'string', maxLength: 2000 },
} as const;

const taoDauVao = {
  type: 'object', additionalProperties: false, required: ['ma', 'ten', 'quan_tri'],
  properties: {
    ma: maDonVi,
    ...cauHinhDauVao,
    ds_ap: {
      type: 'array', maxItems: 200,
      items: {
        type: 'object', additionalProperties: false, required: ['ma', 'ten'],
        properties: { ma: { type: 'string', pattern: '^[a-z0-9-]{2,40}$' }, ten: { type: 'string', minLength: 2, maxLength: 120 } },
      },
    },
    quan_tri: {
      type: 'object', additionalProperties: false, required: ['email', 'ho_ten'],
      properties: { email: { type: 'string', format: 'email', maxLength: 200 }, ho_ten: { type: 'string', minLength: 2, maxLength: 120 } },
    },
  },
} as const;

const suaDauVao = { type: 'object', additionalProperties: false, minProperties: 1, properties: cauHinhDauVao } as const;

const COT_SUA = Object.keys(cauHinhDauVao) as (keyof typeof cauHinhDauVao)[];
const COT_CHI_TIET = `${COT_DON_VI}, ngay_het_bao_hanh::text AS ngay_het_bao_hanh, ghi_chu, ngay_tao, ngay_sua`;

/** Số liệu tổng hợp theo đơn vị (đếm). Nội dung chi tiết xem ở tuyến /noi-dung bên dưới. */
const SO_LIEU = `
  (SELECT count(*) FROM ap WHERE don_vi_id = d.id)::int AS so_ap,
  (SELECT count(*) FROM nguoi_dung WHERE don_vi_id = d.id)::int AS so_tai_khoan,
  (SELECT max(lan_cuoi) FROM nguoi_dung WHERE don_vi_id = d.id) AS hoat_dong_cuoi,
  (SELECT count(*) FROM noi_dung WHERE don_vi_id = d.id AND trang_thai = 'da_duyet')::int AS noi_dung_da_dang,
  (SELECT count(*) FROM diem WHERE don_vi_id = d.id AND trang_thai = 'da_duyet')::int AS diem_da_dang,
  (SELECT count(*) FROM san_pham WHERE don_vi_id = d.id AND trang_thai = 'da_duyet')::int AS san_pham_da_dang,
  ((SELECT count(*) FROM noi_dung WHERE don_vi_id = d.id AND trang_thai = 'cho_duyet')
    + (SELECT count(*) FROM diem WHERE don_vi_id = d.id AND trang_thai = 'cho_duyet')
    + (SELECT count(*) FROM san_pham WHERE don_vi_id = d.id AND trang_thai = 'cho_duyet'))::int AS cho_duyet`;

export interface TuyChonNsx { tenMienGoc: string }

export const tuyenNhaSanXuat: FastifyPluginAsync<TuyChonNsx> = async (app, tc) => {
  app.addHook('onRequest', async (req) => {
    const nd = await app.xacThuc.nhaSanXuat(req);
    if (nd.vaiTro.length === 0) throw new LoiApi(403, 'chua_phan_quyen', 'Tài khoản chưa được phân quyền nhà sản xuất');
    req.nhaSanXuat = nd;
  });
  const nsx = (req: FastifyRequest) => req.nhaSanXuat!;
  const can = (req: FastifyRequest, v: VaiTroNsx) => {
    if (!nsx(req).vaiTro.includes(v)) throw new LoiApi(403, 'khong_du_quyen', 'Tài khoản không có quyền thực hiện thao tác này');
  };
  const nguonCua = (ma: string, rieng: string[]) => [`https://${ma}.${tc.tenMienGoc}`, ...rieng.map((t) => `https://${t}`)];
  const ghi = (c: pg.PoolClient, req: FastifyRequest, hanhDong: string, donViId: number | null, truoc: unknown, sau: unknown) =>
    c.query('INSERT INTO nhat_ky_nsx (nguoi, nguoi_ten, hanh_dong, don_vi_id, truoc, sau) VALUES ($1, $2, $3, $4, $5, $6)',
      [nsx(req).id, nsx(req).hoTen, hanhDong, donViId, truoc == null ? null : JSON.stringify(truoc), sau == null ? null : JSON.stringify(sau)]);
  const bao = { tags: ['Nhà sản xuất'], security: [{ oidc: [] }] };

  app.get('/toi', { schema: { ...bao, summary: 'Tài khoản nhà sản xuất đang đăng nhập' } }, async (req) => {
    const nd = nsx(req);
    return { id: nd.id, ho_ten: nd.hoTen, vai_tro: nd.vaiTro, ten_mien_goc: tc.tenMienGoc };
  });

  app.get('/don-vi', { schema: { ...bao, summary: 'Danh sách xã, phường kèm số liệu tổng hợp' } }, async (req) =>
    (await req.db.query(`SELECT d.*, ${SO_LIEU} FROM (SELECT ${COT_CHI_TIET} FROM don_vi) d ORDER BY d.ten`)).rows);

  app.get<{ Params: { ma: string } }>('/don-vi/:ma', {
    schema: { ...bao, summary: 'Chi tiết một đơn vị', params: { type: 'object', required: ['ma'], properties: { ma: maDonVi } } },
  }, async (req) => {
    const dv = (await req.db.query(`SELECT d.*, ${SO_LIEU} FROM (SELECT ${COT_CHI_TIET} FROM don_vi WHERE ma = $1) d`, [req.params.ma])).rows[0];
    if (!dv) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy đơn vị');
    const ap = (await req.db.query('SELECT ma, ten, thu_tu FROM ap WHERE don_vi_id = $1 ORDER BY thu_tu, ten', [dv.id])).rows;
    return { ...dv, ap, nguon: nguonCua(dv.ma, dv.ten_mien_rieng) };
  });

  app.post<{ Body: Record<string, unknown> & { ma: string; ten: string; ds_ap?: { ma: string; ten: string }[]; quan_tri: { email: string; ho_ten: string }; ten_mien_rieng?: string[] } }>('/don-vi', {
    schema: { ...bao, summary: 'Tạo xã, phường mới (kèm realm đăng nhập và tài khoản quản trị đầu tiên)', body: taoDauVao },
  }, async (req, reply) => {
    can(req, 'quan_ly_cao_nhat');
    const b = req.body;
    const realm = `apvhs-${b.ma}`;
    const rieng = (b.ten_mien_rieng ?? []).map((t) => t.toLowerCase());
    if (rieng.some((t) => t === tc.tenMienGoc || t.endsWith(`.${tc.tenMienGoc}`))) {
      throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Tên miền riêng không được thuộc tên miền gốc của hệ thống');
    }
    let daTaoRealm = false;
    try {
      const kq = await giaoDich(req.db, async (c) => {
        // Khóa tuần tự các thao tác tạo/sửa đơn vị: kiểm tra trùng mã, tên miền riêng không bị chạy song song vượt qua.
        await c.query(`SELECT pg_advisory_xact_lock(hashtext('apvhs:don_vi'))`);
        if ((await c.query('SELECT 1 FROM don_vi WHERE ma = $1 OR realm = $2', [b.ma, realm])).rowCount) {
          throw new LoiApi(409, 'trung_ma', 'Mã đơn vị đã tồn tại');
        }
        if (rieng.length && (await c.query('SELECT 1 FROM don_vi WHERE ten_mien_rieng && $1', [rieng])).rowCount) {
          throw new LoiApi(409, 'trung_ten_mien', 'Tên miền riêng đã gắn với đơn vị khác');
        }
        const cot = ['ma', 'realm', 'ten_mien_rieng', ...COT_SUA.filter((k) => k !== 'ten_mien_rieng' && b[k] !== undefined)];
        const gt = cot.map((k) => (k === 'ma' ? b.ma : k === 'realm' ? realm : k === 'ten_mien_rieng' ? rieng
          : k === 'phan_he' || k === 'han_muc' ? JSON.stringify(b[k]) : b[k]));
        // phan_he, han_muc: gộp với mặc định của bảng để thiếu khóa nào giữ mặc định khóa đó.
        const { rows } = await c.query<{ id: number }>(
          `INSERT INTO don_vi (${cot.join(', ')}) VALUES (${cot.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`, gt);
        const id = rows[0]!.id;
        await c.query(`UPDATE don_vi SET
            phan_he = '{"van_hoa_so": true, "ban_do_ocop": true, "nhan_biet_nguoi_den": true, "ai_ho_tro": false}'::jsonb || $2::jsonb,
            han_muc = '{"dung_luong_gb": 50, "so_man_hinh": 20, "ai_luot_thang": 0}'::jsonb || $3::jsonb
          WHERE id = $1`, [id, JSON.stringify(b.phan_he ?? {}), JSON.stringify(b.han_muc ?? {})]);
        // Ghi danh mục ấp trong phạm vi đơn vị mới (RLS kiểm tra don_vi_id).
        await c.query(`SELECT set_config('app.don_vi', $1, true)`, [String(id)]);
        for (const [i, a] of (b.ds_ap ?? []).entries()) {
          await c.query('INSERT INTO ap (ma, ten, thu_tu) VALUES ($1, $2, $3)', [a.ma, a.ten, i + 1]);
        }
        // Tủ sách mặc định; quản trị xã đổi tên, thêm bớt kệ sau.
        for (const [i, ten] of KE_SACH_MAC_DINH.entries()) await c.query('INSERT INTO ke_sach (ten, thu_tu) VALUES ($1, $2)', [ten, i + 1]);
        await c.query(`SELECT set_config('app.don_vi', '', true)`);
        const sau = (await c.query(`SELECT ${COT_CHI_TIET} FROM don_vi WHERE id = $1`, [id])).rows[0];
        await ghi(c, req, 'tao_don_vi', id, null, { ...sau, so_ap: b.ds_ap?.length ?? 0, quan_tri: b.quan_tri.email });
        // Tạo realm sau cùng, trước khi chốt: Keycloak lỗi thì toàn bộ thao tác trên CSDL được hoàn tác.
        const tao = await app.capPhat.taoRealm({
          realm, tenHienThi: `${b.ten} – Ấp văn hóa số`, nguon: nguonCua(b.ma, rieng),
          quanTri: { email: b.quan_tri.email, hoTen: b.quan_tri.ho_ten },
        });
        daTaoRealm = true;
        return { ...sau, da_gui_thu_moi: tao.daGuiThu };
      });
      app.xoaBoNhoDonVi();
      return reply.status(201).send(kq);
    } catch (e) {
      if (daTaoRealm) await app.capPhat.xoaRealm(realm).catch((x) => req.log.error(x, 'không dọn được realm'));
      if (e instanceof LoiCapPhat) throw new LoiApi(502, 'loi_cap_phat', e.message);
      const pgLoi = e as { code?: string; constraint?: string };
      if (pgLoi.code === '23505') {
        throw pgLoi.constraint === 'ap_ma_key'
          ? new LoiApi(409, 'trung_ma', 'Mã ấp bị trùng trong danh sách')
          : new LoiApi(409, 'trung_ma', 'Mã đơn vị đã tồn tại');
      }
      throw e;
    }
  });

  app.put<{ Params: { ma: string }; Body: Record<string, unknown> }>('/don-vi/:ma', {
    schema: { ...bao, summary: 'Sửa cấu hình đơn vị', params: { type: 'object', required: ['ma'], properties: { ma: maDonVi } }, body: suaDauVao },
  }, async (req) => {
    can(req, 'quan_ly_cao_nhat');
    const b = { ...req.body };
    if (Array.isArray(b.ten_mien_rieng)) {
      b.ten_mien_rieng = (b.ten_mien_rieng as string[]).map((t) => t.toLowerCase());
      if ((b.ten_mien_rieng as string[]).some((t) => t === tc.tenMienGoc || t.endsWith(`.${tc.tenMienGoc}`))) {
        throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Tên miền riêng không được thuộc tên miền gốc của hệ thống');
      }
    }
    const { cu, sau } = await giaoDich(req.db, async (c) => {
      await c.query(`SELECT pg_advisory_xact_lock(hashtext('apvhs:don_vi'))`);
      const cu = (await c.query(`SELECT ${COT_CHI_TIET} FROM don_vi WHERE ma = $1 FOR UPDATE`, [req.params.ma])).rows[0];
      if (!cu) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy đơn vị');
      if (b.ten_mien_rieng && (b.ten_mien_rieng as string[]).length
        && (await c.query('SELECT 1 FROM don_vi WHERE id <> $1 AND ten_mien_rieng && $2', [cu.id, b.ten_mien_rieng])).rowCount) {
        throw new LoiApi(409, 'trung_ten_mien', 'Tên miền riêng đã gắn với đơn vị khác');
      }
      const cot = COT_SUA.filter((k) => b[k] !== undefined);
      const gt = cot.map((k) => (k === 'phan_he' || k === 'han_muc' ? JSON.stringify(b[k]) : b[k]));
      const dat = cot.map((k, i) => (k === 'phan_he' || k === 'han_muc' ? `${k} = ${k} || $${i + 2}::jsonb` : `${k} = $${i + 2}`));
      await c.query(`UPDATE don_vi SET ${dat.join(', ')}, ngay_sua = now() WHERE id = $1`, [cu.id, ...gt]);
      const sau = (await c.query(`SELECT ${COT_CHI_TIET} FROM don_vi WHERE id = $1`, [cu.id])).rows[0];
      await ghi(c, req, 'sua_don_vi', cu.id, cu, sau);
      return { cu, sau };
    });
    app.xoaBoNhoDonVi();
    // Cập nhật địa chỉ được phép đăng nhập trên Keycloak sau khi CSDL đã chốt (không để hai bên lệch khi chốt lỗi).
    if (b.ten_mien_rieng) {
      try {
        await app.capPhat.capNhatNguon(cu.realm, nguonCua(cu.ma, sau.ten_mien_rieng));
      } catch (e) {
        req.log.error(e, 'không cập nhật được địa chỉ đăng nhập trên Keycloak');
        throw new LoiApi(502, 'loi_cap_phat', 'Đã lưu cấu hình nhưng chưa cập nhật được địa chỉ đăng nhập trên Keycloak; bấm Lưu lại để thử lại');
      }
    }
    return sau;
  });

  app.post<{ Params: { ma: string }; Body: { trang_thai: string; ly_do: string } }>('/don-vi/:ma/trang-thai', {
    schema: {
      ...bao, summary: 'Đổi trạng thái đơn vị (chạy thử, chính thức, tạm dừng…)',
      params: { type: 'object', required: ['ma'], properties: { ma: maDonVi } },
      body: {
        type: 'object', additionalProperties: false, required: ['trang_thai', 'ly_do'],
        properties: {
          trang_thai: { type: 'string', enum: ['dang_dung', 'chay_thu', 'chinh_thuc', 'tam_dung'] },
          ly_do: { type: 'string', minLength: 5, maxLength: 1000 },
        },
      },
    },
  }, async (req) => {
    can(req, 'quan_ly_cao_nhat');
    const kq = await giaoDich(req.db, async (c) => {
      const cu = (await c.query<{ id: number; trang_thai: string }>('SELECT id, trang_thai FROM don_vi WHERE ma = $1 FOR UPDATE', [req.params.ma])).rows[0];
      if (!cu) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy đơn vị');
      if (cu.trang_thai === req.body.trang_thai) throw new LoiApi(409, 'khong_doi', 'Đơn vị đang ở trạng thái này');
      await c.query('UPDATE don_vi SET trang_thai = $2, ngay_sua = now() WHERE id = $1', [cu.id, req.body.trang_thai]);
      await ghi(c, req, 'doi_trang_thai', cu.id, { trang_thai: cu.trang_thai }, { trang_thai: req.body.trang_thai, ly_do: req.body.ly_do.trim() });
      return (await c.query(`SELECT ${COT_CHI_TIET} FROM don_vi WHERE id = $1`, [cu.id])).rows[0];
    });
    app.xoaBoNhoDonVi();
    return kq;
  });

  // ---------------- Tài khoản của xã, phường (tạo, đặt lại mật khẩu, khóa) ----------------
  const pMa = { type: 'object', required: ['ma'], properties: { ma: maDonVi } } as const;
  const pMaId = { type: 'object', required: ['ma', 'id'], properties: { ma: maDonVi, id: { type: 'string', pattern: '^[0-9a-f-]{36}$' } } } as const;
  const layDonVi = async (req: FastifyRequest, ma: string) => {
    const dv = (await req.db.query<{ id: number; ma: string; realm: string; ten: string }>(
      'SELECT id, ma, realm, ten FROM don_vi WHERE ma = $1', [ma])).rows[0];
    if (!dv) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy đơn vị');
    return dv;
  };
  const doiLoiKc = (e: unknown): never => {
    if (e instanceof LoiTrungTaiKhoan) throw new LoiApi(409, 'trung_tai_khoan', e.message);
    if (e instanceof LoiKhongCoTaiKhoan) throw new LoiApi(404, 'khong_tim_thay', e.message);
    if (e instanceof LoiCapPhat) throw new LoiApi(502, 'loi_cap_phat', e.message);
    throw e;
  };
  const ghiRieng = (req: FastifyRequest, hanhDong: string, donViId: number, sau: unknown) =>
    giaoDich(req.db, (c) => ghi(c, req, hanhDong, donViId, null, sau));

  app.get<{ Params: { ma: string } }>('/don-vi/:ma/tai-khoan', {
    schema: { ...bao, summary: 'Tài khoản của một đơn vị', params: pMa },
  }, async (req) => {
    const dv = await layDonVi(req, req.params.ma);
    const ds = await app.capPhat.dsTaiKhoan(dv.realm).catch(doiLoiKc);
    return ds.sort((a, b) => a.ho_ten.localeCompare(b.ho_ten, 'vi'));
  });

  app.post<{ Params: { ma: string }; Body: { ten_dang_nhap: string; ho_ten: string; email?: string; vai_tro: VaiTroDonVi[]; ap_ma?: string | null } }>('/don-vi/:ma/tai-khoan', {
    schema: {
      ...bao, summary: 'Tạo tài khoản cho đơn vị (trả mật khẩu tạm một lần)', params: pMa,
      body: {
        type: 'object', additionalProperties: false, required: ['ten_dang_nhap', 'ho_ten', 'vai_tro'],
        properties: {
          ten_dang_nhap: { type: 'string', pattern: '^[a-z0-9][a-z0-9._-]{2,59}$' },
          ho_ten: { type: 'string', minLength: 2, maxLength: 120 },
          email: { type: 'string', format: 'email', maxLength: 200 },
          vai_tro: { type: 'array', minItems: 1, maxItems: 5, uniqueItems: true, items: { type: 'string', enum: [...VAI_TRO_DON_VI] } },
          ap_ma: { type: ['string', 'null'], pattern: '^[a-z0-9-]{2,40}$' },
        },
      },
    },
  }, async (req, reply) => {
    can(req, 'quan_ly_cao_nhat');
    const b = req.body;
    const dv = await layDonVi(req, req.params.ma);
    const apMa = b.ap_ma || null;
    if (b.vai_tro.includes('can_bo_ap') && !apMa) throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Cán bộ ấp phải được gắn với một ấp');
    if (apMa && !(await req.db.query('SELECT 1 FROM ap WHERE don_vi_id = $1 AND ma = $2', [dv.id, apMa])).rowCount) {
      throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Ấp không thuộc đơn vị này');
    }
    const kq = await app.capPhat.taoTaiKhoan(dv.realm, { tenDangNhap: b.ten_dang_nhap, hoTen: b.ho_ten.trim(), email: b.email, vaiTro: b.vai_tro, apMa })
      .catch(doiLoiKc);
    // Tài khoản đã tạo: lỗi ghi nhật ký không được làm mất mật khẩu tạm của người dùng.
    await ghiRieng(req, 'tao_tai_khoan', dv.id, { ten_dang_nhap: b.ten_dang_nhap, ho_ten: b.ho_ten, vai_tro: b.vai_tro, ap_ma: apMa })
      .catch((e) => req.log.error({ err: e }, 'Không ghi được nhật ký tạo tài khoản'));
    return reply.status(201).send({ id: kq.id, ten_dang_nhap: b.ten_dang_nhap, mat_khau_tam: kq.matKhauTam });
  });

  app.post<{ Params: { ma: string; id: string } }>('/don-vi/:ma/tai-khoan/:id/dat-lai-mat-khau', {
    schema: { ...bao, summary: 'Đặt lại mật khẩu tạm cho tài khoản của đơn vị', params: pMaId },
  }, async (req) => {
    can(req, 'quan_ly_cao_nhat');
    const dv = await layDonVi(req, req.params.ma);
    const kq = await app.capPhat.datLaiMatKhau(dv.realm, req.params.id).catch(doiLoiKc);
    await ghiRieng(req, 'dat_lai_mat_khau', dv.id, { tai_khoan: req.params.id });
    return { mat_khau_tam: kq.matKhauTam };
  });

  app.post<{ Params: { ma: string; id: string }; Body: { bat: boolean } }>('/don-vi/:ma/tai-khoan/:id/trang-thai', {
    schema: {
      ...bao, summary: 'Khóa hoặc mở lại tài khoản của đơn vị', params: pMaId,
      body: { type: 'object', additionalProperties: false, required: ['bat'], properties: { bat: { type: 'boolean' } } },
    },
  }, async (req) => {
    can(req, 'quan_ly_cao_nhat');
    const dv = await layDonVi(req, req.params.ma);
    await app.capPhat.batTatTaiKhoan(dv.realm, req.params.id, req.body.bat).catch(doiLoiKc);
    await ghiRieng(req, req.body.bat ? 'mo_tai_khoan' : 'khoa_tai_khoan', dv.id, { tai_khoan: req.params.id });
    return { ok: true };
  });

  // ---------------- Màn hình tại ấp của mọi xã, phường ----------------
  app.get<{ Querystring: { don_vi?: string } }>('/man-hinh', {
    schema: {
      ...bao, summary: 'Màn hình của các đơn vị (tình trạng, lần báo gần nhất)',
      querystring: { type: 'object', additionalProperties: false, properties: { don_vi: maDonVi } },
    },
  }, async (req) => (await req.db.query(
    `SELECT m.id, m.ten, d.ma AS don_vi_ma, d.ten AS don_vi_ten, a.ma AS ap_ma, a.ten AS ap_ten,
            CASE WHEN m.trang_thai = 'hoat_dong' AND (m.lan_bao_cuoi IS NULL OR m.lan_bao_cuoi < now() - interval '3 minutes')
                 THEN 'mat_ket_noi' ELSE m.trang_thai END AS trang_thai,
            m.han_kich_hoat, m.lan_bao_cuoi, m.thiet_bi->>'phien_ban_ung_dung' AS phien_ban, m.thiet_bi->>'model' AS model, m.ngay_tao
       FROM man_hinh m JOIN don_vi d ON d.id = m.don_vi_id LEFT JOIN ap a ON a.don_vi_id = m.don_vi_id AND a.id = m.ap_id
      WHERE $1::text IS NULL OR d.ma = $1
      ORDER BY d.ten, a.thu_tu NULLS FIRST, m.ten`, [req.query.don_vi ?? null])).rows);

  const quyenManHinh = (req: FastifyRequest) => {
    if (!nsx(req).vaiTro.some((v) => v === 'quan_ly_cao_nhat' || v === 'ky_thuat_nsx')) {
      throw new LoiApi(403, 'khong_du_quyen', 'Tài khoản không có quyền thực hiện thao tác này');
    }
  };

  app.post<{ Params: { ma: string }; Body: { ten: string; ap_ma: string | null } }>('/don-vi/:ma/man-hinh', {
    schema: {
      ...bao, summary: 'Thêm màn hình cho một ấp của đơn vị và lấy mã kích hoạt', params: pMa,
      body: {
        type: 'object', additionalProperties: false, required: ['ten', 'ap_ma'],
        properties: { ten: { type: 'string', minLength: 2, maxLength: 120 }, ap_ma: { type: ['string', 'null'], pattern: '^[a-z0-9-]{2,40}$' } },
      },
    },
  }, async (req, reply) => {
    quyenManHinh(req);
    const ma = taoMaKichHoat();
    const kq = await giaoDich(req.db, async (c) => {
      const dv = (await c.query<{ id: number; han_muc: { so_man_hinh?: number } }>('SELECT id, han_muc FROM don_vi WHERE ma = $1', [req.params.ma])).rows[0];
      if (!dv) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy đơn vị');
      // Ghi trong phạm vi đơn vị đó (RLS chỉ cho ghi dòng của đơn vị đang đặt).
      await c.query(`SELECT set_config('app.don_vi', $1, true)`, [String(dv.id)]);
      // Khóa theo đơn vị để hai yêu cầu cùng lúc không vượt hạn mức.
      await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`man_hinh:${dv.id}`]);
      let apId: number | null = null;
      if (req.body.ap_ma) {
        apId = (await c.query<{ id: number }>('SELECT id FROM ap WHERE don_vi_id = $1 AND ma = $2', [dv.id, req.body.ap_ma])).rows[0]?.id ?? null;
        if (apId == null) throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Ấp không thuộc đơn vị này');
      }
      const n = Number((await c.query(`SELECT count(*) FROM man_hinh WHERE don_vi_id = $1 AND trang_thai <> 'vo_hieu'`, [dv.id])).rows[0].count);
      const toiDa = Number(dv.han_muc?.so_man_hinh ?? 20);
      if (n >= toiDa) throw new LoiApi(409, 'vuot_han_muc', `Đơn vị đã dùng hết hạn mức ${toiDa} màn hình; nâng hạn mức trong cấu hình đơn vị.`);
      const r = (await c.query(
        `INSERT INTO man_hinh (ten, ap_id, ma_kich_hoat_bam, han_kich_hoat) VALUES ($1, $2, $3, now() + interval '7 days')
         RETURNING id, ten, han_kich_hoat`, [req.body.ten.trim(), apId, bam(ma)])).rows[0];
      await c.query(`SELECT set_config('app.don_vi', '', true)`);
      await ghi(c, req, 'them_man_hinh', dv.id, null, { id: r.id, ten: r.ten, ap_ma: req.body.ap_ma });
      return r;
    });
    return reply.status(201).send({ ...kq, ma_kich_hoat: ma });
  });

  app.post<{ Params: { ma: string; id: number } }>('/don-vi/:ma/man-hinh/:id/ma-kich-hoat', {
    schema: {
      ...bao, summary: 'Cấp lại mã kích hoạt cho màn hình (khóa thiết bị cũ hết hiệu lực)',
      params: { type: 'object', required: ['ma', 'id'], properties: { ma: maDonVi, id: { type: 'integer', minimum: 1 } } },
    },
  }, async (req) => {
    quyenManHinh(req);
    const ma = taoMaKichHoat();
    return giaoDich(req.db, async (c) => {
      const dv = (await c.query<{ id: number; han_muc: { so_man_hinh?: number } }>('SELECT id, han_muc FROM don_vi WHERE ma = $1', [req.params.ma])).rows[0];
      if (!dv) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy đơn vị');
      await c.query(`SELECT set_config('app.don_vi', $1, true)`, [String(dv.id)]);
      await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`man_hinh:${dv.id}`]);
      const cu = (await c.query<{ trang_thai: string }>('SELECT trang_thai FROM man_hinh WHERE id = $1 AND don_vi_id = $2', [req.params.id, dv.id])).rows[0];
      if (!cu) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy màn hình');
      if (cu.trang_thai === 'vo_hieu') {
        // Dùng lại màn hình đã vô hiệu: tính lại vào hạn mức.
        const n = Number((await c.query(`SELECT count(*) FROM man_hinh WHERE don_vi_id = $1 AND trang_thai <> 'vo_hieu'`, [dv.id])).rows[0].count);
        const toiDa = Number(dv.han_muc?.so_man_hinh ?? 20);
        if (n >= toiDa) throw new LoiApi(409, 'vuot_han_muc', `Đơn vị đã dùng hết hạn mức ${toiDa} màn hình; nâng hạn mức trong cấu hình đơn vị.`);
      }
      const r = (await c.query(
        `UPDATE man_hinh SET ma_kich_hoat_bam = $2, han_kich_hoat = now() + interval '7 days', khoa_bam = NULL, trang_thai = 'cho_kich_hoat'
          WHERE id = $1 AND don_vi_id = $3 RETURNING id, han_kich_hoat`, [req.params.id, bam(ma), dv.id])).rows[0];
      if (!r) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy màn hình');
      await c.query(`SELECT set_config('app.don_vi', '', true)`);
      await ghi(c, req, 'cap_lai_ma_man_hinh', dv.id, null, { id: r.id });
      return { ...r, ma_kich_hoat: ma };
    });
  });

  app.get<{ Querystring: { don_vi?: string; trang: number; so_luong: number } }>('/nhat-ky', {
    schema: {
      ...bao, summary: 'Nhật ký thao tác của nhà sản xuất',
      querystring: {
        type: 'object', additionalProperties: false,
        properties: {
          don_vi: maDonVi,
          trang: { type: 'integer', minimum: 1, maximum: 10000, default: 1 },
          so_luong: { type: 'integer', minimum: 1, maximum: 100, default: 30 },
        },
      },
    },
  }, async (req) => {
    const { don_vi, trang, so_luong } = req.query;
    const loc = `WHERE $1::text IS NULL OR d.ma = $1`;
    const tong = Number((await req.db.query(`SELECT count(*) FROM nhat_ky_nsx n LEFT JOIN don_vi d ON d.id = n.don_vi_id ${loc}`, [don_vi ?? null])).rows[0].count);
    const muc = (await req.db.query(
      `SELECT n.id, n.thoi_diem, n.nguoi_ten, n.hanh_dong, d.ma AS don_vi_ma, d.ten AS don_vi_ten, n.truoc, n.sau
       FROM nhat_ky_nsx n LEFT JOIN don_vi d ON d.id = n.don_vi_id ${loc} ORDER BY n.id DESC LIMIT $2 OFFSET $3`,
      [don_vi ?? null, so_luong, (trang - 1) * so_luong])).rows;
    return { tong, muc };
  });

  // ---- Xem nội dung các xã cùng lúc (anh Trí chốt 20/12/2026: nhà sản xuất được xem, không sửa) ----
  // Chính sách RLS nsx_doc chỉ mở quyền ĐỌC các bảng nghiệp vụ cho kết nối nhà sản xuất; mọi thao tác ghi vẫn bị chặn.
  const TONG_HOP_NOI_DUNG = `
    SELECT 'noi_dung' AS kieu, x.id, x.don_vi_id, x.loai::text AS loai, x.tieu_de, x.tom_tat, x.ap_id, x.trang_thai::text AS trang_thai,
      x.ngay_sua, x.ngay_duyet, x.du_lieu_mau, x.anh_bia FROM noi_dung x
    UNION ALL
    SELECT 'diem', x.id, x.don_vi_id, x.loai::text, x.ten, left(x.mo_ta, 300), x.ap_id, x.trang_thai::text,
      x.ngay_sua, x.ngay_duyet, x.du_lieu_mau, x.anh_bia FROM diem x
    UNION ALL
    SELECT 'san_pham', x.id, x.don_vi_id, CASE WHEN x.hang_sao IS NULL THEN 'dac_san' ELSE 'ocop' END, x.ten, left(x.mo_ta, 300), x.ap_id,
      x.trang_thai::text, x.ngay_sua, x.ngay_duyet, x.du_lieu_mau, x.anh_bia FROM san_pham x`;
  const KIEU = ['noi_dung', 'diem', 'san_pham'] as const;
  const TRANG_THAI = ['nhap', 'cho_duyet', 'da_duyet', 'tra_lai', 'go'];
  // Cột chi tiết từng loại (không trả cột hình học vi_tri).
  const COT_XEM: Record<(typeof KIEU)[number], string> = {
    noi_dung: `x.id, x.loai, x.tieu_de, x.tom_tat, x.than_bai, x.ap_id, x.lich_dang, x.lich_go, x.ngon_ngu, x.ai_ho_tro, x.anh_bia, x.nguon`,
    diem: `x.id, x.loai, x.ten AS tieu_de, x.mo_ta, x.ap_id, x.dia_chi, x.vi_do::float8 AS vi_do, x.kinh_do::float8 AS kinh_do, x.gio_mo_cua,
      x.lien_he, x.cong_khai_lien_he, x.anh_bia, x.nguon`,
    san_pham: `x.id, x.ten AS tieu_de, x.chu_the, x.ap_id, x.diem_id, x.hang_sao, x.nam_cong_nhan, x.mua_vu, x.mo_ta, x.gia_tham_khao,
      x.lien_he, x.cong_khai_lien_he, x.anh_bia, x.nguon`,
  };

  app.get<{ Querystring: { don_vi?: string[]; kieu?: string; trang_thai?: string; q?: string; trang: number; so_luong: number } }>('/noi-dung', {
    schema: {
      ...bao, summary: 'Nội dung, điểm bản đồ, sản phẩm của nhiều xã phường cùng lúc (chỉ xem)',
      querystring: {
        type: 'object', additionalProperties: false,
        properties: {
          don_vi: { type: 'array', maxItems: 100, items: maDonVi },
          kieu: { type: 'string', enum: KIEU },
          trang_thai: { type: 'string', enum: TRANG_THAI },
          q: { type: 'string', minLength: 1, maxLength: 100 },
          trang: { type: 'integer', minimum: 1, maximum: 10000, default: 1 },
          so_luong: { type: 'integer', minimum: 1, maximum: 100, default: 30 },
        },
      },
    },
  }, async (req) => {
    const { don_vi, kieu, trang_thai, q, trang, so_luong } = req.query;
    const ts: unknown[] = [];
    const dk: string[] = ['TRUE'];
    const them = (sql: string, v: unknown) => { ts.push(v); dk.push(sql.replaceAll('?', `$${ts.length}`)); };
    if (don_vi?.length) them('d.ma = ANY(?::text[])', don_vi);
    if (kieu) them('t.kieu = ?', kieu);
    if (trang_thai) them('t.trang_thai = ?', trang_thai);
    if (q) them('t.tieu_de ILIKE ?', `%${q.replace(/[\\%_]/g, '\\$&')}%`);
    const tu = `FROM (${TONG_HOP_NOI_DUNG}) t JOIN don_vi d ON d.id = t.don_vi_id
      LEFT JOIN ap a ON a.don_vi_id = t.don_vi_id AND a.id = t.ap_id WHERE ${dk.join(' AND ')}`;
    const tong = Number((await req.db.query(`SELECT count(*) ${tu}`, ts)).rows[0].count);
    const muc = (await req.db.query(
      `SELECT t.kieu, t.id, t.loai, t.tieu_de, t.tom_tat, t.trang_thai, t.ngay_sua, t.ngay_duyet, t.du_lieu_mau, t.anh_bia,
         d.ma AS don_vi_ma, d.ten AS don_vi_ten, a.ten AS ap_ten
       ${tu} ORDER BY t.ngay_sua DESC, t.kieu, t.id DESC LIMIT $${ts.length + 1} OFFSET $${ts.length + 2}`,
      [...ts, so_luong, (trang - 1) * so_luong])).rows;
    return { tong, muc };
  });

  app.get<{ Params: { ma: string; kieu: (typeof KIEU)[number]; id: number } }>('/don-vi/:ma/:kieu/:id', {
    schema: {
      ...bao, summary: 'Chi tiết một nội dung, điểm hoặc sản phẩm của một xã (chỉ xem)',
      params: {
        type: 'object', required: ['ma', 'kieu', 'id'],
        properties: { ma: maDonVi, kieu: { type: 'string', enum: KIEU }, id: { type: 'integer', minimum: 1 } },
      },
    },
  }, async (req) => {
    const { ma, kieu, id } = req.params;
    const dv = (await req.db.query<{ id: number; ten: string }>('SELECT id, ten FROM don_vi WHERE ma = $1', [ma])).rows[0];
    if (!dv) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy đơn vị');
    const row = (await req.db.query(
      `SELECT ${COT_XEM[kieu]}, x.trang_thai, x.ly_do, x.ngay_tao, x.ngay_sua, x.ngay_duyet, x.du_lieu_mau,
         a.ten AS ap_ten, g.ho_ten AS nguoi_gui_ten, dy.ho_ten AS nguoi_duyet_ten
       FROM ${kieu} x
       LEFT JOIN ap a ON a.don_vi_id = x.don_vi_id AND a.id = x.ap_id
       LEFT JOIN nguoi_dung g ON g.don_vi_id = x.don_vi_id AND g.id = x.nguoi_gui
       LEFT JOIN nguoi_dung dy ON dy.don_vi_id = x.don_vi_id AND dy.id = x.nguoi_duyet
       WHERE x.don_vi_id = $1 AND x.id = $2`, [dv.id, id])).rows[0];
    if (!row) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy mục này');
    const trang = kieu === 'noi_dung' && row.loai === 'sach'
      ? (await req.db.query(
        'SELECT so_trang, tieu_de, noi_dung, anh, chu_thich FROM sach_trang WHERE don_vi_id = $1 AND noi_dung_id = $2 ORDER BY so_trang',
        [dv.id, id])).rows
      : undefined;
    return { kieu, don_vi_ma: ma, don_vi_ten: dv.ten, ...row, ...(trang ? { trang } : {}) };
  });
};
