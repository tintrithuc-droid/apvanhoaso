import type pg from 'pg';

/**
 * Kết nối CSDL gắn với một đơn vị (xã, phường). Mỗi lần mượn kết nối, biến phiên app.don_vi được đặt
 * trước khi chạy lệnh và xóa trước khi trả kết nối về bể, nên chính sách RLS chỉ mở dữ liệu của đơn vị đó.
 * Các tuyến chỉ dùng đối tượng này, không dùng bể kết nối gốc.
 */
export interface Csdl {
  query<R extends pg.QueryResultRow = any>(text: string, values?: unknown[]): Promise<pg.QueryResult<R>>; // eslint-disable-line @typescript-eslint/no-explicit-any
  connect(): Promise<pg.PoolClient>;
}

interface PhamVi { donVi: string; nsx: '' | 'nsx' }

async function muon(pool: pg.Pool, pv: PhamVi): Promise<pg.PoolClient> {
  const c = await pool.connect();
  try {
    await c.query(`SELECT set_config('app.don_vi', $1, false), set_config('app.nsx', $2, false)`, [pv.donVi, pv.nsx]);
  } catch (e) {
    c.release(true);
    throw e;
  }
  const tra = c.release.bind(c);
  let daTra = false;
  c.release = ((loi?: Error | boolean) => {
    if (daTra) return;
    daTra = true;
    if (loi) return tra(loi);
    // Xóa phạm vi trước khi trả; lỗi khi xóa thì hủy hẳn kết nối để không lộ phạm vi sang yêu cầu khác.
    c.query(`SELECT set_config('app.don_vi', '', false), set_config('app.nsx', '', false)`)
      .then(() => tra(), (e: Error) => tra(e));
  }) as typeof c.release;
  return c;
}

function tao(pool: pg.Pool, pv: PhamVi): Csdl {
  return {
    connect: () => muon(pool, pv),
    async query(text, values) {
      const c = await muon(pool, pv);
      try {
        return await c.query(text, values);
      } finally {
        c.release();
      }
    },
  };
}

/** Kết nối trong phạm vi một đơn vị. */
export const csdlDonVi = (pool: pg.Pool, donViId: number): Csdl => tao(pool, { donVi: String(donViId), nsx: '' });

/**
 * Kết nối của nhà sản xuất: không thuộc đơn vị nào; ghi được bảng don_vi, nhat_ky_nsx;
 * chỉ ĐỌC được các bảng nghiệp vụ (để đếm số liệu tổng hợp).
 */
export const csdlNhaSanXuat = (pool: pg.Pool): Csdl => tao(pool, { donVi: '', nsx: 'nsx' });

/** Kết nối không phạm vi: không thấy dòng nào của các bảng có RLS. */
export const csdlHeThong = (pool: pg.Pool): Csdl => tao(pool, { donVi: '', nsx: '' });

/** Từ chối chạy nếu tài khoản CSDL vượt được RLS (superuser hoặc BYPASSRLS). */
export async function kiemTaiKhoanCsdl(pool: pg.Pool): Promise<void> {
  const r = await pool.query<{ vuot: boolean; ten: string }>(
    'SELECT rolsuper OR rolbypassrls AS vuot, rolname AS ten FROM pg_roles WHERE rolname = current_user');
  // Bảng don_vi, nhat_ky_nsx không FORCE RLS: chủ sở hữu bảng vượt RLS ở hai bảng này.
  const chu = await pool.query<{ la_chu: boolean | null }>(
    `SELECT bool_or(tableowner = current_user) AS la_chu FROM pg_tables
     WHERE schemaname = 'public' AND tablename IN ('don_vi', 'nhat_ky_nsx')`);
  if (chu.rows[0]?.la_chu) {
    throw new Error('Tài khoản CSDL của API đang là chủ sở hữu bảng; dùng tài khoản riêng cho API (xem infra/README-nhieu-don-vi.md).');
  }
  if (r.rows[0]?.vuot) {
    throw new Error(`Tài khoản CSDL "${r.rows[0].ten}" là superuser hoặc có BYPASSRLS nên bỏ qua việc tách dữ liệu giữa các đơn vị. `
      + 'Dùng tài khoản riêng cho API (xem infra/README-nhieu-don-vi.md).');
  }
}
