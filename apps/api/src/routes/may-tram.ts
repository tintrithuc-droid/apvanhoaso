import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { donViCua } from '../don-vi.js';
import { LoiApi } from '../loi.js';
import { giaoDich } from './duyet-chung.js';

/** Bảng chữ cho mã kích hoạt: bỏ các ký tự dễ nhầm (0/O, 1/I/L). */
const CHU_MA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const bam = (s: string) => createHash('sha256').update(s).digest('hex');
/** Mã kích hoạt 8 ký tự dạng XXXX-XXXX (khoảng 8,5·10^11 khả năng), dùng một lần, có hạn. */
export function taoMaKichHoat(): string {
  // Lấy mẫu loại bỏ (bỏ byte ≥ 248 = 8·31) để mọi ký tự có xác suất như nhau.
  let s = '';
  while (s.length < 8) for (const x of randomBytes(16)) if (x < 248 && s.length < 8) s += CHU_MA[x % CHU_MA.length];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}
export const chuanHoaMa = (ma: string) => ma.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(.{4})(.{4})$/, '$1-$2');

/** Cấu hình mặc định của màn hình; quản trị ghi đè từng khóa. */
export const CAU_HINH_MAC_DINH = {
  nhan_biet: {
    nguon: 'radar', khoang_cach_m: 1.5, giu_giay: 45, do_nhay: 5,   // nguon: radar | camera | tat
    // Kết nối radar: rỗng/0 = màn hình tự dò (cổng serial trên bo, rồi USB; 9600/115200/256000 baud; LD2410/dòng chữ/mẫu hex).
    cong: '', baud: 0, giao_thuc: 'tu_dong', lenh_hoi_hex: '', chu_ky_hoi_ms: 1000, mau_co_hex: '', mau_khong_hex: '',
  },
  cho_sau_giay: 90,          // không có ai và không chạm trong khoảng này thì về chế độ chờ
  gio_bat: '06:00',
  gio_tat: '21:30',
  am_luong: 60,
  doc_tu_dong: false,        // tự đọc to tiêu đề khi có người đến
  giao_dien: null as string | null,   // null = theo ấp, rồi theo xã
  // Thang tương tác 5 tầng (Kịch bản thử nghiệm thực tế, mục II). Cần ứng dụng màn hình 1.3.0 báo khoảng cách liên tục;
  // ứng dụng cũ chỉ báo có/không có người nên màn hình tự dùng cách cũ (có người là mời).
  tuong_tac: {
    bat: true,
    vung_xa_m: 4, vung_gan_m: 1.2, o_yen_giay: 2, giu_sau_roi_giay: 10,
    tam_biet_giay: 30, hien_tam_biet_giay: 5, nghi_sau_giay: 30, giam_sang: true,
    chao_cach_phut: 3, dong_nguoi_phut: 5, het_dong_nguoi_phut: 10,
    nhat_ky_thu: false,      // chế độ thử nghiệm: ghi nhật ký sự kiện chi tiết (không hình ảnh), giữ 30 ngày
    luan_phien_cho: false,   // luân phiên kiểu nội dung chờ A/B/C theo ngày
  },
};
export type CauHinhManHinh = typeof CAU_HINH_MAC_DINH;

export function hopNhatCauHinh(rieng: Record<string, unknown> | null | undefined): CauHinhManHinh {
  const r = (rieng ?? {}) as Partial<CauHinhManHinh>;
  return {
    ...CAU_HINH_MAC_DINH, ...r,
    nhan_biet: { ...CAU_HINH_MAC_DINH.nhan_biet, ...(r.nhan_biet ?? {}) },
    tuong_tac: { ...CAU_HINH_MAC_DINH.tuong_tac, ...(r.tuong_tac ?? {}) },
  };
}

interface ManHinh { id: number; ap_id: number | null; ten: string; cau_hinh: Record<string, unknown> }
declare module 'fastify' {
  interface FastifyRequest { manHinh?: ManHinh }
}

const COT_ND = `n.id, n.loai, n.tieu_de, n.tom_tat, n.than_bai, n.ap_id, n.lich_dang, n.lich_go, n.ngon_ngu, n.ai_ho_tro, n.anh_bia,
  n.nguon, n.ngay_duyet, n.ngay_sua, n.bat_dau, n.ket_thuc, n.dia_diem, n.ke_id, n.tac_gia, n.kieu_sach`;
const LIEN_HE = `CASE WHEN x.cong_khai_lien_he THEN x.lien_he ELSE NULL END AS lien_he`;

/** Gói đồng bộ cho một màn hình (id 0 = màn hình giả lập của môi trường thử radar: không ghi gì vào CSDL). */
async function goiDongBo(req: FastifyRequest, mh: ManHinh, tu: string) {
  const dv = donViCua(req);
  // Lùi mốc 2 phút để không lỡ bản ghi của giao dịch chốt muộn; máy ghi đè theo id nên nhận lặp không sao.
  const moc = (await req.db.query<{ moc: string }>(`SELECT (now() - interval '2 minutes') AS moc`)).rows[0]!.moc;
  const ap = (await req.db.query(
    `SELECT id, ma, ten, thu_tu, gioi_thieu, so_ho, so_dan, dia_chi_nvh, vi_do::float8 AS vi_do, kinh_do::float8 AS kinh_do,
       anh_bia, giao_dien FROM ap ORDER BY thu_tu, ten`)).rows;
  // Giả lập (công khai) chỉ lấy bài đang trong thời gian đăng, như trang điện thoại; màn hình thật nhận cả bài hẹn giờ để tự hiện đúng lúc.
  const phamViNd = `n.trang_thai = 'da_duyet' AND (n.ap_id IS NULL OR n.ap_id = $1)`
    + (mh.id > 0 ? '' : ` AND (n.lich_dang IS NULL OR n.lich_dang <= now()) AND (n.lich_go IS NULL OR n.lich_go > now())`);
  const noiDung = (await req.db.query(`SELECT ${COT_ND} FROM noi_dung n WHERE ${phamViNd} AND n.ngay_sua > $2`, [mh.ap_id, tu])).rows;
  const sachIds = noiDung.filter((n) => n.loai === 'sach').map((n) => n.id);
  const trangSach = sachIds.length
    ? (await req.db.query('SELECT noi_dung_id, so_trang, tieu_de, noi_dung, anh, chu_thich FROM sach_trang WHERE noi_dung_id = ANY($1) ORDER BY noi_dung_id, so_trang', [sachIds])).rows
    : [];
  const diem = (await req.db.query(
    `SELECT x.id, x.loai, x.ten, x.mo_ta, x.ap_id, x.dia_chi, x.vi_do::float8 AS vi_do, x.kinh_do::float8 AS kinh_do, x.gio_mo_cua,
       x.anh_bia, x.ngay_sua, ${LIEN_HE}, x.ds_anh, x.noi_bat, x.phi_tham_quan, x.gui_xe, x.loi_xe_lan, x.gio_theo_ngay, x.duong_vao, x.nguon, x.ngay_duyet AS ngay_cap_nhat
     FROM diem x WHERE x.trang_thai = 'da_duyet' AND x.ngay_sua > $1`, [tu])).rows;
  const sanPham = (await req.db.query(
    `SELECT x.id, x.ten, x.chu_the, x.ap_id, x.diem_id, x.hang_sao, x.nam_cong_nhan, x.mua_vu, x.mo_ta, x.gia_tham_khao, x.anh_bia,
       x.ngay_sua, ${LIEN_HE} FROM san_pham x WHERE x.trang_thai = 'da_duyet' AND x.ngay_sua > $1`, [tu])).rows;
  const tuyen = (await req.db.query(
    `SELECT id, ten, mo_ta, ap_id, ds_diem, thoi_luong, thu_tu, ngay_sua FROM tuyen WHERE cong_khai AND ngay_sua > $1`, [tu])).rows;
  const lichPhat = (await req.db.query(
    `SELECT id, ten, tu_ngay::text AS tu_ngay, den_ngay::text AS den_ngay, to_char(gio_bat_dau, 'HH24:MI') AS gio_bat_dau,
       to_char(gio_ket_thuc, 'HH24:MI') AS gio_ket_thuc, ngay_trong_tuan, noi_dung_ids, che_do, uu_tien, khung_hop
     FROM lich_phat WHERE bat AND (ap_id IS NULL OR ap_id = $1) AND (den_ngay IS NULL OR den_ngay >= current_date)
     ORDER BY uu_tien DESC, id`, [mh.ap_id])).rows;
  // Kệ sách: ít dòng nên gửi đủ mỗi lần (đổi tên, thứ tự kệ không làm đổi ngay_sua của sách).
  const keSach = (await req.db.query('SELECT id, ten, thu_tu FROM ke_sach ORDER BY thu_tu, id')).rows;
  const ndCongKhai = new Set(noiDung.map((n) => Number(n.id)));
  // Giả lập: lịch phát chỉ giữ id bài đang công khai (không lộ id bài hẹn giờ).
  const lichPhatTra = mh.id > 0 ? lichPhat : lichPhat.map((l) => ({ ...l, noi_dung_ids: (l.noi_dung_ids as number[]).filter((x) => ndCongKhai.has(Number(x))) }));
  const ids = async (sql: string, ts: unknown[] = []) => (await req.db.query<{ id: string }>(sql, ts)).rows.map((r) => Number(r.id));
  const conLai = {
    noi_dung: await ids(`SELECT n.id FROM noi_dung n WHERE ${phamViNd}`, [mh.ap_id]),
    diem: await ids(`SELECT id FROM diem WHERE trang_thai = 'da_duyet'`),
    san_pham: await ids(`SELECT id FROM san_pham WHERE trang_thai = 'da_duyet'`),
    tuyen: await ids('SELECT id FROM tuyen WHERE cong_khai'),
  };
  if (mh.id > 0) await req.db.query('UPDATE man_hinh SET lan_dong_bo_cuoi = now() WHERE id = $1', [mh.id]);
  const apCuaMay = ap.find((a) => a.id === mh.ap_id);
  return {
    moc,
    don_vi: { ma: dv.ma, ten: dv.ten, loai: dv.loai, ten_goi_co_so: dv.ten_goi_co_so, logo: dv.logo, phan_he: dv.phan_he },
    man_hinh: { id: mh.id, ten: mh.ten, ap_id: mh.ap_id },
    cau_hinh: hopNhatCauHinh(mh.cau_hinh),
    giao_dien: (mh.cau_hinh as { giao_dien?: string }).giao_dien ?? apCuaMay?.giao_dien ?? dv.giao_dien,
    ap, noi_dung: noiDung, trang_sach: trangSach, ke_sach: keSach, diem, san_pham: sanPham, tuyen, lich_phat: lichPhatTra, con_lai: conLai,
  };
}

const GIO = 60 * 60_000;
/** Số lần nhập sai mã kích hoạt tối đa mỗi giờ của một đơn vị (mọi IP); vượt thì tạm khóa kích hoạt của đơn vị 1 giờ. */
const SAI_TOI_DA_MOI_GIO = 30;
const saiKichHoat = new Map<string, { tu: number; lan: number }>();

export const tuyenMayTram: FastifyPluginAsync<{ giongDocUrl?: string }> = async (app, tuyChon) => {
  const tag = { tags: ['Màn hình tại ấp'] };

  // Kích hoạt bằng mã do quản trị cấp: trả khóa thiết bị (chỉ hiện một lần).
  app.post<{ Body: { ma_kich_hoat: string; thiet_bi?: Record<string, string> } }>('/kich-hoat', {
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    schema: {
      ...tag, summary: 'Kích hoạt màn hình bằng mã do quản trị cấp',
      body: {
        type: 'object', additionalProperties: false, required: ['ma_kich_hoat'],
        properties: {
          ma_kich_hoat: { type: 'string', minLength: 8, maxLength: 12 },
          thiet_bi: {
            type: 'object', additionalProperties: false,
            properties: {
              model: { type: 'string', maxLength: 100 }, android: { type: 'string', maxLength: 20 },
              phien_ban_ung_dung: { type: 'string', maxLength: 30 }, ma_may: { type: 'string', maxLength: 100 },
            },
          },
        },
      },
    },
  }, async (req) => {
    const dvKh = donViCua(req);
    const sai = saiKichHoat.get(dvKh.ma);
    if (sai && sai.tu > Date.now() - GIO && sai.lan >= SAI_TOI_DA_MOI_GIO) {
      throw new LoiApi(429, 'tam_khoa_kich_hoat', 'Kích hoạt của đơn vị tạm khóa do nhập sai quá nhiều lần. Thử lại sau 1 giờ.');
    }
    const ma = chuanHoaMa(req.body.ma_kich_hoat);
    const khoa = randomBytes(32).toString('base64url');
    const kq = await giaoDich(req.db, async (c) => {
      const mh = (await c.query<ManHinh>(
        `SELECT id, ap_id, ten, cau_hinh FROM man_hinh
         WHERE ma_kich_hoat_bam = $1 AND han_kich_hoat > now() AND trang_thai <> 'vo_hieu' FOR UPDATE`, [bam(ma)])).rows[0];
      if (!mh) {
        // Đếm lần sai theo đơn vị (mọi địa chỉ IP cộng lại): chặn dò mã bằng nhiều máy.
        const cu = saiKichHoat.get(dvKh.ma);
        saiKichHoat.set(dvKh.ma, cu && cu.tu > Date.now() - GIO ? { tu: cu.tu, lan: cu.lan + 1 } : { tu: Date.now(), lan: 1 });
        req.log.warn({ don_vi: dvKh.ma }, 'Kích hoạt màn hình sai mã');
      }
      if (!mh) throw new LoiApi(400, 'ma_khong_hop_le', 'Mã kích hoạt không đúng hoặc đã hết hạn. Đề nghị quản trị cấp mã mới.');
      await c.query(
        `UPDATE man_hinh SET khoa_bam = $2, ma_kich_hoat_bam = NULL, han_kich_hoat = NULL, trang_thai = 'hoat_dong',
           thiet_bi = $3, lan_bao_cuoi = now() WHERE id = $1`, [mh.id, bam(khoa), JSON.stringify(req.body.thiet_bi ?? {})]);
      await c.query(`INSERT INTO nhat_ky (nguoi, hanh_dong, doi_tuong, sau) VALUES ('may-tram', 'kich_hoat_man_hinh', $1, $2)`,
        [`man_hinh:${mh.id}`, JSON.stringify(req.body.thiet_bi ?? {})]);
      return mh;
    });
    const dv = donViCua(req);
    return { khoa, man_hinh: { id: kq.id, ten: kq.ten, ap_id: kq.ap_id }, don_vi: { ma: dv.ma, ten: dv.ten }, cau_hinh: hopNhatCauHinh(kq.cau_hinh) };
  });

  // Các tuyến còn lại: xác thực bằng khóa thiết bị.
  const xacThucMay = async (req: FastifyRequest) => {
    const h = req.headers.authorization ?? '';
    const m = /^May-Tram ([A-Za-z0-9_-]{43})$/.exec(h);
    if (!m) throw new LoiApi(401, 'chua_xac_thuc', 'Thiếu khóa thiết bị');
    const b = bam(m[1]!);
    const mh = (await req.db.query<ManHinh & { khoa_bam: string }>(
      `SELECT id, ap_id, ten, cau_hinh, khoa_bam FROM man_hinh WHERE khoa_bam = $1 AND trang_thai = 'hoat_dong'`, [b])).rows[0];
    if (!mh || !timingSafeEqual(Buffer.from(mh.khoa_bam), Buffer.from(b))) {
      throw new LoiApi(401, 'chua_xac_thuc', 'Khóa thiết bị không hợp lệ hoặc màn hình đã bị vô hiệu');
    }
    req.manHinh = mh;
  };
  const mayCua = (req: FastifyRequest) => req.manHinh!;

  // Đồng bộ: nội dung của ấp + nội dung chung của xã, toàn bộ điểm/sản phẩm/tuyến đã đăng, lịch phát.
  // "tu" là mốc lần trước; "con_lai" là danh sách id còn hiệu lực để máy xóa bản ghi đã gỡ hoặc đã xóa.
  app.get<{ Querystring: { tu?: string } }>('/dong-bo', {
    onRequest: xacThucMay,
    schema: {
      ...tag, summary: 'Đồng bộ nội dung cho màn hình (theo mốc thời gian)',
      querystring: { type: 'object', additionalProperties: false, properties: { tu: { type: 'string', format: 'date-time' } } },
    },
  }, async (req) => {
    return goiDongBo(req, mayCua(req), req.query.tu ?? '1970-01-01T00:00:00Z');
  });

  // Môi trường thử radar: dữ liệu như một màn hình đặt tại ấp, chỉ gồm nội dung đã công khai; không cần mã kích hoạt.
  app.get<{ Querystring: { ap_id?: number } }>('/gia-lap', {
    config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    schema: {
      ...tag, summary: 'Dữ liệu cho màn hình giả lập (môi trường thử radar)',
      querystring: { type: 'object', additionalProperties: false, properties: { ap_id: { type: 'integer', minimum: 1 } } },
    },
  }, async (req) => {
    const apId = req.query.ap_id ?? (await req.db.query<{ id: number }>('SELECT id FROM ap ORDER BY thu_tu, ten LIMIT 1')).rows[0]?.id ?? null;
    return goiDongBo(req, { id: 0, ap_id: apId, ten: 'Màn hình giả lập', cau_hinh: {} }, '1970-01-01T00:00:00Z');
  });

  // Báo tình trạng định kỳ (mỗi phút) và nhận lệnh đang chờ.
  app.post<{ Body: Record<string, unknown> }>('/bao-tinh-trang', {
    onRequest: xacThucMay,
    schema: {
      ...tag, summary: 'Màn hình báo tình trạng, nhận lệnh từ xa',
      body: {
        type: 'object', additionalProperties: false,
        properties: {
          phien_ban_ung_dung: { type: 'string', maxLength: 30 },
          dung_luong_trong_mb: { type: 'integer', minimum: 0 },
          man_hinh_bat: { type: 'boolean' },
          cam_bien: {
            type: 'object', additionalProperties: false,
            properties: {
              nguon: { type: 'string', enum: ['radar', 'camera', 'tat'] }, ket_noi: { type: 'boolean' }, loi: { type: 'string', maxLength: 200 },
              mo_ta: { type: 'string', maxLength: 120 },   // cổng, baud, giao thức đang dùng, ví dụ "ttyS3 · 9600 · mau_hex"
            },
          },
          lan_dong_bo: { type: 'string', maxLength: 40 },
          so_muc_ngoai_tuyen: { type: 'integer', minimum: 0 },
          webview: { type: 'string', maxLength: 100 },           // phiên bản trình duyệt hệ thống của màn hình
          loi_chinh_sach: { type: 'string', maxLength: 300 },    // chính sách thiết bị chưa áp dụng được (ROM không hỗ trợ)
          giong_doc: { type: 'string', maxLength: 40 },          // bộ đọc thành tiếng của ứng dụng: san_sang, khong_co_giong_viet…
        },
      },
    },
  }, async (req) => {
    const mh = mayCua(req);
    return giaoDich(req.db, async (c) => {
      await c.query('UPDATE man_hinh SET tinh_trang = tinh_trang || $2::jsonb, lan_bao_cuoi = now() WHERE id = $1', [mh.id, JSON.stringify(req.body)]);
      await c.query(`UPDATE lenh_man_hinh SET trang_thai = 'het_han' WHERE man_hinh_id = $1 AND trang_thai = 'cho' AND ngay_tao < now() - interval '1 day'`, [mh.id]);
      const lenh = (await c.query(
        `UPDATE lenh_man_hinh SET trang_thai = 'da_nhan', ngay_nhan = now()
         WHERE id IN (SELECT id FROM lenh_man_hinh WHERE man_hinh_id = $1 AND trang_thai = 'cho' ORDER BY id LIMIT 10 FOR UPDATE)
         RETURNING id, lenh, tham_so`, [mh.id])).rows;
      return { lenh: lenh.sort((a, b) => Number(a.id) - Number(b.id)), cau_hinh: hopNhatCauHinh(mh.cau_hinh) };
    });
  });

  // Đọc thành tiếng bằng máy đọc của máy chủ (Piper, infra/giong-doc), cho màn hình không có giọng tiếng Việt cài sẵn.
  // Chỉ màn hình đã kích hoạt mới gọi được; chữ không đi ra ngoài máy chủ. Trả audio/wav.
  app.post<{ Body: { van_ban: string; toc_do?: number } }>('/giong-doc', {
    onRequest: xacThucMay,
    config: { rateLimit: { max: 120, timeWindow: '1 minute' } },
    schema: {
      ...tag, summary: 'Máy chủ đọc thành tiếng một đoạn chữ (âm thanh WAV)',
      body: {
        type: 'object', additionalProperties: false, required: ['van_ban'],
        properties: { van_ban: { type: 'string', minLength: 1, maxLength: 1500 }, toc_do: { type: 'number', minimum: 0.7, maximum: 1.5 } },
      },
    },
  }, async (req, reply) => {
    const goc = tuyChon.giongDocUrl;
    if (!goc) throw new LoiApi(503, 'chua_co_may_doc', 'Máy chủ chưa bật máy đọc tiếng Việt');
    let r: Response;
    try {
      r = await fetch(`${goc.replace(/\/$/, '')}/doc`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ van_ban: req.body.van_ban, toc_do: req.body.toc_do ?? 0.95 }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new LoiApi(503, 'may_doc_khong_tra_loi', 'Máy đọc tiếng Việt không trả lời');
    }
    if (!r.ok) throw new LoiApi(502, 'may_doc_loi', 'Máy đọc tiếng Việt báo lỗi');
    const am = Buffer.from(await r.arrayBuffer());
    return reply.header('Content-Type', 'audio/wav').header('Cache-Control', 'private, max-age=86400').send(am);
  });

  app.post<{ Params: { id: number }; Body: { thanh_cong: boolean; ghi_chu?: string } }>('/lenh/:id/ket-qua', {
    onRequest: xacThucMay,
    schema: {
      ...tag, summary: 'Báo kết quả thực hiện lệnh',
      params: { type: 'object', required: ['id'], properties: { id: { type: 'integer', minimum: 1 } } },
      body: {
        type: 'object', additionalProperties: false, required: ['thanh_cong'],
        properties: { thanh_cong: { type: 'boolean' }, ghi_chu: { type: 'string', maxLength: 500 } },
      },
    },
  }, async (req) => {
    const r = await req.db.query(
      `UPDATE lenh_man_hinh SET trang_thai = $3, ghi_chu = $4, ngay_xong = now()
       WHERE id = $1 AND man_hinh_id = $2 AND trang_thai = 'da_nhan'`,
      [req.params.id, mayCua(req).id, req.body.thanh_cong ? 'xong' : 'loi', req.body.ghi_chu ?? null]);
    if (!r.rowCount) throw new LoiApi(404, 'khong_tim_thay', 'Không có lệnh đang thực hiện với mã này');
    return { ok: true };
  });

  // Thống kê gộp theo ngày từ màn hình (đếm, không có dữ liệu cá nhân).
  app.post<{ Body: { muc: { ngay: string; loai: string; doi_tuong_id?: number; so_luong: number }[] } }>('/thong-ke', {
    onRequest: xacThucMay,
    schema: {
      ...tag, summary: 'Gửi số lượt theo ngày (gộp trên máy)',
      body: {
        type: 'object', additionalProperties: false, required: ['muc'],
        properties: {
          muc: {
            type: 'array', maxItems: 500,
            items: {
              type: 'object', additionalProperties: false, required: ['ngay', 'loai', 'so_luong'],
              properties: {
                ngay: { type: 'string', format: 'date' },
                loai: { type: 'string', enum: ['co_nguoi_den', 'dung_lai', 'luot_cham', 'xem_noi_dung', 'xem_diem', 'xem_san_pham', 'nghe_doc', 'luu_mang_ve', 'lat_trang'] },
                doi_tuong_id: { type: 'integer', minimum: 0 },
                so_luong: { type: 'integer', minimum: 0, maximum: 100000 },
              },
            },
          },
        },
      },
    },
  }, async (req) => {
    const mh = mayCua(req);
    await ghiThongKe(req.db, req.body.muc.map((m) => ({ ...m, ap_id: mh.ap_id ?? 0, nguon: 'man_hinh' })), 31);
    return { ok: true, so_muc: req.body.muc.length };
  });

  // Nhật ký cảm biến của chế độ thử nghiệm: thời điểm, sự kiện, tầng, khoảng cách (không hình ảnh, không dữ liệu cá nhân).
  // Chỉ nhận khi quản trị bật "nhật ký thử nghiệm" cho màn hình; giữ 30 ngày.
  app.post<{ Body: { su_kien: { luc: string; su_kien: string; tang: number; khoang_cach_m: number | null }[] } }>('/nhat-ky-cam-bien', {
    onRequest: xacThucMay,
    config: { rateLimit: { max: 120, timeWindow: '1 minute' } },
    schema: {
      ...tag, summary: 'Gửi nhật ký cảm biến (chế độ thử nghiệm)',
      body: {
        type: 'object', additionalProperties: false, required: ['su_kien'],
        properties: {
          su_kien: {
            type: 'array', maxItems: 300,
            items: {
              type: 'object', additionalProperties: false, required: ['luc', 'su_kien', 'tang'],
              properties: {
                luc: { type: 'string', format: 'date-time' },
                su_kien: { type: 'string', pattern: '^[a-z_]{2,30}$' },
                tang: { type: 'integer', minimum: 0, maximum: 4 },
                khoang_cach_m: { type: ['number', 'null'], minimum: 0, maximum: 20 },
              },
            },
          },
        },
      },
    },
  }, async (req) => {
    const mh = mayCua(req);
    if (!hopNhatCauHinh(mh.cau_hinh).tuong_tac.nhat_ky_thu) return { ok: true, so_muc: 0, ghi: false };
    // Bỏ mốc lệch quá xa (đồng hồ thiết bị sai): chỉ nhận trong 1 ngày qua đến 5 phút tới.
    await req.db.query(
      `INSERT INTO nhat_ky_cam_bien (man_hinh_id, luc, su_kien, tang, khoang_cach_m)
       SELECT $1, t.luc, t.su_kien, t.tang, t.khoang_cach_m FROM jsonb_to_recordset($2::jsonb)
         AS t(luc timestamptz, su_kien text, tang smallint, khoang_cach_m real)
       WHERE t.luc BETWEEN now() - interval '1 day' AND now() + interval '5 minutes'`, [mh.id, JSON.stringify(req.body.su_kien)]);
    // Dọn bản ghi quá 30 ngày (rẻ nhờ chỉ mục theo màn hình, thời điểm).
    await req.db.query(`DELETE FROM nhat_ky_cam_bien WHERE man_hinh_id = $1 AND luc < now() - interval '30 days'`, [mh.id]);
    return { ok: true, so_muc: req.body.su_kien.length, ghi: true };
  });
};

export interface MucThongKe { ngay: string; ap_id: number; nguon: string; loai: string; doi_tuong_id?: number; so_luong: number }
/** Cộng dồn số lượt; bỏ ngày quá xa hoặc ở tương lai (lệch giờ thiết bị tối đa 1 ngày). */
export async function ghiThongKe(db: { query: (sql: string, ts: unknown[]) => Promise<unknown> }, muc: MucThongKe[], toiDaNgay: number) {
  const hop = muc.filter((m) => m.so_luong > 0);
  if (!hop.length) return;
  await db.query(
    `INSERT INTO thong_ke (ngay, ap_id, nguon, loai, doi_tuong_id, so_luong)
     SELECT t.ngay, t.ap_id, t.nguon, t.loai, t.doi_tuong_id, sum(t.so_luong) FROM jsonb_to_recordset($1::jsonb)
       AS t(ngay date, ap_id int, nguon text, loai text, doi_tuong_id bigint, so_luong int)
     WHERE t.ngay BETWEEN current_date - $2::int AND current_date + 1
     GROUP BY 1, 2, 3, 4, 5
     ON CONFLICT (don_vi_id, ngay, ap_id, nguon, loai, doi_tuong_id) DO UPDATE SET so_luong = thong_ke.so_luong + EXCLUDED.so_luong`,
    [JSON.stringify(hop.map((m) => ({ ...m, doi_tuong_id: m.doi_tuong_id ?? 0 }))), toiDaNgay]);
}
