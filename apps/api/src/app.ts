import Fastify, { type FastifyInstance } from 'fastify';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import pg from 'pg';

// bigint (id, count) đọc thành số: các giá trị trong hệ thống nhỏ hơn 2^53.
pg.types.setTypeParser(20, (v) => Number(v));
import { taoXacThuc, type NguoiDung, type TuyChonXacThuc } from './auth.js';
import { LoiApi } from './loi.js';
import { tuyenCongKhai } from './routes/cong-khai.js';
import { tuyenQuanTri } from './routes/quan-tri.js';

declare module 'fastify' {
  interface FastifyRequest {
    nguoiDung?: NguoiDung;
  }
  interface FastifyInstance {
    pool: pg.Pool;
    xacThuc: (req: FastifyRequest) => Promise<NguoiDung>;
  }
}

export interface TuyChonUngDung {
  pool: pg.Pool;
  xacThuc: TuyChonXacThuc;
  corsOrigins?: string[];
  logger?: boolean | { level: string };
  /** Số yêu cầu tối đa mỗi phút cho một địa chỉ. */
  gioiHanMoiPhut?: number;
  /** Tin cậy proxy phía trước (Caddy) để lấy đúng IP người dùng. */
  trustProxy?: boolean | string;
}

export async function taoUngDung(tc: TuyChonUngDung): Promise<FastifyInstance> {
  const app = Fastify({
    logger: tc.logger ?? false,
    trustProxy: tc.trustProxy ?? 'loopback,uniquelocal',
    bodyLimit: 1_048_576,
    ajv: { customOptions: { removeAdditional: false, coerceTypes: 'array', useDefaults: true, allErrors: false } },
  });

  app.decorate('pool', tc.pool);
  app.decorate('xacThuc', taoXacThuc(tc.xacThuc));

  await app.register(helmet, {
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    crossOriginResourcePolicy: { policy: 'same-site' },
  });
  await app.register(cors, { origin: tc.corsOrigins?.length ? tc.corsOrigins : false, credentials: false, maxAge: 600 });
  await app.register(rateLimit, { max: tc.gioiHanMoiPhut ?? 300, timeWindow: '1 minute' });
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
    if (e.validation) return reply.status(400).send({ loi: 'du_lieu_khong_hop_le', thong_bao: e.message });
    if (e.statusCode === 429) return reply.status(429).send({ loi: 'qua_nhieu_yeu_cau', thong_bao: 'Vui lòng thử lại sau ít phút' });
    if (e.code === '23514' || e.code === '22P02' || e.code === '23503') {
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
  app.get('/api/v1/openapi.json', { schema: { hide: true } }, async () => app.swagger());

  await app.register(tuyenCongKhai, { prefix: '/api/v1' });
  await app.register(tuyenQuanTri, { prefix: '/api/v1/quan-tri' });
  return app;
}
