import { createHash } from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import { canVaiTro } from '../auth.js';
import { boSieuDuLieu } from './bo-sieu-du-lieu.js';
import { donViCua } from '../don-vi.js';
import { LoiApi } from '../loi.js';
import { nguoi } from './duyet-chung.js';

/** Dung lượng tối đa một ảnh (trang quản trị đã thu nhỏ trước khi gửi nên thường dưới 1 MB). */
export const TOI_DA_ANH = 5 * 1024 * 1024;

const DUOI: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/**
 * Nhận dạng ảnh theo chữ ký đầu tệp, không tin Content-Type do trình duyệt gửi.
 * Chỉ nhận JPEG, PNG, WebP; không nhận SVG (có thể chứa mã chạy) hay định dạng khác.
 */
export function nhanDangAnh(b: Buffer): keyof typeof DUOI | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length >= 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/** Tải ảnh lên (trong trang quản trị). Thân yêu cầu là nội dung ảnh, không dùng multipart. */
export const tuyenTaiTep: FastifyPluginAsync = async (app) => {
  app.addContentTypeParser(['image/jpeg', 'image/png', 'image/webp'], { parseAs: 'buffer', bodyLimit: TOI_DA_ANH },
    (_req, body, done) => done(null, body));

  app.post<{ Body: Buffer }>('/tep', {
    bodyLimit: TOI_DA_ANH,
    config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
    schema: {
      tags: ['Tệp'], summary: 'Tải ảnh lên (JPEG, PNG, WebP; tối đa 5 MB)', security: [{ oidc: [] }],
      consumes: ['image/jpeg', 'image/png', 'image/webp'],
    },
  }, async (req, reply) => {
    const nd = nguoi(req);
    canVaiTro(nd, 'quan_tri_xa', 'duyet_noi_dung', 'can_bo_ap', 'chu_the_ocop');
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Chưa có nội dung ảnh');
    const kieu = nhanDangAnh(req.body);
    if (!kieu) throw new LoiApi(415, 'dinh_dang_khong_ho_tro', 'Chỉ nhận ảnh JPEG, PNG hoặc WebP');
    // Bỏ EXIF (vị trí GPS…), XMP, chú thích trước khi lưu: ảnh được phục vụ công khai.
    const du = boSieuDuLieu(req.body, kieu as 'image/jpeg' | 'image/png' | 'image/webp');
    if (!du) throw new LoiApi(415, 'dinh_dang_khong_ho_tro', 'Tệp ảnh bị hỏng hoặc không đúng định dạng');
    const ten = `${createHash('sha256').update(du).digest('hex').slice(0, 32)}.${DUOI[kieu]}`;
    // Hạn mức dung lượng ảnh của đơn vị (nhà sản xuất cấu hình, mặc định 50 GB).
    const gb = Number(donViCua(req).han_muc?.dung_luong_gb ?? 50);
    const daDung = Number((await req.db.query<{ t: string }>('SELECT COALESCE(sum(kich_co), 0)::text AS t FROM tep')).rows[0]?.t ?? 0);
    if (daDung + du.length > gb * 1024 ** 3) {
      throw new LoiApi(413, 'vuot_han_muc', 'Đơn vị đã dùng hết dung lượng lưu ảnh. Đề nghị liên hệ nhà cung cấp để nâng hạn mức.');
    }
    await req.db.query(
      `INSERT INTO tep (ten, loai, kich_co, du_lieu, nguoi_tai) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (don_vi_id, ten) WHERE ten IS NOT NULL DO NOTHING`, [ten, kieu, du.length, du, nd.id]);
    // Ghi nhật ký tải ảnh (không lưu nội dung ảnh).
    await req.db.query(`INSERT INTO nhat_ky (nguoi, hanh_dong, doi_tuong, sau) VALUES ($1, 'tai_anh', $2, $3)`,
      [nd.id, `tep:${ten}`, JSON.stringify({ kieu, kich_thuoc: du.length })]);
    return reply.status(201).send({ duong_dan: `/api/v1/tep/${ten}`, kieu, kich_thuoc: du.length });
  });
};

/** Phục vụ ảnh công khai của đúng xã phường đang truy cập (RLS lọc theo đơn vị). */
export const tuyenDocTep: FastifyPluginAsync = async (app) => {
  app.get<{ Params: { ten: string } }>('/tep/:ten', {
    schema: { hide: true, params: { type: 'object', required: ['ten'], properties: { ten: { type: 'string', pattern: '^[a-f0-9]{32}\\.(jpg|png|webp)$' } } } },
  }, async (req, reply) => {
    const r = (await req.db.query<{ kieu: string; du_lieu: Buffer }>('SELECT loai AS kieu, du_lieu FROM tep WHERE ten = $1 AND du_lieu IS NOT NULL', [req.params.ten])).rows[0];
    if (!r) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy ảnh');
    // Tên là băm nội dung nên ảnh không bao giờ đổi: cho trình duyệt và màn hình tại ấp lưu lâu dài.
    return reply.type(r.kieu).header('Cache-Control', 'public, max-age=31536000, immutable')
      .header('Content-Security-Policy', "default-src 'none'; sandbox").send(r.du_lieu);
  });
};
