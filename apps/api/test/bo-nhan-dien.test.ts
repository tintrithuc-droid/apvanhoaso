import { describe, expect, it } from 'vitest';
import type pg from 'pg';
import { taoBoNhanDien } from '../src/don-vi.js';
import { laDiaChiNoiBo } from '../src/dia-chi.js';

const GOC = 'apvanhoaso.test';

function poolGia(donVi: { ma: string; ten_mien_rieng: string[]; trang_thai?: string }[]) {
  const goi: string[] = [];
  let cho: (() => void) | null = null;
  const pool = {
    giu: false,
    async query(sql: string, ts: unknown[] = []) {
      if (sql.includes('ds_ten_nhan_dien')) {
        goi.push('ds');
        return { rows: donVi.map((d) => ({ ma: d.ma, ten_mien_rieng: d.ten_mien_rieng })) };
      }
      goi.push(`dv:${String(ts[0] ?? ts[1])}`);
      if (pool.giu) await new Promise<void>((r) => { cho = r; });
      const [ma, mien] = ts as [string | null, string | null];
      const d = donVi.find((x) => (ma ? x.ma === ma : x.ten_mien_rieng.includes(mien ?? '')));
      return { rows: d ? [{ id: 1, ...d, trang_thai: d.trang_thai ?? 'dang_dung' }] : [] };
    },
  };
  return { pool: pool as unknown as pg.Pool & { giu: boolean }, goi, tha: () => cho?.() };
}

describe('địa chỉ nội bộ được hỏi kiểm tra tên miền', () => {
  it('nhận loopback và mạng Docker, từ chối địa chỉ công cộng', () => {
    for (const ip of ['127.0.0.1', '::1', '::ffff:127.0.0.1', '172.18.0.1', '::ffff:172.18.0.1', '10.1.2.3', '192.168.1.5', 'fd00::1']) {
      expect(laDiaChiNoiBo(ip), ip).toBe(true);
    }
    for (const ip of ['210.245.41.18', '::ffff:8.8.8.8', '172.32.0.1', '2001:db8::1', '', 'abc']) {
      expect(laDiaChiNoiBo(ip), ip).toBe(false);
    }
  });
});

describe('bộ nhận diện đơn vị theo tên miền', () => {
  it('tên miền lạ bị từ chối mà không truy vấn đơn vị', async () => {
    const g = poolGia([{ ma: 'chau-thanh', ten_mien_rieng: ['vanhoa.chauthanh.vn'] }]);
    const bo = taoBoNhanDien(g.pool, { tenMienGoc: GOC });
    for (let i = 0; i < 50; i++) {
      expect((await bo.nhanDien(`rac${i}.${GOC}`)).cheDo).toBe('khong_ro');
      expect((await bo.nhanDien(`rac${i}.vi-du.com`)).cheDo).toBe('khong_ro');
    }
    expect(g.goi).toEqual(['ds']);
    expect((await bo.nhanDien(`chau-thanh.${GOC}`)).cheDo).toBe('don_vi');
    expect((await bo.nhanDien('VanHoa.ChauThanh.vn.')).cheDo).toBe('don_vi');
    expect((await bo.nhanDien(`quantri.${GOC}`)).cheDo).toBe('nsx');
    await bo.nhanDien(`chau-thanh.${GOC}`);
    expect(g.goi).toEqual(['ds', 'dv:chau-thanh', 'dv:vanhoa.chauthanh.vn']);
  });

  it('đơn vị mặc định: mọi tên miền lạ dùng chung một mục nhớ', async () => {
    const g = poolGia([{ ma: 'chau-thanh', ten_mien_rieng: [] }]);
    const bo = taoBoNhanDien(g.pool, { tenMienGoc: GOC, donViMacDinh: 'chau-thanh' });
    for (const h of ['localhost', '10.0.0.5', 'a.b.c']) expect((await bo.nhanDien(h)).cheDo).toBe('don_vi');
    expect(g.goi.filter((x) => x.startsWith('dv:')).length).toBe(2); // một lần theo tên miền, một lần theo mã mặc định
    expect((await bo.nhanDien(`khong-co.${GOC}`)).cheDo).toBe('khong_ro');
  });

  it('đầy thì bỏ mục cũ nhất, giữ các mục còn lại', async () => {
    const g = poolGia(['a', 'b', 'c'].map((ma) => ({ ma, ten_mien_rieng: [] })));
    const bo = taoBoNhanDien(g.pool, { tenMienGoc: GOC }, { toiDa: 2 });
    for (const ma of ['a', 'b', 'c']) await bo.nhanDien(`${ma}.${GOC}`);
    g.goi.length = 0;
    await bo.nhanDien(`c.${GOC}`);
    await bo.nhanDien(`b.${GOC}`);
    expect(g.goi).toEqual([]);
    await bo.nhanDien(`a.${GOC}`);
    expect(g.goi).toEqual(['dv:a']);
  });

  it('truy vấn bắt đầu trước khi xóa không ghi kết quả cũ vào bộ nhớ', async () => {
    const g = poolGia([{ ma: 'chau-thanh', ten_mien_rieng: [] }]);
    const bo = taoBoNhanDien(g.pool, { tenMienGoc: GOC });
    await bo.nhanDien(`khac.${GOC}`); // nạp danh sách trước
    g.pool.giu = true;
    const dang = bo.nhanDien(`chau-thanh.${GOC}`);
    await new Promise((r) => setTimeout(r, 5));
    bo.xoa();
    g.pool.giu = false;
    g.tha();
    await dang;
    g.goi.length = 0;
    await bo.nhanDien(`chau-thanh.${GOC}`);
    expect(g.goi).toEqual(['ds', 'dv:chau-thanh']);
  });
});
