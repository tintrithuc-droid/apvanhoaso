import type { FastifyPluginAsync } from 'fastify';
import QRCode from 'qrcode';
import { canVaiTro, coVaiTro } from '../auth.js';
import { donViCua } from '../don-vi.js';
import { LoiApi } from '../loi.js';
import { CAU_HINH_MAC_DINH, bam, hopNhatCauHinh, taoMaKichHoat } from './may-tram.js';
import { ghiNhatKy, giaoDich, laNguoiDuyet, nguoi } from './duyet-chung.js';
import { ANH, idParams } from './schema.js';

/**
 * Vận hành trong trang quản trị xã: màn hình tại ấp, lệnh từ xa, lịch phát, giao diện, thống kê,
 * tuyến tham quan, đề nghị cập nhật của chủ thể OCOP, mã QR, xuất dữ liệu.
 * Đăng ký bên trong tuyenQuanTri nên dùng chung bước xác thực và phạm vi tài khoản.
 */
const bao = { security: [{ oidc: [] }] };
const GIAO_DIEN = ['O', 'A', 'B', 'C'];
const gio = { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' } as const;
const apIdNull = { type: ['integer', 'null'], minimum: 1 } as const;

const cauHinhManHinh = {
  type: 'object', additionalProperties: false,
  properties: {
    nhan_biet: {
      type: 'object', additionalProperties: false,
      properties: {
        nguon: { type: 'string', enum: ['radar', 'camera', 'tat'] },
        khoang_cach_m: { type: 'number', minimum: 0.3, maximum: 6 },
        giu_giay: { type: 'integer', minimum: 5, maximum: 600 },
        do_nhay: { type: 'integer', minimum: 1, maximum: 9 },
        // Kết nối radar (để trống: màn hình tự dò hoặc dùng cấu hình kỹ thuật viên lưu tại máy).
        cong: { type: 'string', pattern: '^(|usb|/dev/tty(S|ACM|USB|WCH|GS|HS|AMA|MSM)[0-9]{1,3})$' },
        baud: { type: 'integer', enum: [0, 9600, 19200, 38400, 57600, 115200, 230400, 256000, 460800] },
        giao_thuc: { type: 'string', enum: ['tu_dong', 'ld2410', 'dong_chu', 'mau_hex'] },
        lenh_hoi_hex: { type: 'string', maxLength: 120, pattern: '^ *([0-9A-Fa-f]{2} *)*$' },
        chu_ky_hoi_ms: { type: 'integer', minimum: 200, maximum: 10000 },
        mau_co_hex: { type: 'string', maxLength: 200, pattern: '^[ |]*([0-9A-Fa-f]{2}[ |]*)*$' },
        mau_khong_hex: { type: 'string', maxLength: 200, pattern: '^[ |]*([0-9A-Fa-f]{2}[ |]*)*$' },
      },
    },
    cho_sau_giay: { type: 'integer', minimum: 15, maximum: 1800 },
    gio_bat: gio, gio_tat: gio,
    am_luong: { type: 'integer', minimum: 0, maximum: 100 },
    doc_tu_dong: { type: 'boolean' },
    giao_dien: { type: ['string', 'null'], enum: [...GIAO_DIEN, null] },
    // Thang tương tác 5 tầng; dải giá trị theo các mức thử ở mục II.4 của kịch bản thử nghiệm, có dư để chỉnh tại chỗ.
    tuong_tac: {
      type: 'object', additionalProperties: false,
      properties: {
        bat: { type: 'boolean' },
        vung_xa_m: { type: 'number', minimum: 1, maximum: 6 },
        vung_gan_m: { type: 'number', minimum: 0.3, maximum: 3 },
        o_yen_giay: { type: 'number', minimum: 0, maximum: 10 },
        giu_sau_roi_giay: { type: 'integer', minimum: 3, maximum: 120 },
        tam_biet_giay: { type: 'integer', minimum: 10, maximum: 600 },
        hien_tam_biet_giay: { type: 'integer', minimum: 0, maximum: 30 },
        nghi_sau_giay: { type: 'integer', minimum: 10, maximum: 1800 },
        giam_sang: { type: 'boolean' },
        chao_cach_phut: { type: 'number', minimum: 0, maximum: 60 },
        dong_nguoi_phut: { type: 'integer', minimum: 0, maximum: 120 },
        het_dong_nguoi_phut: { type: 'integer', minimum: 1, maximum: 120 },
        nhat_ky_thu: { type: 'boolean' },
        luan_phien_cho: { type: 'boolean' },
      },
    },
  },
} as const;

const COT_MAN_HINH = `m.id, m.ten, m.ap_id, a.ten AS ap_ten, m.trang_thai, m.cau_hinh, m.thiet_bi, m.tinh_trang, m.lan_bao_cuoi,
  m.lan_dong_bo_cuoi, m.han_kich_hoat, m.ngay_tao,
  CASE WHEN m.trang_thai <> 'hoat_dong' THEN m.trang_thai
       WHEN m.lan_bao_cuoi > now() - interval '3 minutes' THEN 'truc_tuyen' ELSE 'mat_ket_noi' END AS ket_noi`;

/** Ô CSV an toàn: bọc ngoặc kép, chặn công thức khi mở bằng Excel (=, +, -, @, tab, CR). */
export const oCsv = (v: unknown) => {
  let s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
const csv = (cot: string[], dong: Record<string, unknown>[]) =>
  `\uFEFF${[cot.map(oCsv).join(','), ...dong.map((d) => cot.map((c) => oCsv(d[c])).join(','))].join('\r\n')}\r\n`;

const TRUONG_DE_NGHI: Record<'diem' | 'san_pham', string[]> = {
  diem: ['mo_ta', 'dia_chi', 'gio_mo_cua', 'lien_he', 'cong_khai_lien_he', 'anh_bia', 'noi_bat', 'phi_tham_quan', 'gui_xe', 'duong_vao'],
  san_pham: ['mo_ta', 'mua_vu', 'gia_tham_khao', 'lien_he', 'cong_khai_lien_he', 'anh_bia'],
};

export const tuyenVanHanh: FastifyPluginAsync = async (app) => {
  // ======== Màn hình tại ấp ========
  app.get('/man-hinh', { schema: { tags: ['Vận hành'], summary: 'Danh sách màn hình tại ấp', ...bao } }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa', 'ky_thuat', 'can_bo_ap');
    const ap = coVaiTro(nd, 'quan_tri_xa', 'ky_thuat') ? null : nd.apId;
    if (ap === null && !coVaiTro(nd, 'quan_tri_xa', 'ky_thuat')) return [];
    return (await req.db.query(
      `SELECT ${COT_MAN_HINH} FROM man_hinh m LEFT JOIN ap a ON a.id = m.ap_id
       WHERE $1::int IS NULL OR m.ap_id = $1 ORDER BY a.thu_tu NULLS LAST, m.ten`, [ap])).rows
      .map((r) => ({ ...r, cau_hinh: hopNhatCauHinh(r.cau_hinh) }));
  });

  app.post<{ Body: { ten: string; ap_id: number | null; cau_hinh?: Record<string, unknown> } }>('/man-hinh', {
    schema: {
      tags: ['Vận hành'], summary: 'Thêm màn hình, nhận mã kích hoạt', ...bao,
      body: { type: 'object', additionalProperties: false, required: ['ten', 'ap_id'], properties: { ten: { type: 'string', minLength: 2, maxLength: 120 }, ap_id: apIdNull, cau_hinh: cauHinhManHinh } },
    },
  }, async (req, reply) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa', 'ky_thuat');
    const dv = donViCua(req);
    const ma = taoMaKichHoat();
    const kq = await giaoDich(req.db, async (c) => {
      // Cùng khóa với cổng nhà sản xuất: hai bên thêm cùng lúc không vượt hạn mức.
      await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`man_hinh:${dv.id}`]);
      const n = Number((await c.query(`SELECT count(*) FROM man_hinh WHERE trang_thai <> 'vo_hieu'`)).rows[0].count);
      const toiDa = Number(dv.han_muc?.so_man_hinh ?? 20);
      if (n >= toiDa) throw new LoiApi(409, 'vuot_han_muc', `Đơn vị đã dùng hết hạn mức ${toiDa} màn hình. Liên hệ nhà cung cấp để nâng hạn mức.`);
      const r = (await c.query(
        `INSERT INTO man_hinh (ten, ap_id, cau_hinh, ma_kich_hoat_bam, han_kich_hoat) VALUES ($1, $2, $3, $4, now() + interval '7 days')
         RETURNING id, ten, ap_id, han_kich_hoat`, [req.body.ten, req.body.ap_id, JSON.stringify(req.body.cau_hinh ?? {}), bam(ma)])).rows[0];
      await ghiNhatKy(c, nd.id, 'them_man_hinh', `man_hinh:${r.id}`, null, { ten: r.ten, ap_id: r.ap_id });
      return r;
    });
    return reply.status(201).send({ ...kq, ma_kich_hoat: ma });
  });

  app.put<{ Params: { id: number }; Body: { ten?: string; ap_id?: number | null; cau_hinh?: Record<string, unknown> } }>('/man-hinh/:id', {
    schema: {
      tags: ['Vận hành'], summary: 'Sửa tên, ấp, cấu hình màn hình', params: idParams, ...bao,
      body: { type: 'object', additionalProperties: false, minProperties: 1, properties: { ten: { type: 'string', minLength: 2, maxLength: 120 }, ap_id: apIdNull, cau_hinh: cauHinhManHinh } },
    },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa', 'ky_thuat');
    return giaoDich(req.db, async (c) => {
      const cu = (await c.query('SELECT id, ten, ap_id, cau_hinh FROM man_hinh WHERE id = $1 FOR UPDATE', [req.params.id])).rows[0];
      if (!cu) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy màn hình');
      const b = req.body;
      const cauHinh = b.cau_hinh ? {
        ...cu.cau_hinh, ...b.cau_hinh,
        nhan_biet: { ...(cu.cau_hinh.nhan_biet ?? {}), ...(b.cau_hinh.nhan_biet ?? {}) },
        tuong_tac: { ...(cu.cau_hinh.tuong_tac ?? {}), ...(b.cau_hinh.tuong_tac ?? {}) },
      } : cu.cau_hinh;
      const tt = hopNhatCauHinh(cauHinh).tuong_tac;
      if (tt.vung_gan_m >= tt.vung_xa_m) throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Vùng gần phải nhỏ hơn vùng xa');
      const sau = (await c.query(
        `UPDATE man_hinh SET ten = $2, ap_id = $3, cau_hinh = $4 WHERE id = $1 RETURNING id, ten, ap_id, cau_hinh`,
        [cu.id, b.ten ?? cu.ten, b.ap_id === undefined ? cu.ap_id : b.ap_id, JSON.stringify(cauHinh)])).rows[0];
      await ghiNhatKy(c, nd.id, 'sua_man_hinh', `man_hinh:${cu.id}`, cu, sau);
      return { ...sau, cau_hinh: hopNhatCauHinh(sau.cau_hinh) };
    });
  });

  // Cấp lại mã kích hoạt (thay máy, cài lại): khóa cũ mất hiệu lực ngay.
  app.post<{ Params: { id: number } }>('/man-hinh/:id/ma-kich-hoat', {
    schema: { tags: ['Vận hành'], summary: 'Cấp lại mã kích hoạt (khóa thiết bị cũ hết hiệu lực)', params: idParams, ...bao },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa', 'ky_thuat');
    const ma = taoMaKichHoat();
    const dv = donViCua(req);
    return giaoDich(req.db, async (c) => {
      await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`man_hinh:${dv.id}`]);
      const cu = (await c.query<{ trang_thai: string }>('SELECT trang_thai FROM man_hinh WHERE id = $1', [req.params.id])).rows[0];
      if (!cu) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy màn hình');
      if (cu.trang_thai === 'vo_hieu') {
        // Dùng lại màn hình đã vô hiệu: tính lại vào hạn mức.
        const n = Number((await c.query(`SELECT count(*) FROM man_hinh WHERE trang_thai <> 'vo_hieu'`)).rows[0].count);
        const toiDa = Number(dv.han_muc?.so_man_hinh ?? 20);
        if (n >= toiDa) throw new LoiApi(409, 'vuot_han_muc', `Đơn vị đã dùng hết hạn mức ${toiDa} màn hình. Liên hệ nhà cung cấp để nâng hạn mức.`);
      }
      const r = (await c.query(
        `UPDATE man_hinh SET ma_kich_hoat_bam = $2, han_kich_hoat = now() + interval '7 days', khoa_bam = NULL, trang_thai = 'cho_kich_hoat'
         WHERE id = $1 RETURNING id, han_kich_hoat`, [req.params.id, bam(ma)])).rows[0];
      if (!r) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy màn hình');
      await ghiNhatKy(c, nd.id, 'cap_lai_ma_man_hinh', `man_hinh:${r.id}`, null, null);
      return { ...r, ma_kich_hoat: ma };
    });
  });

  app.post<{ Params: { id: number } }>('/man-hinh/:id/vo-hieu', {
    schema: { tags: ['Vận hành'], summary: 'Vô hiệu màn hình (mất máy, thanh lý)', params: idParams, ...bao },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa', 'ky_thuat');
    return giaoDich(req.db, async (c) => {
      const r = (await c.query(
        `UPDATE man_hinh SET trang_thai = 'vo_hieu', khoa_bam = NULL, ma_kich_hoat_bam = NULL, han_kich_hoat = NULL WHERE id = $1 RETURNING id`,
        [req.params.id])).rows[0];
      if (!r) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy màn hình');
      await ghiNhatKy(c, nd.id, 'vo_hieu_man_hinh', `man_hinh:${r.id}`, null, null);
      return { ok: true };
    });
  });

  app.post<{ Params: { id: number }; Body: { lenh: string } }>('/man-hinh/:id/lenh', {
    schema: {
      tags: ['Vận hành'], summary: 'Gửi lệnh từ xa', params: idParams, ...bao,
      body: { type: 'object', additionalProperties: false, required: ['lenh'], properties: { lenh: { type: 'string', enum: ['tat_man_hinh', 'bat_man_hinh', 'khoi_dong_lai', 'dong_bo_ngay', 'cap_nhat_ung_dung', 'tai_lai_giao_dien'] } } },
    },
  }, async (req, reply) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa', 'ky_thuat');
    const kq = await giaoDich(req.db, async (c) => {
      const mh = (await c.query(`SELECT id FROM man_hinh WHERE id = $1 AND trang_thai = 'hoat_dong'`, [req.params.id])).rows[0];
      if (!mh) throw new LoiApi(409, 'chua_kich_hoat', 'Màn hình chưa kích hoạt hoặc đã bị vô hiệu');
      const r = (await c.query(`INSERT INTO lenh_man_hinh (man_hinh_id, lenh, nguoi_tao) VALUES ($1, $2, $3) RETURNING id, lenh, trang_thai, ngay_tao`,
        [mh.id, req.body.lenh, nd.id])).rows[0];
      await ghiNhatKy(c, nd.id, 'gui_lenh_man_hinh', `man_hinh:${mh.id}`, null, { lenh: req.body.lenh });
      return r;
    });
    return reply.status(201).send(kq);
  });

  app.get<{ Params: { id: number } }>('/man-hinh/:id/lenh', {
    schema: { tags: ['Vận hành'], summary: 'Lệnh gần đây của màn hình', params: idParams, ...bao },
  }, async (req) => {
    canVaiTro(nguoi(req), 'quan_tri_xa', 'ky_thuat');
    return (await req.db.query(
      `SELECT l.id, l.lenh, l.trang_thai, l.ghi_chu, l.ngay_tao, l.ngay_nhan, l.ngay_xong, g.ho_ten AS nguoi_tao_ten
       FROM lenh_man_hinh l LEFT JOIN nguoi_dung g ON g.id = l.nguoi_tao WHERE l.man_hinh_id = $1 ORDER BY l.id DESC LIMIT 30`,
      [req.params.id])).rows;
  });

  // Nhật ký cảm biến (chế độ thử nghiệm) để kỹ thuật viên xem khoảng cách radar gần như trực tiếp và chỉnh độ nhạy từ xa.
  // "sau" = id cuối đã có: trang quản trị hỏi lại vài giây một lần, chỉ nhận phần mới.
  app.get<{ Params: { id: number }; Querystring: { sau?: number; phut?: number } }>('/man-hinh/:id/nhat-ky-cam-bien', {
    schema: {
      tags: ['Vận hành'], summary: 'Nhật ký cảm biến của màn hình (chế độ thử nghiệm)', params: idParams, ...bao,
      querystring: { type: 'object', additionalProperties: false, properties: { sau: { type: 'integer', minimum: 0 }, phut: { type: 'integer', minimum: 1, maximum: 1440, default: 10 } } },
    },
  }, async (req) => {
    canVaiTro(nguoi(req), 'quan_tri_xa', 'ky_thuat');
    const mh = (await req.db.query('SELECT id, cau_hinh FROM man_hinh WHERE id = $1', [req.params.id])).rows[0];
    if (!mh) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy màn hình');
    const ds = (await req.db.query(
      `SELECT id, luc, su_kien, tang, khoang_cach_m FROM nhat_ky_cam_bien
       WHERE man_hinh_id = $1 AND id > $2 AND luc > now() - make_interval(mins => $3) ORDER BY id DESC LIMIT 2000`,
      [mh.id, req.query.sau ?? 0, req.query.phut ?? 10])).rows.reverse();
    return { bat: hopNhatCauHinh(mh.cau_hinh).tuong_tac.nhat_ky_thu, su_kien: ds.map((r) => ({ ...r, id: Number(r.id) })) };
  });

  app.get('/man-hinh/mac-dinh', { schema: { tags: ['Vận hành'], summary: 'Cấu hình mặc định của màn hình', ...bao } }, async () => CAU_HINH_MAC_DINH);

  // ======== Giao diện: cả xã hoặc từng ấp ========
  app.get('/giao-dien', { schema: { tags: ['Vận hành'], summary: 'Giao diện của xã và từng ấp', ...bao } }, async (req) => {
    canVaiTro(nguoi(req), 'quan_tri_xa', 'duyet_noi_dung', 'ky_thuat');
    const dv = (await req.db.query<{ giao_dien: string }>('SELECT giao_dien FROM don_vi WHERE id = app_don_vi()')).rows[0];
    const ap = (await req.db.query('SELECT id, ma, ten, giao_dien FROM ap ORDER BY thu_tu, ten')).rows;
    return { xa: dv?.giao_dien ?? 'A', ap };
  });

  app.put<{ Body: { xa?: string; ap?: { id: number; giao_dien: string | null }[] } }>('/giao-dien', {
    schema: {
      tags: ['Vận hành'], summary: 'Chọn giao diện cho cả xã hoặc riêng từng ấp', ...bao,
      body: {
        type: 'object', additionalProperties: false, minProperties: 1,
        properties: {
          xa: { type: 'string', enum: GIAO_DIEN },
          ap: { type: 'array', maxItems: 200, items: { type: 'object', additionalProperties: false, required: ['id', 'giao_dien'], properties: { id: { type: 'integer', minimum: 1 }, giao_dien: { type: ['string', 'null'], enum: [...GIAO_DIEN, null] } } } },
        },
      },
    },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa');
    await giaoDich(req.db, async (c) => {
      if (req.body.xa) await c.query('SELECT dat_giao_dien_don_vi($1)', [req.body.xa]);
      for (const a of req.body.ap ?? []) {
        const r = await c.query('UPDATE ap SET giao_dien = $2 WHERE id = $1', [a.id, a.giao_dien]);
        if (!r.rowCount) throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Ấp không tồn tại');
      }
      await ghiNhatKy(c, nd.id, 'doi_giao_dien', 'giao_dien', null, req.body);
    });
    app.xoaBoNhoDonVi();
    return { ok: true };
  });

  // ======== Lịch phát ========
  const lichDauVao = {
    type: 'object', additionalProperties: false, required: ['ten', 'noi_dung_ids'],
    properties: {
      ten: { type: 'string', minLength: 3, maxLength: 200 }, ap_id: apIdNull,
      tu_ngay: { type: ['string', 'null'], format: 'date' }, den_ngay: { type: ['string', 'null'], format: 'date' },
      gio_bat_dau: gio, gio_ket_thuc: gio,
      ngay_trong_tuan: { type: 'array', minItems: 1, maxItems: 7, uniqueItems: true, items: { type: 'integer', minimum: 1, maximum: 7 } },
      noi_dung_ids: { type: 'array', minItems: 1, maxItems: 50, uniqueItems: true, items: { type: 'integer', minimum: 1 } },
      che_do: { type: 'string', enum: ['xen_ke', 'chi_phat'] },
      uu_tien: { type: 'integer', minimum: 0, maximum: 100 },
      bat: { type: 'boolean' },
      khung_hop: { type: 'boolean' },   // khung giờ họp: màn hình chuyển chế độ đông người (không chào, không âm thanh)
    },
  } as const;
  const COT_LICH = `l.id, l.ten, l.ap_id, a.ten AS ap_ten, l.tu_ngay::text AS tu_ngay, l.den_ngay::text AS den_ngay,
    to_char(l.gio_bat_dau, 'HH24:MI') AS gio_bat_dau, to_char(l.gio_ket_thuc, 'HH24:MI') AS gio_ket_thuc, l.ngay_trong_tuan,
    l.noi_dung_ids, l.che_do, l.uu_tien, l.bat, l.khung_hop, l.ngay_sua,
    (SELECT coalesce(json_agg(json_build_object('id', n.id, 'tieu_de', n.tieu_de, 'da_dang', n.trang_thai = 'da_duyet') ORDER BY array_position(l.noi_dung_ids, n.id)), '[]')
       FROM noi_dung n WHERE n.id = ANY(l.noi_dung_ids)) AS noi_dung`;
  const kiemLich = async (c: { query: (s: string, t: unknown[]) => Promise<{ rows: { id: string; ap_id: number | null }[] }> }, b: Record<string, unknown>) => {
    if (b.gio_bat_dau && b.gio_ket_thuc && String(b.gio_ket_thuc) <= String(b.gio_bat_dau)) {
      throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Giờ kết thúc phải sau giờ bắt đầu');
    }
    if (b.tu_ngay && b.den_ngay && String(b.den_ngay) < String(b.tu_ngay)) throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Đến ngày phải từ ngày bắt đầu trở đi');
    if (b.noi_dung_ids) {
      const ids = b.noi_dung_ids as number[];
      const r = await c.query('SELECT id, ap_id FROM noi_dung WHERE id = ANY($1)', [ids]);
      if (r.rows.length !== ids.length) throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Có nội dung không tồn tại trong danh sách phát');
      if (b.ap_id != null && r.rows.some((n) => n.ap_id !== null && n.ap_id !== b.ap_id)) {
        throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Lịch của một ấp chỉ phát nội dung của ấp đó hoặc nội dung chung của xã');
      }
    }
  };

  app.get('/lich-phat', { schema: { tags: ['Vận hành'], summary: 'Lịch phát', ...bao } }, async (req) => {
    canVaiTro(nguoi(req), 'quan_tri_xa', 'duyet_noi_dung', 'ky_thuat');
    return (await req.db.query(`SELECT ${COT_LICH} FROM lich_phat l LEFT JOIN ap a ON a.id = l.ap_id ORDER BY l.bat DESC, l.uu_tien DESC, l.id DESC`)).rows;
  });

  app.post<{ Body: Record<string, unknown> }>('/lich-phat', {
    schema: { tags: ['Vận hành'], summary: 'Thêm lịch phát', body: lichDauVao, ...bao },
  }, async (req, reply) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa', 'duyet_noi_dung');
    const b = req.body;
    const kq = await giaoDich(req.db, async (c) => {
      await kiemLich(c, b);
      const { id } = (await c.query(
        `INSERT INTO lich_phat (ten, ap_id, tu_ngay, den_ngay, gio_bat_dau, gio_ket_thuc, ngay_trong_tuan, noi_dung_ids, che_do, uu_tien, bat, nguoi_tao, khung_hop)
         VALUES ($1, $2, $3, $4, coalesce($5::time, '00:00'), coalesce($6::time, '23:59'), coalesce($7::int[], '{1,2,3,4,5,6,7}'), $8,
           coalesce($9, 'xen_ke'), coalesce($10, 0), coalesce($11, true), $12, coalesce($13, false)) RETURNING id`,
        [b.ten, b.ap_id ?? null, b.tu_ngay ?? null, b.den_ngay ?? null, b.gio_bat_dau ?? null, b.gio_ket_thuc ?? null,
          b.ngay_trong_tuan ?? null, b.noi_dung_ids, b.che_do ?? null, b.uu_tien ?? null, b.bat ?? null, nd.id, b.khung_hop ?? null])).rows[0];
      const sau = (await c.query(`SELECT ${COT_LICH} FROM lich_phat l LEFT JOIN ap a ON a.id = l.ap_id WHERE l.id = $1`, [id])).rows[0];
      await ghiNhatKy(c, nd.id, 'them_lich_phat', `lich_phat:${id}`, null, b);
      return sau;
    });
    return reply.status(201).send(kq);
  });

  app.put<{ Params: { id: number }; Body: Record<string, unknown> }>('/lich-phat/:id', {
    schema: { tags: ['Vận hành'], summary: 'Sửa lịch phát', params: idParams, body: { ...lichDauVao, required: [], minProperties: 1 }, ...bao },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa', 'duyet_noi_dung');
    return giaoDich(req.db, async (c) => {
      const cu = (await c.query(`SELECT ${COT_LICH} FROM lich_phat l LEFT JOIN ap a ON a.id = l.ap_id WHERE l.id = $1 FOR UPDATE OF l`, [req.params.id])).rows[0];
      if (!cu) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy lịch phát');
      const b = { ...cu, ...req.body };
      await kiemLich(c, b);
      await c.query(
        `UPDATE lich_phat SET ten = $2, ap_id = $3, tu_ngay = $4, den_ngay = $5, gio_bat_dau = $6, gio_ket_thuc = $7, ngay_trong_tuan = $8,
           noi_dung_ids = $9, che_do = $10, uu_tien = $11, bat = $12, khung_hop = $13, ngay_sua = now() WHERE id = $1`,
        [cu.id, b.ten, b.ap_id, b.tu_ngay, b.den_ngay, b.gio_bat_dau, b.gio_ket_thuc, b.ngay_trong_tuan, b.noi_dung_ids, b.che_do, b.uu_tien, b.bat, b.khung_hop]);
      const sau = (await c.query(`SELECT ${COT_LICH} FROM lich_phat l LEFT JOIN ap a ON a.id = l.ap_id WHERE l.id = $1`, [cu.id])).rows[0];
      await ghiNhatKy(c, nd.id, 'sua_lich_phat', `lich_phat:${cu.id}`, cu, req.body);
      return sau;
    });
  });

  app.delete<{ Params: { id: number } }>('/lich-phat/:id', {
    schema: { tags: ['Vận hành'], summary: 'Xóa lịch phát', params: idParams, ...bao },
  }, async (req, reply) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa', 'duyet_noi_dung');
    await giaoDich(req.db, async (c) => {
      const r = await c.query('DELETE FROM lich_phat WHERE id = $1 RETURNING ten', [req.params.id]);
      if (!r.rowCount) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy lịch phát');
      await ghiNhatKy(c, nd.id, 'xoa_lich_phat', `lich_phat:${req.params.id}`, r.rows[0], null);
    });
    return reply.status(204).send();
  });

  // ======== Thống kê ========
  app.get<{ Querystring: { tu?: string; den?: string; ap_id?: number } }>('/thong-ke', {
    schema: {
      tags: ['Vận hành'], summary: 'Thống kê lượt dùng theo ngày, theo ấp, nội dung được xem nhiều', ...bao,
      querystring: {
        type: 'object', additionalProperties: false,
        properties: { tu: { type: 'string', format: 'date' }, den: { type: 'string', format: 'date' }, ap_id: { type: 'integer', minimum: 1 } },
      },
    },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa', 'duyet_noi_dung', 'ky_thuat', 'can_bo_ap');
    let apId = req.query.ap_id ?? null;
    if (!coVaiTro(nd, 'quan_tri_xa', 'duyet_noi_dung', 'ky_thuat')) {
      if (nd.apId === null) throw new LoiApi(403, 'ngoai_pham_vi', 'Tài khoản chưa được gắn ấp');
      apId = nd.apId;
    }
    const den = req.query.den ?? new Date().toISOString().slice(0, 10);
    const tu = req.query.tu ?? new Date(Date.parse(den) - 29 * 86400000).toISOString().slice(0, 10);
    if (tu > den) throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Từ ngày phải trước đến ngày');
    if (Date.parse(den) - Date.parse(tu) > 366 * 86400000) throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Khoảng thời gian tối đa một năm');
    const loc = `t.ngay BETWEEN $1 AND $2 AND ($3::int IS NULL OR t.ap_id = $3)`;
    const ts = [tu, den, apId];
    const tong = (await req.db.query(`SELECT t.loai, t.nguon, sum(t.so_luong)::int AS so FROM thong_ke t WHERE ${loc} GROUP BY 1, 2`, ts)).rows;
    const theoNgay = (await req.db.query(
      `SELECT t.ngay::text AS ngay, t.loai, sum(t.so_luong)::int AS so FROM thong_ke t WHERE ${loc} GROUP BY 1, 2 ORDER BY 1`, ts)).rows;
    const theoAp = (await req.db.query(
      `SELECT t.ap_id, a.ten AS ap_ten, t.loai, sum(t.so_luong)::int AS so FROM thong_ke t LEFT JOIN ap a ON a.id = t.ap_id
       WHERE ${loc} GROUP BY 1, 2, 3 ORDER BY 2 NULLS LAST`, ts)).rows;
    const xemNhieu = (await req.db.query(
      `SELECT t.loai, t.doi_tuong_id AS id, sum(t.so_luong)::int AS so,
         CASE t.loai WHEN 'xem_noi_dung' THEN (SELECT tieu_de FROM noi_dung WHERE id = t.doi_tuong_id)
                     WHEN 'nghe_doc' THEN (SELECT tieu_de FROM noi_dung WHERE id = t.doi_tuong_id)
                     WHEN 'lat_trang' THEN (SELECT tieu_de FROM noi_dung WHERE id = t.doi_tuong_id)
                     WHEN 'xem_diem' THEN (SELECT ten FROM diem WHERE id = t.doi_tuong_id)
                     WHEN 'quet_qr' THEN NULL
                     ELSE (SELECT ten FROM san_pham WHERE id = t.doi_tuong_id) END AS ten
       FROM thong_ke t WHERE ${loc} AND t.loai IN ('xem_noi_dung', 'xem_diem', 'xem_san_pham', 'nghe_doc', 'lat_trang') AND t.doi_tuong_id > 0
       GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 15`, ts)).rows;
    return { tu, den, ap_id: apId, tong, theo_ngay: theoNgay, theo_ap: theoAp, xem_nhieu: xemNhieu };
  });

  // ======== Tuyến tham quan ========
  const tuyenDauVao = {
    type: 'object', additionalProperties: false, required: ['ten', 'ds_diem'],
    properties: {
      ten: { type: 'string', minLength: 3, maxLength: 200 }, mo_ta: { type: 'string', maxLength: 5000 }, ap_id: apIdNull,
      ds_diem: { type: 'array', minItems: 2, maxItems: 30, items: { type: 'integer', minimum: 1 } },
      thoi_luong: { type: 'string', maxLength: 100 }, cong_khai: { type: 'boolean' }, thu_tu: { type: 'integer', minimum: 0, maximum: 1000 },
    },
  } as const;
  const COT_TUYEN = `t.id, t.ten, t.mo_ta, t.ap_id, a.ten AS ap_ten, t.ds_diem, t.thoi_luong, t.cong_khai, t.thu_tu, t.ngay_sua,
    (SELECT coalesce(json_agg(json_build_object('id', d.id, 'ten', d.ten, 'da_dang', d.trang_thai = 'da_duyet') ORDER BY array_position(t.ds_diem, d.id)), '[]')
       FROM diem d WHERE d.id = ANY(t.ds_diem)) AS diem`;
  const kiemTuyen = async (c: { query: (s: string, t: unknown[]) => Promise<{ rows: unknown[] }> }, b: Record<string, unknown>) => {
    const ds = b.ds_diem as number[];
    const r = await c.query('SELECT id FROM diem WHERE id = ANY($1)', [ds]);
    if (r.rows.length !== new Set(ds).size) throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Có điểm không tồn tại trong tuyến');
  };

  app.get('/tuyen', { schema: { tags: ['Vận hành'], summary: 'Tuyến tham quan', ...bao } }, async (req) => {
    canVaiTro(nguoi(req), 'quan_tri_xa', 'duyet_noi_dung', 'can_bo_ap');
    return (await req.db.query(`SELECT ${COT_TUYEN} FROM tuyen t LEFT JOIN ap a ON a.id = t.ap_id ORDER BY t.thu_tu, t.ten`)).rows;
  });
  app.post<{ Body: Record<string, unknown> }>('/tuyen', { schema: { tags: ['Vận hành'], summary: 'Thêm tuyến', body: tuyenDauVao, ...bao } }, async (req, reply) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa', 'duyet_noi_dung');
    const b = req.body;
    const kq = await giaoDich(req.db, async (c) => {
      await kiemTuyen(c, b);
      const { id } = (await c.query(
        `INSERT INTO tuyen (ten, mo_ta, ap_id, ds_diem, thoi_luong, cong_khai, thu_tu) VALUES ($1, coalesce($2, ''), $3, $4, coalesce($5, ''), coalesce($6, false), coalesce($7, 0)) RETURNING id`,
        [b.ten, b.mo_ta ?? null, b.ap_id ?? null, b.ds_diem, b.thoi_luong ?? null, b.cong_khai ?? null, b.thu_tu ?? null])).rows[0];
      await ghiNhatKy(c, nd.id, 'them_tuyen', `tuyen:${id}`, null, b);
      return (await c.query(`SELECT ${COT_TUYEN} FROM tuyen t LEFT JOIN ap a ON a.id = t.ap_id WHERE t.id = $1`, [id])).rows[0];
    });
    return reply.status(201).send(kq);
  });
  app.put<{ Params: { id: number }; Body: Record<string, unknown> }>('/tuyen/:id', {
    schema: { tags: ['Vận hành'], summary: 'Sửa tuyến', params: idParams, body: { ...tuyenDauVao, required: [], minProperties: 1 }, ...bao },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa', 'duyet_noi_dung');
    return giaoDich(req.db, async (c) => {
      const cu = (await c.query('SELECT id, ten, mo_ta, ap_id, ds_diem, thoi_luong, cong_khai, thu_tu FROM tuyen WHERE id = $1 FOR UPDATE', [req.params.id])).rows[0];
      if (!cu) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy tuyến');
      const b = { ...cu, ...req.body, ds_diem: (req.body.ds_diem ?? cu.ds_diem.map(Number)) as number[] };
      await kiemTuyen(c, b);
      await c.query(`UPDATE tuyen SET ten = $2, mo_ta = $3, ap_id = $4, ds_diem = $5, thoi_luong = $6, cong_khai = $7, thu_tu = $8, ngay_sua = now() WHERE id = $1`,
        [cu.id, b.ten, b.mo_ta, b.ap_id, b.ds_diem, b.thoi_luong, b.cong_khai, b.thu_tu]);
      await ghiNhatKy(c, nd.id, 'sua_tuyen', `tuyen:${cu.id}`, cu, req.body);
      return (await c.query(`SELECT ${COT_TUYEN} FROM tuyen t LEFT JOIN ap a ON a.id = t.ap_id WHERE t.id = $1`, [cu.id])).rows[0];
    });
  });
  app.delete<{ Params: { id: number } }>('/tuyen/:id', { schema: { tags: ['Vận hành'], summary: 'Xóa tuyến', params: idParams, ...bao } }, async (req, reply) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa', 'duyet_noi_dung');
    await giaoDich(req.db, async (c) => {
      const r = await c.query('DELETE FROM tuyen WHERE id = $1 RETURNING ten', [req.params.id]);
      if (!r.rowCount) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy tuyến');
      await ghiNhatKy(c, nd.id, 'xoa_tuyen', `tuyen:${req.params.id}`, r.rows[0], null);
    });
    return reply.status(204).send();
  });

  // ======== Chủ thể OCOP và đề nghị cập nhật ========
  app.get<{ Querystring: { vai_tro?: string } }>('/nguoi-dung', {
    schema: {
      tags: ['Vận hành'], summary: 'Tài khoản đã đăng nhập ít nhất một lần (để gắn chủ thể, ấp)', ...bao,
      querystring: { type: 'object', additionalProperties: false, properties: { vai_tro: { type: 'string', enum: ['quan_tri_xa', 'duyet_noi_dung', 'can_bo_ap', 'chu_the_ocop', 'ky_thuat'] } } },
    },
  }, async (req) => {
    canVaiTro(nguoi(req), 'quan_tri_xa');
    return (await req.db.query(
      `SELECT n.id, n.ho_ten, n.vai_tro, n.ap_id, a.ten AS ap_ten, n.lan_cuoi FROM nguoi_dung n LEFT JOIN ap a ON a.id = n.ap_id
       WHERE $1::text IS NULL OR $1 = ANY(n.vai_tro) ORDER BY n.ho_ten`, [req.query.vai_tro ?? null])).rows;
  });

  for (const [duong, bang] of [['diem', 'diem'], ['san-pham', 'san_pham']] as const) {
    app.put<{ Params: { id: number }; Body: { chu_so_huu: string | null } }>(`/${duong}/:id/chu-so-huu`, {
      schema: {
        tags: ['Vận hành'], summary: `Gắn chủ thể OCOP với ${bang === 'diem' ? 'điểm' : 'sản phẩm'}`, params: idParams, ...bao,
        body: { type: 'object', additionalProperties: false, required: ['chu_so_huu'], properties: { chu_so_huu: { type: ['string', 'null'], maxLength: 100 } } },
      },
    }, async (req) => {
      const nd = nguoi(req);
      canVaiTro(nd, 'quan_tri_xa');
      return giaoDich(req.db, async (c) => {
        if (req.body.chu_so_huu) {
          const u = (await c.query<{ vai_tro: string[] }>('SELECT vai_tro FROM nguoi_dung WHERE id = $1', [req.body.chu_so_huu])).rows[0];
          if (!u?.vai_tro.includes('chu_the_ocop')) throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Tài khoản không phải chủ thể OCOP hoặc chưa đăng nhập lần nào');
        }
        const r = await c.query(`UPDATE ${bang} SET chu_so_huu = $2 WHERE id = $1 RETURNING id, chu_so_huu`, [req.params.id, req.body.chu_so_huu]);
        if (!r.rowCount) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy');
        await ghiNhatKy(c, nd.id, 'gan_chu_the', `${bang}:${req.params.id}`, null, req.body);
        return r.rows[0];
      });
    });
  }

  app.get('/cua-toi', { schema: { tags: ['Vận hành'], summary: 'Điểm, sản phẩm của chủ thể OCOP đang đăng nhập', ...bao } }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'chu_the_ocop');
    const diem = (await req.db.query(
      `SELECT x.id, x.ten, x.loai, x.mo_ta, x.dia_chi, x.gio_mo_cua, x.lien_he, x.cong_khai_lien_he, x.anh_bia, x.trang_thai,
         x.noi_bat, x.phi_tham_quan, x.gui_xe, x.duong_vao,
         (SELECT row_to_json(d) FROM (SELECT id, trang_thai, ngay_tao, ly_do FROM de_nghi_cap_nhat WHERE diem_id = x.id ORDER BY id DESC LIMIT 1) d) AS de_nghi_cuoi
       FROM diem x WHERE x.chu_so_huu = $1 ORDER BY x.ten`, [nd.id])).rows;
    const sanPham = (await req.db.query(
      `SELECT x.id, x.ten, x.hang_sao, x.mo_ta, x.mua_vu, x.gia_tham_khao, x.lien_he, x.cong_khai_lien_he, x.anh_bia, x.trang_thai,
         (SELECT row_to_json(d) FROM (SELECT id, trang_thai, ngay_tao, ly_do FROM de_nghi_cap_nhat WHERE san_pham_id = x.id ORDER BY id DESC LIMIT 1) d) AS de_nghi_cuoi
       FROM san_pham x WHERE x.chu_so_huu = $1 ORDER BY x.ten`, [nd.id])).rows;
    return { diem, san_pham: sanPham };
  });

  app.post<{ Body: { doi_tuong: 'diem' | 'san_pham'; id: number; du_lieu_moi: Record<string, unknown>; ghi_chu?: string } }>('/de-nghi', {
    schema: {
      tags: ['Vận hành'], summary: 'Chủ thể OCOP gửi đề nghị cập nhật thông tin', ...bao,
      body: {
        type: 'object', additionalProperties: false, required: ['doi_tuong', 'id', 'du_lieu_moi'],
        properties: {
          doi_tuong: { type: 'string', enum: ['diem', 'san_pham'] }, id: { type: 'integer', minimum: 1 },
          ghi_chu: { type: 'string', maxLength: 1000 },
          du_lieu_moi: {
            type: 'object', additionalProperties: false, minProperties: 1,
            properties: {
              mo_ta: { type: 'string', maxLength: 20000 }, dia_chi: { type: 'string', maxLength: 300 }, gio_mo_cua: { type: 'string', maxLength: 200 },
              mua_vu: { type: 'string', maxLength: 200 }, gia_tham_khao: { type: 'string', maxLength: 100 },
              lien_he: { type: 'string', maxLength: 300 }, cong_khai_lien_he: { type: 'boolean' },
              anh_bia: { type: ['string', 'null'], maxLength: 300, pattern: ANH },
              noi_bat: { type: 'string', maxLength: 1500 }, phi_tham_quan: { type: 'string', maxLength: 200 },
              gui_xe: { type: 'string', maxLength: 200 }, duong_vao: { type: 'string', maxLength: 1000 },
            },
          },
        },
      },
    },
  }, async (req, reply) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'chu_the_ocop');
    const { doi_tuong, id, du_lieu_moi, ghi_chu } = req.body;
    const khongHop = Object.keys(du_lieu_moi).filter((k) => !TRUONG_DE_NGHI[doi_tuong].includes(k));
    if (khongHop.length) throw new LoiApi(400, 'du_lieu_khong_hop_le', `Không đề nghị sửa được: ${khongHop.join(', ')}`);
    const kq = await giaoDich(req.db, async (c) => {
      const x = (await c.query(`SELECT id FROM ${doi_tuong} WHERE id = $1 AND chu_so_huu = $2`, [id, nd.id])).rows[0];
      if (!x) throw new LoiApi(403, 'ngoai_pham_vi', 'Chỉ gửi đề nghị cho điểm, sản phẩm được gắn với tài khoản của mình');
      try {
        const r = (await c.query(
          `INSERT INTO de_nghi_cap_nhat (doi_tuong, diem_id, san_pham_id, du_lieu_moi, ghi_chu, nguoi_gui) VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING id, doi_tuong, trang_thai, ngay_tao`,
          [doi_tuong, doi_tuong === 'diem' ? id : null, doi_tuong === 'san_pham' ? id : null, JSON.stringify(du_lieu_moi), ghi_chu ?? '', nd.id])).rows[0];
        await ghiNhatKy(c, nd.id, 'gui_de_nghi', `${doi_tuong}:${id}`, null, du_lieu_moi);
        return r;
      } catch (e) {
        if ((e as { code?: string }).code === '23505') throw new LoiApi(409, 'dang_cho', 'Đã có một đề nghị đang chờ xử lý cho mục này');
        throw e;
      }
    });
    return reply.status(201).send(kq);
  });

  app.get<{ Querystring: { trang_thai?: string } }>('/de-nghi', {
    schema: {
      tags: ['Vận hành'], summary: 'Đề nghị cập nhật của chủ thể OCOP', ...bao,
      querystring: { type: 'object', additionalProperties: false, properties: { trang_thai: { type: 'string', enum: ['cho_duyet', 'da_ap_dung', 'tu_choi', 'huy'] } } },
    },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa', 'duyet_noi_dung', 'chu_the_ocop');
    const chiCuaToi = !laNguoiDuyet(nd);
    return (await req.db.query(
      `SELECT k.id, k.doi_tuong, coalesce(k.diem_id, k.san_pham_id) AS doi_tuong_id, coalesce(d.ten, s.ten) AS ten, k.du_lieu_moi, k.ghi_chu,
         k.trang_thai, k.ly_do, k.ngay_tao, k.ngay_xu_ly, g.ho_ten AS nguoi_gui_ten, x.ho_ten AS nguoi_xu_ly_ten,
         CASE k.doi_tuong WHEN 'diem' THEN (SELECT row_to_json(t) FROM (SELECT d.mo_ta, d.dia_chi, d.gio_mo_cua, d.lien_he, d.cong_khai_lien_he, d.anh_bia,
              d.noi_bat, d.phi_tham_quan, d.gui_xe, d.duong_vao) t)
              ELSE (SELECT row_to_json(t) FROM (SELECT s.mo_ta, s.mua_vu, s.gia_tham_khao, s.lien_he, s.cong_khai_lien_he, s.anh_bia) t) END AS hien_tai
       FROM de_nghi_cap_nhat k
       LEFT JOIN diem d ON d.id = k.diem_id LEFT JOIN san_pham s ON s.id = k.san_pham_id
       LEFT JOIN nguoi_dung g ON g.id = k.nguoi_gui LEFT JOIN nguoi_dung x ON x.id = k.nguoi_xu_ly
       WHERE ($1::text IS NULL OR k.trang_thai = $1) AND (NOT $2 OR k.nguoi_gui = $3)
       ORDER BY (k.trang_thai = 'cho_duyet') DESC, k.ngay_tao ASC LIMIT 300`,
      [req.query.trang_thai ?? null, chiCuaToi, nd.id])).rows;
  });

  app.post<{ Params: { id: number }; Body: { dong_y: boolean; ly_do?: string } }>('/de-nghi/:id/xu-ly', {
    schema: {
      tags: ['Vận hành'], summary: 'Áp dụng hoặc từ chối đề nghị cập nhật', params: idParams, ...bao,
      body: { type: 'object', additionalProperties: false, required: ['dong_y'], properties: { dong_y: { type: 'boolean' }, ly_do: { type: 'string', minLength: 5, maxLength: 1000 } } },
    },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa', 'duyet_noi_dung');
    if (!req.body.dong_y && !req.body.ly_do) throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Cần ghi lý do từ chối để chủ thể biết');
    return giaoDich(req.db, async (c) => {
      const k = (await c.query(`SELECT * FROM de_nghi_cap_nhat WHERE id = $1 FOR UPDATE`, [req.params.id])).rows[0];
      if (!k) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy đề nghị');
      if (k.trang_thai !== 'cho_duyet') throw new LoiApi(409, 'da_xu_ly', 'Đề nghị đã được xử lý');
      if (k.nguoi_gui === nd.id) throw new LoiApi(403, 'khong_tu_duyet', 'Không tự xử lý đề nghị của chính mình');
      const bang = k.doi_tuong as 'diem' | 'san_pham';
      const xId = Number(k.diem_id ?? k.san_pham_id);
      if (req.body.dong_y) {
        const truong = TRUONG_DE_NGHI[bang].filter((t) => t in k.du_lieu_moi);
        const cu = (await c.query(`SELECT ${TRUONG_DE_NGHI[bang].join(', ')} FROM ${bang} WHERE id = $1 FOR UPDATE`, [xId])).rows[0];
        await c.query(
          `UPDATE ${bang} SET ${truong.map((t, i) => `${t} = $${i + 2}`).join(', ')}, nguoi_sua_cuoi = $${truong.length + 2}, ngay_sua = now() WHERE id = $1`,
          [xId, ...truong.map((t) => k.du_lieu_moi[t]), k.nguoi_gui]);
        await ghiNhatKy(c, nd.id, 'ap_dung_de_nghi', `${bang}:${xId}`, cu, k.du_lieu_moi);
      } else {
        await ghiNhatKy(c, nd.id, 'tu_choi_de_nghi', `${bang}:${xId}`, null, { ly_do: req.body.ly_do });
      }
      return (await c.query(
        `UPDATE de_nghi_cap_nhat SET trang_thai = $2, ly_do = $3, nguoi_xu_ly = $4, ngay_xu_ly = now() WHERE id = $1
         RETURNING id, trang_thai, ly_do, ngay_xu_ly`,
        [k.id, req.body.dong_y ? 'da_ap_dung' : 'tu_choi', req.body.ly_do ?? null, nd.id])).rows[0];
    });
  });

  // ======== Mã QR in dán tại điểm, sản phẩm, nhà văn hóa ========
  app.get<{ Params: { kieu: string; id: string } }>('/qr/:kieu/:id', {
    schema: {
      tags: ['Vận hành'], summary: 'Mã QR (SVG) dẫn tới trang điểm, sản phẩm, nội dung, ấp', ...bao,
      params: { type: 'object', required: ['kieu', 'id'], properties: { kieu: { type: 'string', enum: ['diem', 'san-pham', 'noi-dung', 'ap'] }, id: { type: 'string', pattern: '^[a-z0-9-]{1,40}$' } } },
    },
  }, async (req, reply) => {
    canVaiTro(nguoi(req), 'quan_tri_xa', 'duyet_noi_dung', 'can_bo_ap', 'ky_thuat');
    const tienTo = { diem: 'd', 'san-pham': 's', 'noi-dung': 'n', ap: 'a' }[req.params.kieu]!;
    const url = `https://${req.hostname}/d/${tienTo}${req.params.id}`;
    const svg = await QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'M', margin: 2 });
    return reply.type('image/svg+xml').header('Content-Disposition', `inline; filename="qr-${req.params.kieu}-${req.params.id}.svg"`)
      .header('X-Duong-Dan', url).send(svg);
  });

  // ======== Xuất dữ liệu mở (CSV mở bằng Excel, GeoJSON mở bằng QGIS) ========
  app.get<{ Params: { ten: string } }>('/xuat/:ten', {
    schema: {
      tags: ['Vận hành'], summary: 'Xuất dữ liệu đã đăng: diem.geojson, san-pham.csv, noi-dung.csv, diem.csv', ...bao,
      params: { type: 'object', required: ['ten'], properties: { ten: { type: 'string', enum: ['diem.geojson', 'diem.csv', 'san-pham.csv', 'noi-dung.csv'] } } },
    },
  }, async (req, reply) => {
    canVaiTro(nguoi(req), 'quan_tri_xa', 'duyet_noi_dung');
    const dv = donViCua(req);
    const ten = req.params.ten;
    reply.header('Content-Disposition', `attachment; filename="${dv.ma}-${ten}"`);
    if (ten.startsWith('diem')) {
      const rows = (await req.db.query(
        `SELECT x.id, x.loai, x.ten, a.ten AS ap, x.dia_chi, x.vi_do::float8 AS vi_do, x.kinh_do::float8 AS kinh_do, x.gio_mo_cua,
           CASE WHEN x.cong_khai_lien_he THEN x.lien_he ELSE '' END AS lien_he, x.mo_ta, x.nguon, x.ngay_duyet
         FROM diem x LEFT JOIN ap a ON a.id = x.ap_id WHERE x.trang_thai = 'da_duyet' ORDER BY x.id`)).rows;
      if (ten === 'diem.csv') return reply.type('text/csv; charset=utf-8').send(csv(Object.keys(rows[0] ?? { id: 0 }), rows));
      return reply.type('application/geo+json').send({
        type: 'FeatureCollection',
        features: rows.map(({ vi_do, kinh_do, ...p }) => ({ type: 'Feature', id: p.id, geometry: { type: 'Point', coordinates: [kinh_do, vi_do] }, properties: p })),
      });
    }
    if (ten === 'san-pham.csv') {
      const rows = (await req.db.query(
        `SELECT x.id, x.ten, x.chu_the, a.ten AS ap, x.hang_sao, x.nam_cong_nhan, x.mua_vu, x.gia_tham_khao,
           CASE WHEN x.cong_khai_lien_he THEN x.lien_he ELSE '' END AS lien_he, d.ten AS noi_ban, x.mo_ta, x.nguon, x.ngay_duyet
         FROM san_pham x LEFT JOIN ap a ON a.id = x.ap_id LEFT JOIN diem d ON d.id = x.diem_id WHERE x.trang_thai = 'da_duyet' ORDER BY x.id`)).rows;
      return reply.type('text/csv; charset=utf-8').send(csv(['id', 'ten', 'chu_the', 'ap', 'hang_sao', 'nam_cong_nhan', 'mua_vu', 'gia_tham_khao', 'lien_he', 'noi_ban', 'mo_ta', 'nguon', 'ngay_duyet'], rows));
    }
    const rows = (await req.db.query(
      `SELECT x.id, x.loai, x.tieu_de, coalesce(a.ten, 'Toàn xã') AS ap, x.tom_tat, x.ngay_duyet, x.lich_dang, x.lich_go, x.ai_ho_tro, x.nguon
       FROM noi_dung x LEFT JOIN ap a ON a.id = x.ap_id WHERE x.trang_thai = 'da_duyet' ORDER BY x.id`)).rows;
    return reply.type('text/csv; charset=utf-8').send(csv(['id', 'loai', 'tieu_de', 'ap', 'tom_tat', 'ngay_duyet', 'lich_dang', 'lich_go', 'ai_ho_tro', 'nguon'], rows));
  });
};
