import Fastify, { type FastifyInstance } from 'fastify';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import pg from 'pg';

// bigint (id, count) đọc thành số: các giá trị trong hệ thống nhỏ hơn 2^53.
pg.types.setTypeParser(20, (v) => Number(v));
import { issuerCua, taoXacThuc, type NguoiDung, type TuyChonXacThuc } from './auth.js';
import { csdlDonVi, csdlHeThong, csdlNhaSanXuat, type Csdl } from './csdl.js';
import { nhanDien, taoBoNhanDien, type CauHinhDonVi, type DonVi } from './don-vi.js';
import { laDiaChiNoiBo } from './dia-chi.js';
import { tuyenMayTram } from './routes/may-tram.js';
import type { CapPhatRealm } from './keycloak-cap-phat.js';
import { LoiApi } from './loi.js';
import type { CauHinhChiDuong } from './chi-duong.js';
import { tuyenChiDuong } from './routes/chi-duong.js';
import { tuyenCongKhai } from './routes/cong-khai.js';
import { tuyenNhaSanXuat } from './routes/nha-san-xuat.js';
import { tuyenQuanTri } from './routes/quan-tri.js';

declare module 'fastify' {
  interface FastifyRequest {
    nguoiDung?: NguoiDung;
    /** Đơn vị (xã, phường) nhận ra từ tên miền; null ở cổng nhà sản xuất. */
    donVi: DonVi | null;
    cheDo: 'don_vi' | 'nsx' | 'khong_ro';
    /** Kết nối CSDL đúng phạm vi của yêu cầu (RLS). */
    db: Csdl;
  }
  interface FastifyInstance {
    xacThuc: ReturnType<typeof taoXacThuc>;
    capPhat: CapPhatRealm;
    oidcGoc: string;
    /** Xóa bộ nhớ đệm nhận diện đơn vị (sau khi nhà sản xuất tạo, sửa, đổi trạng thái đơn vị). */
    xoaBoNhoDonVi: () => void;
    /** Bể kết nối gốc: chỉ dùng trong các hàm tạo Csdl có phạm vi. */
    bePool: pg.Pool;
  }
}

export interface TuyChonUngDung {
  pool: pg.Pool;
  xacThuc: TuyChonXacThuc;
  donVi?: CauHinhDonVi;
  capPhat: CapPhatRealm;
  corsOrigins?: string[];
  /** Công bố tài liệu OpenAPI (/api/v1/openapi.json). Mặc định bật; máy chủ chạy thật tắt trừ khi đặt MO_TAI_LIEU_API=1. */
  taiLieuApi?: boolean;
  logger?: boolean | { level: string };
  /** Số yêu cầu tối đa mỗi phút cho một địa chỉ. */
  gioiHanMoiPhut?: number;
  /** Tin cậy proxy phía trước (Caddy) để lấy đúng IP người dùng. */
  trustProxy?: boolean | string;
  /** Bộ tìm đường OSRM cho từng kiểu đi; thiếu thì chỉ đường trả đường chim bay. */
  chiDuong?: CauHinhChiDuong;
  /** Máy đọc tiếng Việt cho màn hình không có giọng cài sẵn. */
  giongDocUrl?: string;
}

export async function taoUngDung(tc: TuyChonUngDung): Promise<FastifyInstance> {
  const app = Fastify({
    logger: tc.logger ?? false,
    trustProxy: tc.trustProxy ?? 'loopback,uniquelocal',
    bodyLimit: 1_048_576,
    ajv: { customOptions: { removeAdditional: false, coerceTypes: 'array', useDefaults: true, allErrors: false } },
  });

  app.decorate('bePool', tc.pool);
  app.decorate('xacThuc', taoXacThuc(tc.xacThuc));
  app.decorate('capPhat', tc.capPhat);
  app.decorate('oidcGoc', tc.xacThuc.oidcGoc);
  // Nhận diện đơn vị theo tên miền có bộ nhớ đệm và danh sách tên nạp sẵn (xem taoBoNhanDien):
  // yêu cầu mang tên miền lạ không truy vấn CSDL. Hook cấp ứng dụng chạy trước giới hạn tần suất gắn theo tuyến.
  const boNhanDien = taoBoNhanDien(tc.pool, tc.donVi ?? {});
  const nhanDienNho = (host: string) => boNhanDien.nhanDien(host);
  app.decorate('xoaBoNhoDonVi', () => boNhanDien.xoa());
  app.decorateRequest('donVi', null);
  app.decorateRequest('cheDo', 'khong_ro');
  app.decorateRequest('db', null as unknown as Csdl);

  await app.register(helmet, {
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    crossOriginResourcePolicy: { policy: 'same-site' },
  });
  await app.register(cors, { origin: tc.corsOrigins?.length ? tc.corsOrigins : false, credentials: false, maxAge: 600 });
  await app.register(rateLimit, { max: tc.gioiHanMoiPhut ?? 300, timeWindow: '1 minute' });

  // Sau giới hạn tần suất: yêu cầu dồn dập bị chặn trước khi chạm CSDL.
  // Nhận đơn vị theo tên miền cho mọi tuyến /api/v1 (trừ kiểm tra sức khỏe, tài liệu API).
  app.addHook('onRequest', async (req) => {
    const url = req.url.split('?')[0]!;
    if (!url.startsWith('/api/v1/') || ['/api/v1/suc-khoe', '/api/v1/openapi.json', '/api/v1/kiem-ten-mien'].includes(url)) return;
    const kq = await nhanDienNho(req.hostname);
    req.cheDo = kq.cheDo;
    if (kq.cheDo === 'don_vi') {
      req.donVi = kq.donVi;
      req.db = csdlDonVi(tc.pool, kq.donVi.id);
      if (kq.donVi.trang_thai === 'tam_dung') throw new LoiApi(503, 'don_vi_tam_dung', 'Hệ thống của đơn vị đang tạm dừng');
    } else if (kq.cheDo === 'nsx') {
      req.db = url.startsWith('/api/v1/nsx/') ? csdlNhaSanXuat(tc.pool) : csdlHeThong(tc.pool);
    } else {
      req.db = csdlHeThong(tc.pool);
    }
  });

  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: { title: 'API Ấp văn hóa số', version: '0.1.0' },
      components: { securitySchemes: { oidc: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
    },
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof LoiApi) return reply.status(err.status).send({ loi: err.ma, thong_bao: err.message });
    const e = err as { validation?: unknown; statusCode?: number; message: string; code?: string };
    if (e.validation) {
      // Mã QR in sai/đọc sai: đưa người dân về trang chủ thay vì hiện lỗi kỹ thuật.
      if (req.url.startsWith('/api/v1/qr/')) return reply.redirect('/', 302);
      return reply.status(400).send({ loi: 'du_lieu_khong_hop_le', thong_bao: thongBaoKiemTra(e.validation) });
    }
    if (e.statusCode === 429) return reply.status(429).send({ loi: 'qua_nhieu_yeu_cau', thong_bao: 'Vui lòng thử lại sau ít phút' });
    // 22003: số vượt giới hạn kiểu cột; 22021: chuỗi có ký tự NUL; 22001: chuỗi dài hơn cột.
    if (['23514', '22P02', '23503', '22003', '22021', '22001'].includes(e.code ?? '')) {
      return reply.status(400).send({ loi: 'du_lieu_khong_hop_le', thong_bao: 'Dữ liệu không hợp lệ' });
    }
    if (e.statusCode && e.statusCode < 500) return reply.status(e.statusCode).send({ loi: 'yeu_cau_khong_hop_le', thong_bao: e.message });
    req.log.error(err);
    return reply.status(500).send({ loi: 'loi_he_thong', thong_bao: 'Lỗi hệ thống, vui lòng thử lại' });
  });
  app.setNotFoundHandler((_req, reply) => reply.status(404).send({ loi: 'khong_tim_thay', thong_bao: 'Không tìm thấy' }));

  app.get('/api/v1/suc-khoe', { schema: { hide: true } }, async (_req, reply) => {
    try {
      await tc.pool.query('SELECT 1');
      return { trang_thai: 'tot' };
    } catch {
      return reply.status(503).send({ trang_thai: 'loi_csdl' });
    }
  });
  if (tc.taiLieuApi ?? true) app.get('/api/v1/openapi.json', { schema: { hide: true } }, async () => app.swagger());

  // Caddy hỏi trước khi tự cấp chứng chỉ cho một tên miền (on-demand TLS): chỉ đồng ý tên miền thuộc một đơn vị.
  app.get<{ Querystring: { domain: string } }>('/api/v1/kiem-ten-mien', {
    schema: { hide: true, querystring: { type: 'object', required: ['domain'], properties: { domain: { type: 'string', maxLength: 253 } } } },
  }, async (req, reply) => {
    // Chỉ Caddy hỏi trực tiếp từ mạng nội bộ: loopback, hoặc cổng mạng Docker (172.x.0.1) khi API chạy trong container.
    // Yêu cầu qua proxy (có X-Forwarded-For) bị từ chối; Caddy cũng chặn đường này từ ngoài (respond 404).
    if (!laDiaChiNoiBo(req.socket.remoteAddress ?? '') || req.headers['x-forwarded-for']) {
      return reply.status(404).send({ loi: 'khong_tim_thay', thong_bao: 'Không tìm thấy' });
    }
    // Không dùng đơn vị mặc định cho tên miền lạ: chỉ cấp chứng chỉ cho tên miền thật sự thuộc một đơn vị.
    // Riêng tên miền gốc được cấp khi có đơn vị mặc định (địa chỉ cũ của cài đặt một đơn vị, xem README mục 4).
    const goc = tc.donVi?.tenMienGoc?.toLowerCase();
    const mien = req.query.domain.toLowerCase().replace(/\.$/, '');
    if (goc && mien === goc && tc.donVi?.donViMacDinh) return { dong_y: true };
    const kq = await nhanDien(tc.pool, { tenMienGoc: tc.donVi?.tenMienGoc }, mien);
    return kq.cheDo === 'khong_ro' ? reply.status(404).send({ loi: 'khong_tim_thay' }) : { dong_y: true };
  });

  // Cấu hình cho trang quản trị, trang công khai, màn hình: biết mình đang ở đơn vị nào, đăng nhập realm nào.
  app.get('/api/v1/cau-hinh', { schema: { tags: ['Công khai'], summary: 'Cấu hình theo tên miền đang truy cập' } }, async (req) => {
    if (req.cheDo === 'nsx') {
      return { che_do: 'nsx', oidc: { authority: issuerCua(tc.xacThuc.oidcGoc, 'nha-san-xuat'), client_id: 'apvhs-nsx' } };
    }
    const dv = req.donVi;
    if (!dv) throw new LoiApi(404, 'khong_tim_thay_don_vi', 'Không xác định được xã, phường theo địa chỉ truy cập');
    return {
      che_do: 'don_vi',
      don_vi: { ma: dv.ma, ten: dv.ten, loai: dv.loai, tinh: dv.tinh, ten_goi_co_so: dv.ten_goi_co_so, giao_dien: dv.giao_dien,
        logo: dv.logo, phan_he: dv.phan_he },
      oidc: { authority: issuerCua(tc.xacThuc.oidcGoc, dv.realm), client_id: 'apvhs-admin' },
    };
  });

  await app.register(async (con) => {
    con.addHook('onRequest', async (req) => {
      if (req.cheDo !== 'don_vi') throw new LoiApi(404, 'khong_tim_thay_don_vi', 'Không xác định được xã, phường theo địa chỉ truy cập');
    });
    await con.register(tuyenCongKhai);
    await con.register(tuyenChiDuong, { chiDuong: tc.chiDuong ?? {} });
    await con.register(tuyenQuanTri, { prefix: '/quan-tri' });
    await con.register(tuyenMayTram, { prefix: '/may-tram', giongDocUrl: tc.giongDocUrl });
  }, { prefix: '/api/v1' });
  await app.register(async (con) => {
    con.addHook('onRequest', async (req) => {
      if (req.cheDo !== 'nsx') throw new LoiApi(404, 'khong_tim_thay', 'Không tìm thấy');
    });
    await con.register(tuyenNhaSanXuat, { tenMienGoc: tc.donVi?.tenMienGoc ?? '' });
  }, { prefix: '/api/v1/nsx' });
  return app;
}

/** Thông báo lỗi kiểm tra dữ liệu bằng tiếng Việt (không trả nguyên văn tiếng Anh của bộ kiểm tra). */
function thongBaoKiemTra(v: unknown): string {
  const loi = (Array.isArray(v) ? v[0] : undefined) as { keyword?: string; instancePath?: string; params?: Record<string, unknown> } | undefined;
  const truong = (loi?.instancePath ?? '').split('/').filter(Boolean).pop()
    ?? (typeof loi?.params?.missingProperty === 'string' ? loi.params.missingProperty : '');
  const o = truong ? ` ở trường "${truong}"` : '';
  switch (loi?.keyword) {
    case 'required': return `Thiếu thông tin bắt buộc "${String(loi.params?.missingProperty ?? '')}"`;
    case 'minLength': return `Nội dung${o} quá ngắn (tối thiểu ${String(loi.params?.limit)} ký tự)`;
    case 'maxLength': return `Nội dung${o} quá dài (tối đa ${String(loi.params?.limit)} ký tự)`;
    case 'minimum': case 'maximum': case 'exclusiveMinimum': case 'exclusiveMaximum': return `Giá trị${o} nằm ngoài khoảng cho phép`;
    case 'pattern': case 'format': return `Giá trị${o} không đúng định dạng`;
    case 'enum': return `Giá trị${o} không thuộc danh sách cho phép`;
    case 'type': return `Kiểu dữ liệu${o} không đúng`;
    case 'additionalProperties': return `Có trường không được phép "${String(loi.params?.additionalProperty ?? '')}"`;
    default: return `Dữ liệu${o} không hợp lệ`;
  }
}

