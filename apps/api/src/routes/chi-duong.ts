import type { FastifyPluginAsync } from 'fastify';
import { KIEU_DI, XA_TOI_DA_KM, khoangCachM, timDuong, type CauHinhChiDuong, type KetQuaChiDuong, type KieuDi } from '../chi-duong.js';
import { canVaiTro } from '../auth.js';
import { donViCua } from '../don-vi.js';
import { LoiApi } from '../loi.js';
import { VAI_TRO_SOAN } from './duyet-chung.js';

const ketQuaSchema = {
  type: 'object',
  properties: {
    nguon: { type: 'string', enum: ['osrm', 'duong_thang'] },
    kieu: { type: 'string', enum: KIEU_DI },
    quang_duong_m: { type: 'integer' }, thoi_gian_giay: { type: 'integer' }, doan_cuoi_m: { type: 'integer' },
    toa_do: { type: 'array', items: { type: 'array', items: { type: 'number' } } },
    buoc: {
      type: 'array',
      items: { type: 'object', properties: { loai: { type: 'string' }, chi_dan: { type: 'string' }, quang_duong_m: { type: 'integer' } } },
    },
    tu: { type: 'array', items: { type: 'number' } },
    den: { type: 'object', properties: { id: { type: 'integer' }, ten: { type: 'string' }, vi_do: { type: 'number' }, kinh_do: { type: 'number' } } },
  },
} as const;

/**
 * Đường đi từ nhà văn hóa ấp đến một điểm ít thay đổi: giữ 15 phút để các màn hình tại ấp không hỏi lại liên tục.
 * Chỉ giữ đường đi xuất phát từ nhà văn hóa (tọa độ công khai); đường đi từ vị trí người dân không bao giờ được giữ lại.
 */
const GIU_MS = 15 * 60_000;
const nho = new Map<string, { luc: number; kq: KetQuaChiDuong }>();
function nhoLai(khoa: string, kq: KetQuaChiDuong) {
  if (nho.size >= 500) nho.delete(nho.keys().next().value!);
  nho.set(khoa, { luc: Date.now(), kq });
}

interface Than {
  den_diem: number; kieu: KieuDi;
  tu?: { vi_do: number; kinh_do: number }; tu_ap?: string;
}

export const tuyenChiDuong: FastifyPluginAsync<{ chiDuong: CauHinhChiDuong }> = async (app, opts) => {
  // POST để tọa độ của người dân nằm trong thân yêu cầu: nhật ký truy cập (chỉ ghi đường dẫn) không lưu vị trí.
  app.post<{ Body: Than }>('/chi-duong', {
    config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    schema: {
      tags: ['Công khai'],
      summary: 'Đường đi đến một điểm đã duyệt, từ vị trí người dùng hoặc từ nhà văn hóa ấp. Không lưu vị trí.',
      body: {
        type: 'object', additionalProperties: false, required: ['den_diem'],
        properties: {
          den_diem: { type: 'integer', minimum: 1 },
          kieu: { type: 'string', enum: KIEU_DI, default: 'xe_may' },
          tu: {
            type: 'object', additionalProperties: false, required: ['vi_do', 'kinh_do'],
            properties: { vi_do: { type: 'number', minimum: -90, maximum: 90 }, kinh_do: { type: 'number', minimum: -180, maximum: 180 } },
          },
          tu_ap: { type: 'string', pattern: '^[a-z0-9-]{2,40}$' },
        },
      },
      response: { 200: ketQuaSchema },
    },
  }, async (req, reply) => {
    const { den_diem, kieu, tu, tu_ap } = req.body;
    if (!tu === !tu_ap) throw new LoiApi(400, 'du_lieu_khong_hop_le', 'Cần đúng một điểm xuất phát: vị trí (tu) hoặc nhà văn hóa ấp (tu_ap)');
    const d = (await req.db.query<{ id: number; ten: string; vi_do: number; kinh_do: number }>(
      `SELECT id, ten, vi_do::float8 AS vi_do, kinh_do::float8 AS kinh_do FROM diem WHERE id = $1 AND trang_thai = 'da_duyet'`, [den_diem])).rows[0];
    if (!d) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy điểm');
    let goc: [number, number];
    if (tu_ap) {
      const a = (await req.db.query<{ vi_do: number | null; kinh_do: number | null }>(
        'SELECT vi_do::float8 AS vi_do, kinh_do::float8 AS kinh_do FROM ap WHERE ma = $1', [tu_ap])).rows[0];
      if (!a) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy ấp');
      if (a.vi_do == null || a.kinh_do == null) throw new LoiApi(409, 'chua_co_toa_do', 'Hồ sơ ấp chưa có tọa độ nhà văn hóa');
      goc = [a.kinh_do, a.vi_do];
    } else {
      goc = [tu!.kinh_do, tu!.vi_do];
    }
    const dich: [number, number] = [d.kinh_do, d.vi_do];
    if (khoangCachM(goc, dich) > XA_TOI_DA_KM * 1000) {
      throw new LoiApi(400, 'qua_xa', `Vị trí xuất phát cách điểm đến hơn ${XA_TOI_DA_KM} km, ngoài phạm vi chỉ đường của hệ thống`);
    }
    const khoa = tu_ap ? `${req.donVi?.id}:${tu_ap}:${d.id}:${kieu}:${goc.join(',')}:${dich.join(',')}` : null;
    const daNho = khoa ? nho.get(khoa) : undefined;
    let kq: KetQuaChiDuong;
    if (daNho && Date.now() - daNho.luc < GIU_MS) {
      kq = daNho.kq;
    } else {
      const r = await timDuong(opts.chiDuong, goc, dich, kieu);
      if (r.loi && r.loi !== 'chua_cau_hinh') req.log.warn({ loi: r.loi, kieu }, 'Bộ tìm đường không trả đường đi, dùng đường thẳng');
      kq = r.ket_qua;
      if (khoa && kq.nguon === 'osrm') nhoLai(khoa, kq);
    }
    reply.header('Cache-Control', 'no-store');
    return { ...kq, tu: goc, den: d };
  });

  // Cán bộ thử đường đi từ nhà văn hóa đến tọa độ đang nhập (điểm chưa lưu, chưa duyệt), để kiểm tra vị trí và ghi "Đường vào".
  app.post<{ Body: { ap_id: number; vi_do: number; kinh_do: number; kieu: KieuDi } }>('/quan-tri/thu-chi-duong', {
    config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    schema: {
      tags: ['Quản trị'], summary: 'Thử chỉ đường từ nhà văn hóa ấp đến tọa độ đang nhập', security: [{ oidc: [] }],
      body: {
        type: 'object', additionalProperties: false, required: ['ap_id', 'vi_do', 'kinh_do'],
        properties: {
          ap_id: { type: 'integer', minimum: 1 },
          vi_do: { type: 'number', minimum: -90, maximum: 90 }, kinh_do: { type: 'number', minimum: -180, maximum: 180 },
          kieu: { type: 'string', enum: KIEU_DI, default: 'xe_may' },
        },
      },
      response: { 200: ketQuaSchema },
    },
  }, async (req, reply) => {
    const nd = await app.xacThuc.donVi(req, donViCua(req).realm);
    canVaiTro(nd, ...VAI_TRO_SOAN);
    const { ap_id, vi_do, kinh_do, kieu } = req.body;
    const a = (await req.db.query<{ vi_do: number | null; kinh_do: number | null }>(
      'SELECT vi_do::float8 AS vi_do, kinh_do::float8 AS kinh_do FROM ap WHERE id = $1', [ap_id])).rows[0];
    if (!a) throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy ấp');
    if (a.vi_do == null || a.kinh_do == null) throw new LoiApi(409, 'chua_co_toa_do', 'Hồ sơ ấp chưa có tọa độ nhà văn hóa');
    const goc: [number, number] = [a.kinh_do, a.vi_do];
    const dich: [number, number] = [kinh_do, vi_do];
    if (khoangCachM(goc, dich) > XA_TOI_DA_KM * 1000) throw new LoiApi(400, 'qua_xa', `Tọa độ cách nhà văn hóa hơn ${XA_TOI_DA_KM} km, kiểm tra lại vĩ độ, kinh độ`);
    const r = await timDuong(opts.chiDuong, goc, dich, kieu);
    reply.header('Cache-Control', 'no-store');
    return { ...r.ket_qua, tu: goc, den: { id: 0, ten: '', vi_do, kinh_do } };
  });
};
