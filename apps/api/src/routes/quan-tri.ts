import { tuyenTaiTep } from './tep.js';
import type { FastifyPluginAsync } from 'fastify';
import { canVaiTro } from '../auth.js';
import { donViCua } from '../don-vi.js';
import { LoiApi } from '../loi.js';
import { tuyenVanHanh } from './van-hanh.js';
import {
  dangKyTaiNguyen, ghiNhatKy, giaoDich, kiemPhamVi, laNguoiDuyet, nguoi, VAI_TRO_SOAN, type NguoiDungPhamVi,
} from './duyet-chung.js';
import {
  LOAI, LOAI_DIEM, apSchema, banSua, diemDauVao, diemQuanTriSchema, dsTrangDauVao, hoSoApDauVao, hoSoApSchema,
  idParams, keSachDauVao, keSachSchema, noiDungDauVao, noiDungQuanTriSchema, noiDungSuaDauVao, sanPhamDauVao, sanPhamQuanTriSchema, trangSachSchema,
} from './schema.js';

const NGUOI_GUI = `LEFT JOIN ap a ON a.id = x.ap_id LEFT JOIN nguoi_dung g ON g.id = x.nguoi_gui`;
const QUY_TRINH = `x.trang_thai, x.ly_do, x.nguoi_gui, g.ho_ten AS nguoi_gui_ten, x.nguoi_sua_cuoi, x.nguoi_duyet,
  x.ngay_duyet, x.ngay_tao, x.ngay_sua`;
export const COT_HO_SO_AP = `id, ma, ten, thu_tu, gioi_thieu, so_ho, so_dan, dia_chi_nvh, vi_do::float8 AS vi_do,
  kinh_do::float8 AS kinh_do, anh_bia, du_lieu_mau`;

function kiemLich(b: Record<string, unknown>) {
  if (b.lich_dang && b.lich_go && new Date(b.lich_go as string) <= new Date(b.lich_dang as string)) {
    throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Thời điểm gỡ phải sau thời điểm đăng');
  }
  if (b.loai === 'su_kien') {
    b.dia_diem ??= ''; b.ket_thuc ??= null;
    if (!b.bat_dau) throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Sự kiện cần có thời gian bắt đầu');
    if (b.ket_thuc && new Date(b.ket_thuc as string) < new Date(b.bat_dau as string)) {
      throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Thời gian kết thúc phải sau thời gian bắt đầu');
    }
  } else if (b.loai !== undefined) {
    // Chỉ sự kiện có thời gian diễn ra: loại khác bỏ các ô này để không hiện nhầm trong "Tuần này ở ấp".
    b.bat_dau = null; b.ket_thuc = null; b.dia_diem = '';
  }
  // Kệ, tác giả chỉ dùng cho sách; bản quản trị cũ không gửi thì để trống.
  b.tac_gia = typeof b.tac_gia === 'string' ? b.tac_gia.trim() : '';
  if (b.loai !== 'sach') b.ke_id = null;
  b.ke_id ??= null;
}

const MOT_DONG_VO_HINH = /^[\s\p{Cf}]+|[\s\p{Cf}]+$/gu;
/**
 * Chuẩn hóa phần giới thiệu điểm trước khi ghi: bỏ khoảng trắng thừa ở chú thích ảnh, dòng nổi bật trống, ngày không ghi giờ;
 * hai cột jsonb (ds_anh, gio_theo_ngay) chuyển thành chuỗi JSON (thư viện pg sẽ đổi mảng JS thành mảng PostgreSQL nếu để nguyên).
 */
export function chuanHoaGioiThieuDiem(b: Record<string, unknown>) {
  const sach = (v: unknown) => (typeof v === 'string' ? v.replace(MOT_DONG_VO_HINH, '') : '');
  if (Array.isArray(b.ds_anh)) {
    const ds = (b.ds_anh as { anh: string; chu_thich?: string; tac_gia?: string }[])
      .map((a) => ({ anh: a.anh, chu_thich: sach(a.chu_thich), tac_gia: sach(a.tac_gia) }))
      // Ảnh bìa đã hiện đầu tiên; ảnh trùng nhau chỉ giữ một.
      .filter((a, i, all) => a.anh !== b.anh_bia && all.findIndex((x) => x.anh === a.anh) === i);
    b.ds_anh = JSON.stringify(ds);
  }
  if (typeof b.noi_bat === 'string') {
    b.noi_bat = b.noi_bat.split(/\r?\n/).map((d) => d.replace(MOT_DONG_VO_HINH, '').replace(/^[-•*+]\s*/, '')).filter(Boolean).join('\n');
  }
  if (typeof b.duong_vao === 'string') b.duong_vao = b.duong_vao.replace(MOT_DONG_VO_HINH, '');
  if (b.gio_theo_ngay && typeof b.gio_theo_ngay === 'object') {
    const g = Object.fromEntries(Object.entries(b.gio_theo_ngay as Record<string, string>)
      .map(([k, v]) => [k, sach(v)]).filter(([, v]) => v).sort(([a], [c]) => Number(a) - Number(c)));
    b.gio_theo_ngay = Object.keys(g).length ? JSON.stringify(g) : null;
  }
}

export const tuyenQuanTri: FastifyPluginAsync = async (app) => {
  // Mọi tuyến quản trị cần đăng nhập và có vai trò; đồng bộ hồ sơ người dùng vào CSDL.
  app.addHook('onRequest', async (req) => {
    const nd = await app.xacThuc.donVi(req, donViCua(req).realm);
    if (nd.vaiTro.length === 0) throw new LoiApi(403, 'chua_phan_quyen', 'Tài khoản chưa được phân quyền trong hệ thống');
    let apId: number | null = null;
    if (nd.apMa) apId = (await req.db.query<{ id: number }>('SELECT id FROM ap WHERE ma = $1', [nd.apMa])).rows[0]?.id ?? null;
    await req.db.query(
      `INSERT INTO nguoi_dung (id, ho_ten, vai_tro, ap_id, lan_cuoi) VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (don_vi_id, id) DO UPDATE SET ho_ten = EXCLUDED.ho_ten, vai_tro = EXCLUDED.vai_tro, ap_id = EXCLUDED.ap_id, lan_cuoi = now()`,
      [nd.id, nd.hoTen, nd.vaiTro, apId]);
    req.nguoiDung = { ...nd, apId } as NguoiDungPhamVi;
  });

  const bao = { security: [{ oidc: [] }] };

  app.get('/toi', { schema: { tags: ['Quản trị'], summary: 'Tài khoản đang đăng nhập', ...bao } }, async (req) => {
    const nd = nguoi(req);
    const ap = nd.apId ? (await req.db.query('SELECT ten FROM ap WHERE id = $1', [nd.apId])).rows[0] : null;
    return { id: nd.id, ho_ten: nd.hoTen, vai_tro: nd.vaiTro, ap_ma: nd.apMa, ap_id: nd.apId, ap_ten: ap?.ten ?? null };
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
    const ap = await giaoDich(req.db, async (c) => {
      if ((await c.query('SELECT 1 FROM ap WHERE ma = $1', [req.body.ma])).rowCount) throw new LoiApi(409, 'trung_ma', 'Mã ấp đã tồn tại');
      const { rows } = await c.query('INSERT INTO ap (ma, ten, thu_tu) VALUES ($1, $2, $3) RETURNING id, ma, ten, thu_tu',
        [req.body.ma, req.body.ten, req.body.thu_tu]);
      await ghiNhatKy(c, nd.id, 'them_ap', `ap:${rows[0].id}`, null, rows[0]);
      return rows[0];
    });
    return reply.status(201).send(ap);
  });

  app.get<{ Params: { id: number } }>('/ap/:id', {
    schema: { tags: ['Quản trị'], summary: 'Hồ sơ ấp', params: idParams, response: { 200: hoSoApSchema }, ...bao },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, ...VAI_TRO_SOAN);
    kiemPhamVi(nd, req.params.id, 'Ấp');
    const row = (await req.db.query(`SELECT ${COT_HO_SO_AP} FROM ap WHERE id = $1`, [req.params.id])).rows[0];
    if (!row) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy ấp');
    return row;
  });

  // Hồ sơ ấp hiện công khai trên màn hình nên chỉ cấp xã sửa; cán bộ ấp đề xuất qua nội dung.
  app.put<{ Params: { id: number }; Body: Record<string, unknown> }>('/ap/:id', {
    schema: { tags: ['Quản trị'], summary: 'Sửa hồ sơ ấp', params: idParams, body: hoSoApDauVao, response: { 200: hoSoApSchema }, ...bao },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa', 'duyet_noi_dung');
    const b = req.body;
    if ((b.vi_do === null) !== (b.kinh_do === null)) throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Cần nhập đủ cả vĩ độ và kinh độ');
    return giaoDich(req.db, async (c) => {
      const cu = (await c.query(`SELECT ${COT_HO_SO_AP} FROM ap WHERE id = $1 FOR UPDATE`, [req.params.id])).rows[0];
      if (!cu) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy ấp');
      await c.query(`UPDATE ap SET ten = $2, thu_tu = $3, gioi_thieu = $4, so_ho = $5, so_dan = $6, dia_chi_nvh = $7,
        vi_do = $8, kinh_do = $9, anh_bia = $10, du_lieu_mau = du_lieu_mau AND $11::text LIKE 'du-lieu-mau:%' WHERE id = $1`,
        [cu.id, b.ten, b.thu_tu, b.gioi_thieu, b.so_ho, b.so_dan, b.dia_chi_nvh, b.vi_do, b.kinh_do, b.anh_bia, nd.id]);
      const sau = (await c.query(`SELECT ${COT_HO_SO_AP} FROM ap WHERE id = $1`, [cu.id])).rows[0];
      await ghiNhatKy(c, nd.id, 'sua_ap', `ap:${cu.id}`, cu, sau);
      return sau;
    });
  });

  // ---- Tổng quan: số liệu theo ấp, phạm vi theo tài khoản ----
  app.get('/tong-quan', {
    schema: { tags: ['Quản trị'], summary: 'Số liệu tổng quan theo ấp', ...bao },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, ...VAI_TRO_SOAN);
    const xa = laNguoiDuyet(nd);
    if (!xa && nd.apId === null) return { ap: [], tong: null };
    const dem = (bang: string) => `
      SELECT ap_id,
        count(*) FILTER (WHERE trang_thai = 'da_duyet') AS da_dang,
        count(*) FILTER (WHERE trang_thai = 'cho_duyet') AS cho_duyet,
        count(*) FILTER (WHERE trang_thai = 'tra_lai') AS tra_lai,
        count(*) FILTER (WHERE trang_thai = 'nhap') AS nhap
      FROM ${bang} GROUP BY ap_id`;
    const { rows } = await req.db.query(`
      WITH nd AS (${dem('noi_dung')}), d AS (${dem('diem')}), sp AS (${dem('san_pham')})
      SELECT a.id, a.ma, a.ten, a.so_ho, a.so_dan, (a.gioi_thieu <> '') AS co_gioi_thieu, (a.vi_do IS NOT NULL) AS co_vi_tri,
        coalesce(nd.da_dang, 0)::int AS noi_dung_da_dang, coalesce(d.da_dang, 0)::int AS diem_da_dang,
        coalesce(sp.da_dang, 0)::int AS san_pham_da_dang,
        (coalesce(nd.cho_duyet, 0) + coalesce(d.cho_duyet, 0) + coalesce(sp.cho_duyet, 0))::int AS cho_duyet,
        (coalesce(nd.tra_lai, 0) + coalesce(d.tra_lai, 0) + coalesce(sp.tra_lai, 0))::int AS tra_lai,
        (coalesce(nd.nhap, 0) + coalesce(d.nhap, 0) + coalesce(sp.nhap, 0))::int AS nhap,
        (SELECT max(ngay_sua) FROM noi_dung WHERE ap_id = a.id) AS cap_nhat_cuoi
      FROM ap a LEFT JOIN nd ON nd.ap_id = a.id LEFT JOIN d ON d.ap_id = a.id LEFT JOIN sp ON sp.ap_id = a.id
      WHERE $1::int IS NULL OR a.id = $1
      ORDER BY a.thu_tu, a.ten`, [xa ? null : nd.apId]);
    const toanXa = xa ? (await req.db.query(`
      SELECT (SELECT count(*) FROM noi_dung WHERE ap_id IS NULL AND trang_thai = 'da_duyet')::int AS noi_dung_chung,
        (SELECT count(*) FROM noi_dung WHERE trang_thai = 'cho_duyet')::int + (SELECT count(*) FROM diem WHERE trang_thai = 'cho_duyet')::int
          + (SELECT count(*) FROM san_pham WHERE trang_thai = 'cho_duyet')::int AS cho_duyet,
        (SELECT count(*) FROM noi_dung WHERE trang_thai = 'da_duyet')::int AS noi_dung_da_dang,
        (SELECT count(*) FROM noi_dung WHERE trang_thai = 'da_duyet' AND loai = 'sach')::int AS sach_da_dang,
        (SELECT count(*) FROM diem WHERE trang_thai = 'da_duyet')::int AS diem_da_dang,
        (SELECT count(*) FROM san_pham WHERE trang_thai = 'da_duyet')::int AS san_pham_da_dang,
        (SELECT count(*) FROM san_pham WHERE trang_thai = 'da_duyet' AND hang_sao IS NOT NULL)::int AS ocop_da_dang,
        (SELECT min(ngay_sua) FROM (SELECT ngay_sua FROM noi_dung WHERE trang_thai = 'cho_duyet'
          UNION ALL SELECT ngay_sua FROM diem WHERE trang_thai = 'cho_duyet'
          UNION ALL SELECT ngay_sua FROM san_pham WHERE trang_thai = 'cho_duyet') t) AS cho_lau_nhat`)).rows[0] : null;
    return { ap: rows, tong: toanXa };
  });

  // ---- Hàng chờ duyệt chung cho nội dung, điểm, sản phẩm ----
  app.get('/hang-cho', {
    schema: { tags: ['Quản trị'], summary: 'Hàng chờ duyệt (nội dung, điểm, sản phẩm), cũ nhất trước', ...bao },
  }, async (req) => {
    canVaiTro(nguoi(req), 'quan_tri_xa', 'duyet_noi_dung');
    const { rows } = await req.db.query(`
      SELECT * FROM (
        SELECT 'noi_dung' AS kieu, x.id, x.loai::text AS loai, x.tieu_de AS tieu_de, x.tom_tat AS tom_tat, x.ap_id, a.ten AS ap_ten,
          x.nguoi_gui, g.ho_ten AS nguoi_gui_ten, x.nguoi_sua_cuoi, x.ngay_sua, x.du_lieu_mau
          FROM noi_dung x ${NGUOI_GUI} WHERE x.trang_thai = 'cho_duyet'
        UNION ALL
        SELECT 'diem', x.id, x.loai::text, x.ten, left(x.mo_ta, 300), x.ap_id, a.ten, x.nguoi_gui, g.ho_ten, x.nguoi_sua_cuoi, x.ngay_sua, x.du_lieu_mau
          FROM diem x ${NGUOI_GUI} WHERE x.trang_thai = 'cho_duyet'
        UNION ALL
        SELECT 'san_pham', x.id, CASE WHEN x.hang_sao IS NULL THEN 'dac_san' ELSE 'ocop' END, x.ten, left(x.mo_ta, 300), x.ap_id, a.ten,
          x.nguoi_gui, g.ho_ten, x.nguoi_sua_cuoi, x.ngay_sua, x.du_lieu_mau
          FROM san_pham x ${NGUOI_GUI} WHERE x.trang_thai = 'cho_duyet'
      ) h ORDER BY ngay_sua ASC, id ASC LIMIT 300`);
    return rows;
  });

  // ---- Tài nguyên theo quy trình duyệt ----
  dangKyTaiNguyen(app, {
    duong: 'noi-dung', bang: 'noi_dung', ten: 'nội dung',
    chon: `x.id, x.loai, x.tieu_de, x.tom_tat, x.than_bai, x.ap_id, a.ma AS ap_ma, a.ten AS ap_ten, x.lich_dang, x.lich_go,
      x.ngon_ngu, x.ai_ho_tro, x.anh_bia, x.nguon, x.du_lieu_mau, x.bat_dau, x.ket_thuc, x.dia_diem, x.ke_id, x.tac_gia, x.kieu_sach,
      (SELECT count(*)::int FROM sach_trang s WHERE s.noi_dung_id = x.id) AS so_trang, ${QUY_TRINH}`,
    tu: `FROM noi_dung x ${NGUOI_GUI}`,
    cotGhi: ['loai', 'tieu_de', 'tom_tat', 'than_bai', 'ap_id', 'lich_dang', 'lich_go', 'ngon_ngu', 'ai_ho_tro', 'anh_bia', 'nguon', 'bat_dau', 'ket_thuc', 'dia_diem',
      'ke_id', 'tac_gia'],
    timTheo: 'x.tieu_de',
    dauVao: noiDungDauVao, dauVaoSua: noiDungSuaDauVao, schemaRa: noiDungQuanTriSchema,
    locThem: {
      loai: { schema: { type: 'string', enum: LOAI }, sql: 'x.loai = ?' },
      la_sach: { schema: { type: 'boolean' }, sql: "(x.loai = 'sach') = ?" },
    },
    kiemTra: kiemLich,
    // Kệ phải có trong tủ sách của xã (RLS đã lọc theo đơn vị).
    kiemGhi: async (c, _nd, b) => {
      if (b.ke_id != null && !(await c.query('SELECT 1 FROM ke_sach WHERE id = $1', [b.ke_id])).rowCount) {
        throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Kệ sách không còn, đề nghị chọn kệ khác');
      }
    },
  });

  dangKyTaiNguyen(app, {
    duong: 'diem', bang: 'diem', ten: 'điểm trên bản đồ',
    chon: `x.id, x.loai, x.ten, x.mo_ta, x.ap_id, a.ma AS ap_ma, a.ten AS ap_ten, x.dia_chi, x.vi_do::float8 AS vi_do,
      x.kinh_do::float8 AS kinh_do, x.gio_mo_cua, x.lien_he, x.cong_khai_lien_he, x.anh_bia, x.nguon, x.du_lieu_mau,
      x.ds_anh, x.noi_bat, x.phi_tham_quan, x.gui_xe, x.loi_xe_lan, x.gio_theo_ngay, x.duong_vao,
      x.chu_so_huu, (SELECT ho_ten FROM nguoi_dung WHERE id = x.chu_so_huu) AS chu_so_huu_ten, ${QUY_TRINH}`,
    tu: `FROM diem x ${NGUOI_GUI}`,
    cotGhi: ['loai', 'ten', 'mo_ta', 'ap_id', 'dia_chi', 'vi_do', 'kinh_do', 'gio_mo_cua', 'lien_he', 'cong_khai_lien_he', 'anh_bia', 'nguon',
      'ds_anh', 'noi_bat', 'phi_tham_quan', 'gui_xe', 'loi_xe_lan', 'gio_theo_ngay', 'duong_vao'],
    timTheo: 'x.ten',
    dauVao: diemDauVao, dauVaoSua: banSua(diemDauVao), schemaRa: diemQuanTriSchema,
    locThem: { loai: { schema: { type: 'string', enum: LOAI_DIEM }, sql: 'x.loai = ?' } },
    kiemTra: chuanHoaGioiThieuDiem,
  });

  dangKyTaiNguyen(app, {
    duong: 'san-pham', bang: 'san_pham', ten: 'sản phẩm',
    chon: `x.id, x.ten, x.chu_the, x.ap_id, a.ma AS ap_ma, a.ten AS ap_ten, x.diem_id, d.ten AS diem_ten, x.hang_sao,
      x.nam_cong_nhan, x.mua_vu, x.mo_ta, x.gia_tham_khao, x.lien_he, x.cong_khai_lien_he, x.anh_bia, x.nguon, x.du_lieu_mau,
      x.chu_so_huu, (SELECT ho_ten FROM nguoi_dung WHERE id = x.chu_so_huu) AS chu_so_huu_ten, ${QUY_TRINH}`,
    tu: `FROM san_pham x ${NGUOI_GUI} LEFT JOIN diem d ON d.id = x.diem_id`,
    cotGhi: ['ten', 'chu_the', 'ap_id', 'diem_id', 'hang_sao', 'nam_cong_nhan', 'mua_vu', 'mo_ta', 'gia_tham_khao', 'lien_he', 'cong_khai_lien_he', 'anh_bia', 'nguon'],
    timTheo: 'x.ten',
    dauVao: sanPhamDauVao, dauVaoSua: banSua(sanPhamDauVao), schemaRa: sanPhamQuanTriSchema,
    locThem: { ocop: { schema: { type: 'boolean' }, sql: '(x.hang_sao IS NOT NULL) = ?' } },
    kiemTra: (b) => {
      if (b.hang_sao != null && b.nam_cong_nhan == null) throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Sản phẩm có hạng sao OCOP cần năm công nhận');
    },
    // Điểm gắn kèm phải tồn tại và, với cán bộ ấp, thuộc ấp của sản phẩm. Cùng một thông báo cho mọi trường hợp để không dò được id.
    kiemGhi: async (c, nd, b) => {
      if (b.diem_id == null) return;
      const { rows } = await c.query<{ ap_id: number | null; trang_thai: string }>('SELECT ap_id, trang_thai FROM diem WHERE id = $1', [b.diem_id]);
      const d = rows[0];
      // Cán bộ ấp: điểm của ấp mình, hoặc điểm chung toàn xã đã đăng.
      if (!d || (!laNguoiDuyet(nd) && d.ap_id !== b.ap_id && !(d.ap_id === null && d.trang_thai === 'da_duyet'))) {
        throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Điểm gắn kèm không hợp lệ hoặc không thuộc ấp của sản phẩm');
      }
    },
  });

  // ---- Trang sách lật trang ----
  app.get<{ Params: { id: number } }>('/noi-dung/:id/trang', {
    schema: { tags: ['Quản trị'], summary: 'Các trang của sách', params: idParams, response: { 200: { type: 'array', items: trangSachSchema } }, ...bao },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, ...VAI_TRO_SOAN);
    const s = (await req.db.query('SELECT ap_id FROM noi_dung WHERE id = $1', [req.params.id])).rows[0];
    if (!s) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy nội dung');
    kiemPhamVi(nd, s.ap_id, 'Sách');
    return (await req.db.query('SELECT so_trang, tieu_de, noi_dung, anh, chu_thich FROM sach_trang WHERE noi_dung_id = $1 ORDER BY so_trang', [req.params.id])).rows;
  });

  // Sách từ PDF: tới 500 trang, mỗi trang tới 5.000 chữ lấy từ PDF, nên nhận thân lớn hơn mặc định 1 MB.
  app.put<{ Params: { id: number }; Querystring: { kieu_sach?: 'soan' | 'anh' }; Body: { tieu_de: string; noi_dung: string; anh: string | null; chu_thich: string }[] }>('/noi-dung/:id/trang', {
    bodyLimit: 8 * 1024 * 1024,
    schema: {
      tags: ['Quản trị'], summary: 'Thay toàn bộ trang của sách (đánh số lại từ 1); kieu_sach=anh: mỗi trang là một ảnh (từ PDF)',
      params: idParams, body: dsTrangDauVao, ...bao,
      querystring: { type: 'object', additionalProperties: false, properties: { kieu_sach: { type: 'string', enum: ['soan', 'anh'] } } },
    },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, ...VAI_TRO_SOAN);
    return giaoDich(req.db, async (c) => {
      const s = (await c.query('SELECT id, ap_id, loai, trang_thai FROM noi_dung WHERE id = $1 FOR UPDATE', [req.params.id])).rows[0];
      if (!s) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy nội dung');
      kiemPhamVi(nd, s.ap_id, 'Sách');
      if (s.loai !== 'sach') throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Chỉ nội dung loại Sách mới có trang');
      const choSua = laNguoiDuyet(nd) ? ['nhap', 'tra_lai', 'go'] : ['nhap', 'tra_lai'];
      if (!choSua.includes(s.trang_thai)) throw new LoiApi(409, 'sai_trang_thai', 'Sách ở trạng thái này không sửa được');
      const truoc = (await c.query('SELECT count(*)::int AS so_trang FROM sach_trang WHERE noi_dung_id = $1', [s.id])).rows[0];
      await c.query('DELETE FROM sach_trang WHERE noi_dung_id = $1', [s.id]);
      for (const [i, tr] of req.body.entries()) {
        await c.query('INSERT INTO sach_trang (noi_dung_id, so_trang, tieu_de, noi_dung, anh, chu_thich) VALUES ($1, $2, $3, $4, $5, $6)',
          [s.id, i + 1, tr.tieu_de, tr.noi_dung, tr.anh ?? null, tr.chu_thich ?? '']);
      }
      const kieu = req.query.kieu_sach;
      if (kieu === 'anh' && req.body.some((tr) => !tr.anh)) throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Sách dạng ảnh trang: trang nào cũng cần có ảnh');
      await c.query(`UPDATE noi_dung SET nguoi_sua_cuoi = $2, ngay_sua = now(), du_lieu_mau = du_lieu_mau AND $2::text LIKE 'du-lieu-mau:%',
        kieu_sach = coalesce($3, kieu_sach) WHERE id = $1`, [s.id, nd.id, kieu ?? null]);
      await ghiNhatKy(c, nd.id, 'sua_trang', `noi_dung:${s.id}`, truoc, { so_trang: req.body.length, ...(kieu ? { kieu_sach: kieu } : {}) });
      return { so_trang: req.body.length };
    });
  });

  // ---- Kệ sách: mọi vai trò soạn xem được (để chọn kệ), chỉ quản trị xã thêm, sửa, xóa ----
  const COT_KE = `k.id, k.ten, k.thu_tu, (SELECT count(*)::int FROM noi_dung n WHERE n.ke_id = k.id) AS so_sach`;
  app.get('/ke-sach', {
    schema: { tags: ['Quản trị'], summary: 'Các kệ của tủ sách', response: { 200: { type: 'array', items: keSachSchema } }, ...bao },
  }, async (req) => {
    canVaiTro(nguoi(req), ...VAI_TRO_SOAN);
    return (await req.db.query(`SELECT ${COT_KE} FROM ke_sach k ORDER BY k.thu_tu, k.id`)).rows;
  });
  const tenKe = (ten: string) => {
    const t = ten.trim().replace(/\s+/g, ' ');
    if (t.length < 2 || t.length > 60) throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Tên kệ cần từ 2 đến 60 ký tự');
    return t;
  };
  const trungTen = (e: unknown) => {
    if ((e as { code?: string }).code === '23505') throw new LoiApi(409, 'trung_ten', 'Đã có kệ trùng tên');
    throw e;
  };
  app.post<{ Body: { ten: string; thu_tu: number } }>('/ke-sach', {
    schema: { tags: ['Quản trị'], summary: 'Thêm kệ sách', body: keSachDauVao, response: { 201: keSachSchema }, ...bao },
  }, async (req, reply) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa');
    const ke = await giaoDich(req.db, async (c) => {
      if (Number((await c.query('SELECT count(*) AS n FROM ke_sach')).rows[0].n) >= 30) throw new LoiApi(400, 'qua_nhieu', 'Tủ sách tối đa 30 kệ');
      const { rows } = await c.query('INSERT INTO ke_sach (ten, thu_tu) VALUES ($1, $2) RETURNING id', [tenKe(req.body.ten), req.body.thu_tu]).catch(trungTen);
      const moi = (await c.query(`SELECT ${COT_KE} FROM ke_sach k WHERE k.id = $1`, [rows[0].id])).rows[0];
      await ghiNhatKy(c, nd.id, 'them_ke_sach', `ke_sach:${moi.id}`, null, moi);
      return moi;
    });
    return reply.status(201).send(ke);
  });
  app.put<{ Params: { id: number }; Body: { ten: string; thu_tu: number } }>('/ke-sach/:id', {
    schema: { tags: ['Quản trị'], summary: 'Đổi tên, thứ tự kệ sách', params: idParams, body: keSachDauVao, response: { 200: keSachSchema }, ...bao },
  }, async (req) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa');
    return giaoDich(req.db, async (c) => {
      const cu = (await c.query(`SELECT ${COT_KE} FROM ke_sach k WHERE k.id = $1 FOR UPDATE`, [req.params.id])).rows[0];
      if (!cu) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy kệ sách');
      await c.query('UPDATE ke_sach SET ten = $2, thu_tu = $3 WHERE id = $1', [cu.id, tenKe(req.body.ten), req.body.thu_tu]).catch(trungTen);
      const sau = (await c.query(`SELECT ${COT_KE} FROM ke_sach k WHERE k.id = $1`, [cu.id])).rows[0];
      await ghiNhatKy(c, nd.id, 'sua_ke_sach', `ke_sach:${cu.id}`, cu, sau);
      return sau;
    });
  });
  app.delete<{ Params: { id: number } }>('/ke-sach/:id', {
    schema: { tags: ['Quản trị'], summary: 'Xóa kệ sách (sách trên kệ chuyển về "Sách khác", không xóa sách)', params: idParams, ...bao },
  }, async (req, reply) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa');
    await giaoDich(req.db, async (c) => {
      const cu = (await c.query(`SELECT ${COT_KE} FROM ke_sach k WHERE k.id = $1 FOR UPDATE`, [req.params.id])).rows[0];
      if (!cu) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy kệ sách');
      // Báo màn hình tại ấp đồng bộ lại các sách vừa rời kệ (ngay_sua đổi), không đụng trạng thái duyệt.
      await c.query('UPDATE noi_dung SET ke_id = NULL, ngay_sua = now() WHERE ke_id = $1', [cu.id]);
      await c.query('DELETE FROM ke_sach WHERE id = $1', [cu.id]);
      await ghiNhatKy(c, nd.id, 'xoa_ke_sach', `ke_sach:${cu.id}`, cu, null);
    });
    return reply.status(204).send();
  });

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
    const { rows } = await req.db.query(
      `SELECT k.id, k.thoi_diem, k.nguoi, d.ho_ten AS nguoi_ten, k.hanh_dong, k.doi_tuong
         ${doi_tuong ? ', k.truoc, k.sau' : ''}
       FROM nhat_ky k LEFT JOIN nguoi_dung d ON d.id = k.nguoi
       WHERE $1::text IS NULL OR k.doi_tuong = $1 ORDER BY k.thoi_diem DESC, k.id DESC LIMIT $2`,
      [doi_tuong ?? null, so_luong]);
    return rows;
  });

  // Vận hành: màn hình, lịch phát, giao diện, thống kê, tuyến, đề nghị OCOP, QR, xuất dữ liệu.
  await app.register(tuyenVanHanh);
  await app.register(tuyenTaiTep);
};
