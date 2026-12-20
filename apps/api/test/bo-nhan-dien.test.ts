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
    giuDs: false,
    async query(sql: string, ts: unknown[] = []) {
      if (sql.includes('ds_ten_nhan_dien')) {
        goi.push('ds');
        const anh = donVi.map((d) => ({ ma: d.ma, ten_mien_rieng: [...d.ten_mien_rieng] }));
        if (pool.giuDs) { await new Promise<void>((r) => { cho = r; }); return { rows: anh }; }
        return { rows: donVi.map((d) => ({ ma: d.ma, ten_mien_rieng: d.ten_mien_rieng })) };
      }
      goi.push(`dv:${String(ts[0] ?? ts[1])}`);
      if (pool.giu) await new Promise<void>((r) => { cho = r; });
      const [ma, mien] = ts as [string | null, string | null];
      const d = donVi.find((x) => (ma ? x.ma === ma : x.ten_mien_rieng.includes(mien ?? '')));
      return { rows: d ? [{ id: 1, ...d, trang_thai: d.trang_thai ?? 'dang_dung' }] : [] };
    },
  };
  return { pool: pool as unknown as pg.Pool & { giu: boolean; giuDs: boolean }, goi, tha: () => cho?.() };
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

  it('đơn vị mặc định: chỉ tên miền gốc, localhost, địa chỉ IP; tra theo mã, dùng chung một mục nhớ', async () => {
    const g = poolGia([{ ma: 'chau-thanh', ten_mien_rieng: [] }]);
    const bo = taoBoNhanDien(g.pool, { tenMienGoc: GOC, donViMacDinh: 'chau-thanh' });
    for (const h of [GOC, 'localhost', '10.0.0.5', '[::1]']) expect((await bo.nhanDien(h)).cheDo, h).toBe('don_vi');
    expect(g.goi.filter((x) => x.startsWith('dv:'))).toEqual(['dv:chau-thanh']);
    for (const h of ['a.b.c', 'vi-du.com', `khong-co.${GOC}`]) expect((await bo.nhanDien(h)).cheDo, h).toBe('khong_ro');
    expect(g.goi.filter((x) => x.startsWith('dv:'))).toEqual(['dv:chau-thanh']);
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

  it('danh sách nạp sẵn cũ: tên miền mới chưa nhận, đơn vị mặc định không bị ghi thành đơn vị khác', async () => {
    const dv = [{ ma: 'chau-thanh', ten_mien_rieng: [] as string[] }, { ma: 'tan-phu', ten_mien_rieng: [] as string[] }];
    const g = poolGia(dv);
    const bo = taoBoNhanDien(g.pool, { tenMienGoc: GOC, donViMacDinh: 'chau-thanh' });
    await bo.nhanDien('localhost');
    dv[1]!.ten_mien_rieng.push('vanhoa.tanphu.vn'); // thêm ngoài API, danh sách còn cũ
    // Danh sách cũ: tên miền mới chưa được nhận (không bao giờ bị phục vụ như đơn vị mặc định).
    expect((await bo.nhanDien('vanhoa.tanphu.vn')).cheDo).toBe('khong_ro');
    for (const h of ['localhost', GOC]) {
      const kq = await bo.nhanDien(h);
      expect(kq.cheDo === 'don_vi' && kq.donVi.ma, h).toBe('chau-thanh');
    }
    bo.xoa();
    const moi = await bo.nhanDien('vanhoa.tanphu.vn');
    expect(moi.cheDo === 'don_vi' && moi.donVi.ma).toBe('tan-phu');
    for (const h of ['localhost', GOC, '127.0.0.1']) {
      const kq = await bo.nhanDien(h);
      expect(kq.cheDo === 'don_vi' && kq.donVi.ma, h).toBe('chau-thanh');
    }
  });

  it('lượt nạp danh sách đang chạy khi xóa không được dùng lại', async () => {
    const dv = [{ ma: 'chau-thanh', ten_mien_rieng: [] as string[] }];
    const g = poolGia(dv);
    const bo = taoBoNhanDien(g.pool, { tenMienGoc: GOC });
    g.pool.giuDs = true;
    const cu = bo.nhanDien(`chau-thanh.${GOC}`);
    await new Promise((r) => setTimeout(r, 5));
    dv.push({ ma: 'tan-phu', ten_mien_rieng: [] });
    bo.xoa();
    g.pool.giuDs = false;
    const moi = await bo.nhanDien(`tan-phu.${GOC}`);
    expect(moi.cheDo).toBe('don_vi');
    g.tha();
    await cu;
    expect(g.goi.filter((x) => x === 'ds').length).toBe(2);
  });

  it('tên miền riêng vừa gỡ (danh sách còn cũ) không bị phục vụ như đơn vị mặc định', async () => {
    const dv = [{ ma: 'chau-thanh', ten_mien_rieng: [] as string[] }, { ma: 'xa-b', ten_mien_rieng: ['vanhoa.xab.vn'] }];
    const g = poolGia(dv);
    const bo = taoBoNhanDien(g.pool, { tenMienGoc: GOC, donViMacDinh: 'chau-thanh' });
    await bo.nhanDien('localhost');
    dv[1]!.ten_mien_rieng = []; // gỡ ở tiến trình khác hoặc bằng SQL, danh sách nạp sẵn còn cũ
    expect((await bo.nhanDien('vanhoa.xab.vn')).cheDo).toBe('khong_ro');
  });
});
