export const LOAI = ['tin', 'lich_su', 'sach', 'anh', 'video', 'su_kien'] as const;
export const TRANG_THAI = ['nhap', 'cho_duyet', 'da_duyet', 'tra_lai', 'go'] as const;

export const loiSchema = {
  type: 'object',
  properties: { loi: { type: 'string' }, thong_bao: { type: 'string' } },
} as const;

export const apSchema = {
  type: 'object',
  properties: { id: { type: 'integer' }, ma: { type: 'string' }, ten: { type: 'string' }, thu_tu: { type: 'integer' } },
} as const;

const ngay = { type: ['string', 'null'], format: 'date-time' } as const;
/** Ảnh: đường dẫn nội bộ do hệ thống cấp (tệp đã kiểm tra), không nhận địa chỉ ngoài. */
export const ANH = '^/api/v1/(anh-mau|tep)/[a-z0-9][a-z0-9._-]{0,120}$';

export const noiDungCongKhaiSchema = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    loai: { type: 'string', enum: LOAI },
    tieu_de: { type: 'string' },
    tom_tat: { type: 'string' },
    than_bai: { type: 'string' },
    ap_ma: { type: ['string', 'null'] },
    ap_ten: { type: ['string', 'null'] },
    ngay_duyet: ngay,
    ngon_ngu: { type: 'string' },
    ai_ho_tro: { type: 'boolean' },
    anh_bia: { type: ['string', 'null'] },
    nguon: { type: 'string' },
    du_lieu_mau: { type: 'boolean' },
    so_trang: { type: 'integer' },
    // Sự kiện (lịch họp, tiêm chủng, chi trả…): thời gian diễn ra và địa điểm; loại khác để trống.
    bat_dau: ngay,
    ket_thuc: ngay,
    dia_diem: { type: 'string' },
    // Sách: kệ trong tủ sách, tác giả, kiểu sách (soan: soạn từng trang; anh: mỗi trang một ảnh, thường từ tệp PDF).
    ke_id: { type: ['integer', 'null'] },
    tac_gia: { type: 'string' },
    kieu_sach: { type: 'string', enum: ['soan', 'anh'] },
  },
} as const;

export const noiDungQuanTriSchema = {
  type: 'object',
  properties: {
    ...noiDungCongKhaiSchema.properties,
    ap_id: { type: ['integer', 'null'] },
    trang_thai: { type: 'string', enum: TRANG_THAI },
    ly_do: { type: ['string', 'null'] },
    nguoi_gui: { type: 'string' },
    nguoi_gui_ten: { type: ['string', 'null'] },
    nguoi_sua_cuoi: { type: ['string', 'null'] },
    nguoi_duyet: { type: ['string', 'null'] },
    lich_dang: ngay,
    lich_go: ngay,
    ngay_tao: ngay,
    ngay_sua: ngay,
  },
} as const;

export const noiDungDauVao = {
  type: 'object',
  additionalProperties: false,
  required: ['loai', 'tieu_de'],
  properties: {
    loai: { type: 'string', enum: LOAI },
    tieu_de: { type: 'string', minLength: 3, maxLength: 200 },
    tom_tat: { type: 'string', maxLength: 500, default: '' },
    than_bai: { type: 'string', maxLength: 100000, default: '' },
    ap_id: { type: ['integer', 'null'], default: null },
    lich_dang: { type: ['string', 'null'], format: 'date-time', default: null },
    lich_go: { type: ['string', 'null'], format: 'date-time', default: null },
    ngon_ngu: { type: 'string', pattern: '^[a-z]{2,3}$', default: 'vi' },
    ai_ho_tro: { type: 'boolean', default: false },
    anh_bia: { type: ['string', 'null'], maxLength: 300, pattern: ANH, default: null },
    nguon: { type: 'string', maxLength: 2000, default: '' },
    bat_dau: { type: ['string', 'null'], format: 'date-time', default: null },
    ket_thuc: { type: ['string', 'null'], format: 'date-time', default: null },
    dia_diem: { type: 'string', maxLength: 300, default: '' },
    ke_id: { type: ['integer', 'null'], minimum: 1, maximum: 2147483647, default: null },
    tac_gia: { type: 'string', maxLength: 200, default: '' },
  },
} as const;

export const idParams = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'integer', minimum: 1, maximum: 9007199254740991 } },
} as const;

export const lyDoDauVao = {
  type: 'object',
  additionalProperties: false,
  required: ['ly_do'],
  properties: { ly_do: { type: 'string', minLength: 5, maxLength: 1000 } },
} as const;

/** Bản dùng cho Sửa: bắt buộc gửi đủ mọi trường, không gán mặc định, để không vô tình đổi phạm vi hay ngôn ngữ. */
export function banSua(s: { properties: Record<string, object> }) {
  return {
    type: 'object',
    additionalProperties: false,
    required: Object.keys(s.properties),
    properties: Object.fromEntries(Object.entries(s.properties).map(([k, v]) => {
      const { default: _boQua, ...con } = v as Record<string, unknown>;
      return [k, con];
    })),
  };
}
const suaNd = banSua(noiDungDauVao);
/** Ba ô của sự kiện thêm sau: phần mềm cũ không gửi vẫn sửa được nội dung loại khác. */
/** Kệ, tác giả của sách thêm sau nữa (30/12/2026): cũng không bắt buộc gửi. */
export const noiDungSuaDauVao = { ...suaNd, required: suaNd.required.filter((k) => !['bat_dau', 'ket_thuc', 'dia_diem', 'ke_id', 'tac_gia'].includes(k)) };

const quyTrinh = {
  trang_thai: { type: 'string', enum: TRANG_THAI },
  ly_do: { type: ['string', 'null'] },
  nguoi_gui: { type: 'string' },
  nguoi_gui_ten: { type: ['string', 'null'] },
  nguoi_sua_cuoi: { type: ['string', 'null'] },
  nguoi_duyet: { type: ['string', 'null'] },
  ngay_duyet: ngay, ngay_tao: ngay, ngay_sua: ngay,
} as const;

export const LOAI_DIEM = ['di_tich', 'diem_van_hoa', 'nha_van_hoa', 'du_lich', 'co_so_ocop', 'cho_dich_vu', 'co_quan'] as const;
export const LOI_XE_LAN = ['co', 'mot_phan', 'khong', 'chua_ro'] as const;
/** Giờ mở cửa từng ngày: khóa "1" (Thứ Hai) … "7" (Chủ nhật), giá trị chữ ngắn ("07:00-11:00, 13:30-17:00", "Nghỉ", "Theo hẹn"). */
const gioTheoNgayDauVao = {
  type: ['object', 'null'], additionalProperties: false, default: null,
  patternProperties: { '^[1-7]$': { type: 'string', maxLength: 100 } },
} as const;

const diemChung = {
  id: { type: 'integer' }, loai: { type: 'string', enum: LOAI_DIEM }, ten: { type: 'string' }, mo_ta: { type: 'string' },
  ap_id: { type: ['integer', 'null'] }, ap_ma: { type: ['string', 'null'] }, ap_ten: { type: ['string', 'null'] },
  dia_chi: { type: 'string' }, vi_do: { type: 'number' }, kinh_do: { type: 'number' },
  gio_mo_cua: { type: 'string' }, anh_bia: { type: ['string', 'null'] }, nguon: { type: 'string' }, du_lieu_mau: { type: 'boolean' },
  ds_anh: { type: 'array', items: { type: 'object', properties: { anh: { type: 'string' }, chu_thich: { type: 'string' }, tac_gia: { type: 'string' } } } },
  noi_bat: { type: 'string' }, phi_tham_quan: { type: 'string' }, gui_xe: { type: 'string' },
  loi_xe_lan: { type: 'string', enum: LOI_XE_LAN },
  gio_theo_ngay: { type: ['object', 'null'], additionalProperties: { type: 'string' } },
  duong_vao: { type: 'string' },
} as const;
export const diemCongKhaiSchema = {
  type: 'object', properties: { ...diemChung, lien_he: { type: ['string', 'null'] }, ngay_cap_nhat: ngay },
} as const;
/** Tài khoản chủ thể OCOP được giao tự đề nghị cập nhật thông tin. */
const chuSoHuu = { chu_so_huu: { type: ['string', 'null'] }, chu_so_huu_ten: { type: ['string', 'null'] } } as const;
export const diemQuanTriSchema = {
  type: 'object',
  properties: { ...diemChung, lien_he: { type: 'string' }, cong_khai_lien_he: { type: 'boolean' }, ...chuSoHuu, ...quyTrinh },
} as const;
export const diemDauVao = {
  type: 'object', additionalProperties: false, required: ['loai', 'ten', 'vi_do', 'kinh_do'],
  properties: {
    loai: { type: 'string', enum: LOAI_DIEM },
    ten: { type: 'string', minLength: 3, maxLength: 200 },
    mo_ta: { type: 'string', maxLength: 20000, default: '' },
    ap_id: { type: ['integer', 'null'], default: null },
    dia_chi: { type: 'string', maxLength: 300, default: '' },
    vi_do: { type: 'number', minimum: -90, maximum: 90 },
    kinh_do: { type: 'number', minimum: -180, maximum: 180 },
    gio_mo_cua: { type: 'string', maxLength: 200, default: '' },
    lien_he: { type: 'string', maxLength: 300, default: '' },
    cong_khai_lien_he: { type: 'boolean', default: false },
    anh_bia: { type: ['string', 'null'], maxLength: 300, pattern: ANH, default: null },
    nguon: { type: 'string', maxLength: 2000, default: '' },
    ds_anh: {
      type: 'array', maxItems: 9, default: [],
      items: {
        type: 'object', additionalProperties: false, required: ['anh'],
        properties: {
          anh: { type: 'string', maxLength: 300, pattern: ANH },
          chu_thich: { type: 'string', maxLength: 300, default: '' },
          tac_gia: { type: 'string', maxLength: 200, default: '' },
        },
      },
    },
    noi_bat: { type: 'string', maxLength: 1500, default: '' },
    phi_tham_quan: { type: 'string', maxLength: 200, default: '' },
    gui_xe: { type: 'string', maxLength: 200, default: '' },
    loi_xe_lan: { type: 'string', enum: LOI_XE_LAN, default: 'chua_ro' },
    gio_theo_ngay: gioTheoNgayDauVao,
    duong_vao: { type: 'string', maxLength: 1000, default: '' },
  },
} as const;

const spChung = {
  id: { type: 'integer' }, ten: { type: 'string' }, chu_the: { type: 'string' },
  ap_id: { type: ['integer', 'null'] }, ap_ma: { type: ['string', 'null'] }, ap_ten: { type: ['string', 'null'] },
  diem_id: { type: ['integer', 'null'] }, diem_ten: { type: ['string', 'null'] },
  hang_sao: { type: ['integer', 'null'] }, nam_cong_nhan: { type: ['integer', 'null'] }, mua_vu: { type: 'string' },
  mo_ta: { type: 'string' }, gia_tham_khao: { type: 'string' }, anh_bia: { type: ['string', 'null'] },
  nguon: { type: 'string' }, du_lieu_mau: { type: 'boolean' },
} as const;
export const sanPhamCongKhaiSchema = { type: 'object', properties: { ...spChung, lien_he: { type: ['string', 'null'] } } } as const;
export const sanPhamQuanTriSchema = {
  type: 'object',
  properties: { ...spChung, lien_he: { type: 'string' }, cong_khai_lien_he: { type: 'boolean' }, ...chuSoHuu, ...quyTrinh },
} as const;
export const sanPhamDauVao = {
  type: 'object', additionalProperties: false, required: ['ten', 'chu_the'],
  properties: {
    ten: { type: 'string', minLength: 3, maxLength: 200 },
    chu_the: { type: 'string', minLength: 2, maxLength: 200 },
    ap_id: { type: ['integer', 'null'], default: null },
    diem_id: { type: ['integer', 'null'], default: null },
    hang_sao: { type: ['integer', 'null'], minimum: 3, maximum: 5, default: null },
    nam_cong_nhan: { type: ['integer', 'null'], minimum: 2018, maximum: 2100, default: null },
    mua_vu: { type: 'string', maxLength: 200, default: '' },
    mo_ta: { type: 'string', maxLength: 20000, default: '' },
    gia_tham_khao: { type: 'string', maxLength: 100, default: '' },
    lien_he: { type: 'string', maxLength: 300, default: '' },
    cong_khai_lien_he: { type: 'boolean', default: false },
    anh_bia: { type: ['string', 'null'], maxLength: 300, pattern: ANH, default: null },
    nguon: { type: 'string', maxLength: 2000, default: '' },
  },
} as const;

export const trangSachSchema = {
  type: 'object',
  properties: {
    so_trang: { type: 'integer' }, tieu_de: { type: 'string' }, noi_dung: { type: 'string' },
    anh: { type: ['string', 'null'] }, chu_thich: { type: 'string' },
  },
} as const;
/** Kệ mặc định của tủ sách khi tạo xã phường mới (giống migration 010). Kệ "Sách mới" do phần mềm tự xếp. */
export const KE_SACH_MAC_DINH = ['Quê hương – Lịch sử', 'Kỹ năng số', 'Nông nghiệp – OCOP', 'Pháp luật – Đời sống', 'Thiếu nhi'];

/** Kệ của tủ sách (mỗi xã phường tự đặt). */
export const keSachSchema = {
  type: 'object',
  properties: { id: { type: 'integer' }, ten: { type: 'string' }, thu_tu: { type: 'integer' }, so_sach: { type: 'integer' } },
} as const;
export const keSachDauVao = {
  type: 'object', additionalProperties: false, required: ['ten'],
  properties: {
    ten: { type: 'string', minLength: 2, maxLength: 60, pattern: '\\S' },
    thu_tu: { type: 'integer', minimum: 0, maximum: 1000, default: 0 },
  },
} as const;

export const dsTrangDauVao = {
  type: 'array', maxItems: 500,
  items: {
    type: 'object', additionalProperties: false, required: ['tieu_de', 'noi_dung'],
    properties: {
      tieu_de: { type: 'string', maxLength: 200 },
      noi_dung: { type: 'string', maxLength: 5000 },
      anh: { type: ['string', 'null'], maxLength: 300, pattern: ANH, default: null },
      chu_thich: { type: 'string', maxLength: 300, default: '' },
    },
  },
} as const;


export const hoSoApSchema = {
  type: 'object',
  properties: {
    ...apSchema.properties,
    gioi_thieu: { type: 'string' }, so_ho: { type: ['integer', 'null'] }, so_dan: { type: ['integer', 'null'] },
    dia_chi_nvh: { type: 'string' }, vi_do: { type: ['number', 'null'] }, kinh_do: { type: ['number', 'null'] },
    anh_bia: { type: ['string', 'null'] }, du_lieu_mau: { type: 'boolean' },
  },
} as const;
export const hoSoApDauVao = {
  type: 'object', additionalProperties: false,
  required: ['ten', 'thu_tu', 'gioi_thieu', 'so_ho', 'so_dan', 'dia_chi_nvh', 'vi_do', 'kinh_do', 'anh_bia'],
  properties: {
    ten: { type: 'string', minLength: 2, maxLength: 120 },
    thu_tu: { type: 'integer', minimum: 0, maximum: 1000 },
    gioi_thieu: { type: 'string', maxLength: 20000 },
    so_ho: { type: ['integer', 'null'], minimum: 0, maximum: 1000000 },
    so_dan: { type: ['integer', 'null'], minimum: 0, maximum: 10000000 },
    dia_chi_nvh: { type: 'string', maxLength: 300 },
    vi_do: { type: ['number', 'null'], minimum: -90, maximum: 90 },
    kinh_do: { type: ['number', 'null'], minimum: -180, maximum: 180 },
    anh_bia: { type: ['string', 'null'], maxLength: 300, pattern: ANH },
  },
} as const;
