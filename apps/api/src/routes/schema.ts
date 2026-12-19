export const LOAI = ['tin', 'lich_su', 'sach', 'anh', 'video'] as const;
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

export const noiDungCongKhaiSchema = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    loai: { type: 'string', enum: LOAI },
    tieu_de: { type: 'string' },
    tom_tat: { type: 'string' },
    than_bai: { type: 'string' },
    ap_ma: { type: ['string', 'null'] },
    ngay_duyet: ngay,
    ngon_ngu: { type: 'string' },
    ai_ho_tro: { type: 'boolean' },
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
  },
} as const;

export const idParams = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'integer', minimum: 1 } },
} as const;

export const lyDoDauVao = {
  type: 'object',
  additionalProperties: false,
  required: ['ly_do'],
  properties: { ly_do: { type: 'string', minLength: 5, maxLength: 1000 } },
} as const;
