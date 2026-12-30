"""Sinh seed/du-lieu-mau.json và ảnh minh họa SVG cho bản trình diễn.

Nguyên tắc: thông tin có nguồn chính thống thì ghi nguồn; phần nào là giả lập để minh họa thì
ghi rõ "Giả lập minh họa" trong trường nguon. Mọi bản ghi đều mang cờ du_lieu_mau = true để xóa được sau.
Chạy: python3 seed/tao-du-lieu-mau.py
"""
import json, pathlib, html

GOC = pathlib.Path(__file__).parent
ANH = GOC / 'anh'
ANH.mkdir(exist_ok=True)

N_DANTRI = 'Dân trí, 17/12/2026: "Cần Thơ ra mắt mô hình gia đình hạnh phúc, nói không với bạo lực" (dantri.com.vn)'
N_DCS = 'Cổng TTĐT Đảng bộ TP Cần Thơ, 07/10/2025: "Xã Châu Thành phấn đấu trở thành trung tâm công nghiệp, đô thị, thương mại - dịch vụ và logistics" (dangcongsan.org.vn)'
N_NLD = 'Người Lao Động/Tuổi Trẻ, 07/2025: "Những địa danh độc đáo Ngã Năm, Ngã Sáu, Ngã Bảy ở Cần Thơ"'
N_WIKI = 'Wikipedia: Châu Thành, Cần Thơ; Nghị quyết số 1668/NQ-UBTVQH15 ngày 16/6/2025 (cần đối chiếu văn bản gốc)'
N_HTX = 'VnBusiness: "Huyện Châu Thành: Trái cây OCOP tự tin xuất ngoại" (vnbusiness.vn). Vị trí trong xã và hạng sao chưa xác minh'
GL = 'Giả lập minh họa cho bản trình diễn, cần thay bằng dữ liệu khảo sát thực tế'

# ---------- Ảnh minh họa (SVG tự vẽ, không dùng ảnh có bản quyền) ----------
def svg(ten, tieu_de, phu, nen, nhan, hinh):
    t = html.escape(tieu_de); p = html.escape(phu)
    (ANH / f'{ten}.svg').write_text(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" role="img" aria-label="{t}">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{nen}"/><stop offset="1" stop-color="#ffffff"/></linearGradient></defs>
<rect width="800" height="500" fill="url(#g)"/>{hinh}
<rect x="0" y="380" width="800" height="120" fill="#0B3F48" opacity=".82"/>
<text x="400" y="430" text-anchor="middle" font-family="Be Vietnam Pro, Arial, sans-serif" font-size="34" font-weight="700" fill="#fff">{t}</text>
<text x="400" y="470" text-anchor="middle" font-family="Be Vietnam Pro, Arial, sans-serif" font-size="20" fill="#CDEFF0">{p}</text>
<text x="760" y="36" text-anchor="end" font-family="Arial, sans-serif" font-size="16" fill="{nhan}" opacity=".9">Ảnh minh họa</text>
</svg>''', encoding='utf-8')
    return f'/api/v1/anh-mau/{ten}.svg'

def svg_sach(ten, tieu_de, phu, nen, nhan, hinh):
    """Bìa sách dọc 600×800 (khung bìa trên màn hình là 3:4): tên sách chia dòng, căn giữa, không bị cắt."""
    dong, hien = [], ''
    for tu in tieu_de.split():
        if len(hien) + len(tu) + 1 > 20 and hien: dong.append(hien); hien = tu
        else: hien = f'{hien} {tu}'.strip()
    dong.append(hien)
    y0 = 545
    chu = ''.join(f'<text x="300" y="{y0 + i * 52}" text-anchor="middle" font-family="Be Vietnam Pro, Arial, sans-serif" font-size="44" font-weight="800" fill="#fff">{html.escape(d)}</text>' for i, d in enumerate(dong))
    (ANH / f'{ten}.svg').write_text(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800" role="img" aria-label="{html.escape(tieu_de)}">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{nen}"/><stop offset="1" stop-color="#ffffff"/></linearGradient></defs>
<rect width="600" height="800" fill="url(#g)"/><g transform="translate(-100 0)">{hinh}</g>
<rect x="0" y="470" width="600" height="330" fill="#0B3F48" opacity=".86"/>{chu}
<text x="300" y="740" text-anchor="middle" font-family="Be Vietnam Pro, Arial, sans-serif" font-size="26" fill="#CDEFF0">{html.escape(phu)}</text>
<text x="570" y="40" text-anchor="end" font-family="Arial, sans-serif" font-size="20" fill="{nhan}" opacity=".9">Ảnh minh họa</text>
</svg>''', encoding='utf-8')
    return f'/api/v1/anh-mau/{ten}.svg'

SONG = '<path d="M0 300 C200 260 300 340 520 290 S760 270 800 300 L800 380 L0 380Z" fill="#7CC7CC"/><path d="M0 330 C220 300 360 360 560 320 S760 310 800 330" stroke="#fff" stroke-width="4" fill="none" opacity=".7"/>'
KENH6 = ''.join(f'<line x1="400" y1="230" x2="{400+260*c}" y2="{230+150*s}" stroke="#2E9AA3" stroke-width="22" stroke-linecap="round"/>'
               for c, s in [(1,0),(-1,0),(.5,.87),(-.5,.87),(.5,-.87),(-.5,-.87)]) + '<circle cx="400" cy="230" r="34" fill="#0B6E79"/>'
NHA = '<rect x="300" y="170" width="200" height="130" fill="#FFF4E0" stroke="#0B6E79" stroke-width="6"/><path d="M280 175 L400 95 L520 175Z" fill="#C93A68"/><rect x="380" y="225" width="40" height="75" fill="#0B6E79"/>'
CHO = ''.join(f'<rect x="{90+i*130}" y="180" width="110" height="110" rx="8" fill="{c}"/><path d="M{80+i*130} 185 L{145+i*130} 140 L{210+i*130} 185Z" fill="#0B6E79"/>' for i, c in enumerate(['#FFC145','#FF8A5B','#7CC7CC','#1A7F55','#2266C4']))
BUOI = '<circle cx="330" cy="220" r="95" fill="#B5D86A"/><circle cx="480" cy="240" r="80" fill="#9CCB4F"/><path d="M330 125 q20 -40 60 -30" stroke="#1A7F55" stroke-width="10" fill="none"/>'
CHANH = ''.join(f'<ellipse cx="{260+i*140}" cy="230" rx="60" ry="48" fill="#5DBB46"/>' for i in range(3))
MIT = '<ellipse cx="400" cy="220" rx="150" ry="110" fill="#C2B33B"/>' + ''.join(f'<circle cx="{300+(i%6)*40}" cy="{160+(i//6)*40}" r="6" fill="#8D7F1C"/>' for i in range(24))
SACH = '<rect x="250" y="110" width="150" height="220" fill="#fff" stroke="#0B6E79" stroke-width="6"/><rect x="400" y="110" width="150" height="220" fill="#F3FAFA" stroke="#0B6E79" stroke-width="6"/>' + ''.join(f'<line x1="{270 if i<5 else 420}" y1="{150+(i%5)*30}" x2="{380 if i<5 else 530}" y2="{150+(i%5)*30}" stroke="#7CC7CC" stroke-width="6"/>' for i in range(10))
NGUOI = ''.join(f'<circle cx="{220+i*90}" cy="190" r="28" fill="{c}"/><rect x="{196+i*90}" y="222" width="48" height="80" rx="20" fill="{c}"/>' for i, c in enumerate(['#0B6E79','#FF8A5B','#2266C4','#C93A68','#1A7F55','#FFC145']))
DIENTHOAI = '<rect x="330" y="80" width="140" height="260" rx="22" fill="#0B3F48"/><rect x="342" y="110" width="116" height="190" fill="#EAF7F7"/>' + ''.join(f'<rect x="{352+(i%2)*54}" y="{122+(i//2)*58}" width="44" height="44" rx="8" fill="{c}"/>' for i, c in enumerate(['#0B7480','#FF8A5B','#2266C4','#FFC145','#1A7F55','#C93A68']))
NHAMAY = '<rect x="180" y="190" width="160" height="110" fill="#B9C7DB"/><rect x="360" y="150" width="240" height="150" fill="#8FA6C4"/><rect x="420" y="90" width="26" height="70" fill="#5A6474"/>' + SONG
VUON = ''.join(f'<circle cx="{150+i*125}" cy="{200+(i%2)*25}" r="60" fill="{"#1A7F55" if i%2 else "#3FA066"}"/><rect x="{144+i*125}" y="{240+(i%2)*25}" width="12" height="60" fill="#8D5B2E"/>' for i in range(5)) + SONG
TRA = '<rect x="330" y="140" width="140" height="170" rx="16" fill="#1A7F55"/><rect x="350" y="180" width="100" height="60" rx="6" fill="#FFF4E0"/><circle cx="400" cy="120" r="30" fill="#B5D86A"/>'

A = {
  'bia_nga_sau': svg('nga-sau-sau-dong-kenh', 'Ngã Sáu', 'Nơi sáu dòng kênh gặp nhau', '#EAF7F7', '#0B6E79', KENH6),
  'nvh': svg('nha-van-hoa-ap', 'Nhà văn hóa ấp', 'Không gian sinh hoạt cộng đồng', '#FFF4E0', '#C93A68', NHA),
  'cho': svg('cho-nga-sau', 'Chợ Ngã Sáu', 'Giao thương nông sản miệt vườn', '#FFF4E0', '#8A4B00', CHO),
  'buoi': svg('buoi-nam-roi', 'Bưởi Năm Roi', 'Trái cây sinh học', '#F3FAEF', '#1A7F55', BUOI),
  'chanh': svg('chanh-khong-hat', 'Chanh không hạt', 'Trái cây sinh học', '#F3FAEF', '#1A7F55', CHANH),
  'mit': svg('mit-thai', 'Mít Thái', 'Trái cây sinh học', '#FFF8E0', '#8D7F1C', MIT),
  'sach1': svg_sach('sach-nga-sau', 'Ngã Sáu – nơi sáu dòng kênh gặp nhau', 'Sách điện tử lật trang', '#EAF7F7', '#0B6E79', SACH),
  'sach2': svg_sach('sach-nguoi-dan-so', 'Sổ tay người dân số', 'Sách điện tử lật trang', '#E8F0FC', '#2266C4', DIENTHOAI),
  'sach3': svg_sach('sach-san-pham-dac-trung', 'Sản phẩm đặc trưng xã Châu Thành', 'Sách điện tử lật trang', '#F3FAEF', '#1A7F55', VUON),
  'giadinh': svg('gia-dinh-hanh-phuc', 'Gia đình hạnh phúc', 'Ra mắt mô hình tại ấp Tân Hưng', '#FDEEF3', '#C93A68', NGUOI),
  'congnghiep': svg('xa-chau-thanh-phat-trien', 'Xã Châu Thành', 'Công nghiệp, đô thị, logistics ven sông Hậu', '#E8F0FC', '#2266C4', NHAMAY),
  'hcc': svg('phuc-vu-hanh-chinh-cong', 'Phục vụ hành chính công', 'Nộp, nhận hồ sơ 24/7', '#E8F0FC', '#2266C4', DIENTHOAI),
  'vuon': svg('vuon-trai-cay', 'Vườn trái cây', 'Miệt vườn ven kênh', '#F3FAEF', '#1A7F55', VUON),
  'tra': svg('tra-mang-cau', 'Trà mãng cầu xiêm', 'Sản phẩm giả lập minh họa', '#F3FAEF', '#1A7F55', TRA),
}

# Tọa độ khu vực Ngã Sáu ước lượng (WGS84), cần khảo sát đo lại.
VI, KINH = 9.9310, 105.8070

AP = [
  {'ma': 'nga-sau', 'ten': 'Ấp Ngã Sáu', 'thu_tu': 1, 'vi_do': VI + 0.0012, 'kinh_do': KINH - 0.0010, 'anh_bia': A['bia_nga_sau'],
   'dia_chi_nvh': 'Nhà văn hóa ấp Ngã Sáu, xã Châu Thành (địa chỉ cụ thể cập nhật sau khảo sát)',
   'gioi_thieu': ('Ấp Ngã Sáu nằm ở khu vực trung tâm cũ của thị trấn Ngã Sáu, nơi sáu dòng kênh Cái Dầu, Xẻo Chồi, Cái Muồng Nhỏ, '
                  'Cái Muồng Lớn, Kinh Xáng và Long Thạnh gặp nhau. Tên gọi Ngã Sáu gắn với nét đặc trưng sông nước ấy.\n\n'
                  'Thị trấn Ngã Sáu được thành lập ngày 10/7/2001 trên cơ sở một phần xã Đông Phước và từng là trung tâm hành chính của huyện Châu Thành. '
                  'Từ ngày 01/7/2025, thị trấn Ngã Sáu, thị trấn Mái Dầm và xã Đông Phú hợp thành xã Châu Thành, thành phố Cần Thơ.\n\n'
                  'Ấp Ngã Sáu là một trong bốn ấp của xã không còn hộ nghèo (số liệu cuối năm 2026).')},
  {'ma': 'tan-hung', 'ten': 'Ấp Tân Hưng', 'thu_tu': 2, 'gioi_thieu': 'Ngày 17/12/2026, xã Châu Thành tổ chức ra mắt mô hình gia đình hạnh phúc, nói không với bạo lực tại ấp Tân Hưng. Ấp không còn hộ nghèo.'},
  {'ma': 'thuan-hung', 'ten': 'Ấp Thuận Hưng', 'thu_tu': 3, 'gioi_thieu': 'Ấp Thuận Hưng là một trong bốn ấp của xã không còn hộ nghèo (số liệu cuối năm 2026).'},
  {'ma': 'dong-phu', 'ten': 'Ấp Đông Phú', 'thu_tu': 4, 'gioi_thieu': 'Ấp Đông Phú là một trong bốn ấp của xã không còn hộ nghèo (số liệu cuối năm 2026).'},
] + [{'ma': f'ap-{i}', 'ten': f'Ấp số {i}', 'thu_tu': i, 'gioi_thieu': 'Tên ấp và thông tin chờ xã cung cấp.'} for i in range(5, 10)]

def trang(td, nd, anh=None, ct=''):
    return {'tieu_de': td, 'noi_dung': nd, 'anh': anh, 'chu_thich': ct}

NOI_DUNG = [
  {'loai': 'lich_su', 'ap': 'nga-sau', 'trang_thai': 'da_duyet', 'anh_bia': A['bia_nga_sau'], 'nguon': f'{N_NLD}; {N_WIKI}',
   'tieu_de': 'Ngã Sáu – nơi sáu dòng kênh gặp nhau',
   'tom_tat': 'Tên đất gắn với sáu dòng kênh, từ thị trấn huyện lỵ đến một ấp của xã Châu Thành hôm nay.',
   'than_bai': ('Ngã Sáu là nơi giao nhau của sáu dòng kênh: Cái Dầu, Xẻo Chồi, Cái Muồng Nhỏ, Cái Muồng Lớn, Kinh Xáng và Long Thạnh. '
                'Từ bao đời, ghe xuồng chở trái cây, lúa gạo theo các ngả kênh về đây trao đổi, hình thành nên khu chợ đông vui của vùng.\n\n'
                'Ngày 10/7/2001, thị trấn Ngã Sáu được thành lập trên cơ sở một phần xã Đông Phước. Thị trấn trở thành trung tâm hành chính của huyện Châu Thành, tỉnh Hậu Giang.\n\n'
                'Từ ngày 01/7/2025, theo Nghị quyết số 1668/NQ-UBTVQH15 của Ủy ban Thường vụ Quốc hội, thị trấn Ngã Sáu cùng thị trấn Mái Dầm và xã Đông Phú hợp thành xã Châu Thành, thành phố Cần Thơ. '
                'Tên Ngã Sáu tiếp tục được gìn giữ qua tên ấp.')},
  {'loai': 'tin', 'ap': None, 'trang_thai': 'da_duyet', 'anh_bia': A['giadinh'], 'nguon': N_DANTRI,
   'tieu_de': 'Ra mắt mô hình gia đình hạnh phúc, nói không với bạo lực tại ấp Tân Hưng',
   'tom_tat': 'Chiều 17/12/2026, UBND xã Châu Thành ra mắt mô hình với sự tham gia của đại diện 30 hộ gia đình.',
   'than_bai': ('Chiều 17/12/2026, Ủy ban nhân dân xã Châu Thành tổ chức hội nghị ra mắt mô hình gia đình hạnh phúc, nói không với bạo lực tại ấp Tân Hưng, với sự tham gia của đại diện 30 hộ gia đình.\n\n'
                'Xã Châu Thành có 9 ấp, 10.475 hộ với 40.126 nhân khẩu. Trong tháng 11 và 12/2026, xã đã tổ chức 3 hội nghị truyền thông trực tiếp tại 9 ấp với 267 người tham dự.')},
  {'loai': 'tin', 'ap': None, 'trang_thai': 'da_duyet', 'nguon': N_DANTRI,
   'tieu_de': 'Bốn ấp của xã không còn hộ nghèo',
   'tom_tat': 'Ngã Sáu, Tân Hưng, Thuận Hưng và Đông Phú là 4/9 ấp của xã Châu Thành không còn hộ nghèo.',
   'than_bai': 'Theo số liệu được công bố cuối năm 2026, xã Châu Thành có 4/9 ấp không còn hộ nghèo, gồm Ngã Sáu, Tân Hưng, Thuận Hưng và Đông Phú.'},
  {'loai': 'tin', 'ap': None, 'trang_thai': 'da_duyet', 'anh_bia': A['congnghiep'], 'nguon': N_DCS,
   'tieu_de': 'Xã Châu Thành hướng tới trung tâm công nghiệp, đô thị và logistics của thành phố',
   'tom_tat': 'Với gần 10 km bờ sông Hậu, xã định hướng phát triển công nghiệp, đô thị, thương mại - dịch vụ và logistics.',
   'than_bai': ('Xã Châu Thành có diện tích tự nhiên 47,71 km², gần 10 km giáp sông Hậu, được hình thành từ thị trấn Mái Dầm, thị trấn Ngã Sáu và xã Đông Phú.\n\n'
                'Trên địa bàn có 1 khu công nghiệp, 3 cụm công nghiệp và Trung tâm Điện lực Sông Hậu với tổng diện tích 885 ha. Giao thông thuận lợi với cao tốc Cần Thơ - Cà Mau, '
                'đường tỉnh 925, 927C, cùng các tuyến đường thủy sông Hậu, sông Mái Dầm, sông Cái Côn và cảng VIMC Hậu Giang.\n\n'
                'Xã phấn đấu trở thành trung tâm công nghiệp, đô thị, thương mại - dịch vụ và logistics của thành phố Cần Thơ, đạt chuẩn xã nông thôn mới vào năm 2030.')},
  {'loai': 'tin', 'ap': 'nga-sau', 'trang_thai': 'da_duyet', 'anh_bia': A['nvh'], 'nguon': GL,
   'tieu_de': 'Lịch sinh hoạt Nhà văn hóa ấp Ngã Sáu tháng 01/2027',
   'tom_tat': 'Đọc sách điện tử, sinh hoạt câu lạc bộ, họp ấp định kỳ.',
   'than_bai': 'Thứ Hai đến thứ Sáu, 7 giờ - 11 giờ và 13 giờ 30 - 17 giờ: mở cửa đọc sách, tra cứu thông tin trên màn hình cảm ứng.\nThứ Bảy: sinh hoạt câu lạc bộ đờn ca tài tử, thiếu nhi đọc sách.\nNgày 15 hằng tháng: họp ấp định kỳ.'},
  {'loai': 'tin', 'ap': 'nga-sau', 'trang_thai': 'cho_duyet', 'nguoi': 'can-bo', 'nguon': GL,
   'tieu_de': 'Ra quân vệ sinh tuyến kênh Cái Muồng chào Xuân 2027',
   'tom_tat': 'Đề xuất của ấp: huy động đoàn viên, hội viên vệ sinh bờ kênh, trồng hoa.',
   'than_bai': 'Sáng Chủ nhật, ấp Ngã Sáu phối hợp chi đoàn, chi hội phụ nữ ra quân vệ sinh tuyến kênh Cái Muồng, trồng hoa hai bên đường dẫn vào Nhà văn hóa ấp.'},
  {'loai': 'tin', 'ap': 'nga-sau', 'trang_thai': 'tra_lai', 'nguoi': 'can-bo', 'nguon': GL, 'ly_do': 'Bổ sung thời gian, địa điểm cụ thể và ảnh minh họa của buổi tập huấn.',
   'tieu_de': 'Tập huấn kỹ năng số cho người dân ấp Ngã Sáu',
   'tom_tat': 'Hướng dẫn cài ứng dụng VNeID, nộp hồ sơ trực tuyến.',
   'than_bai': 'Tổ công nghệ số cộng đồng ấp tổ chức buổi hướng dẫn người dân cài đặt, sử dụng ứng dụng định danh điện tử và nộp hồ sơ dịch vụ công trực tuyến.'},
  {'loai': 'tin', 'ap': 'nga-sau', 'trang_thai': 'nhap', 'nguoi': 'can-bo', 'nguon': GL,
   'tieu_de': 'Gương người tốt việc tốt: ông bà Tư giữ vườn cây trăm tuổi',
   'tom_tat': 'Bản nháp đang soạn.', 'than_bai': ''},
  {'loai': 'sach', 'ap': 'nga-sau', 'trang_thai': 'da_duyet', 'ke': 'Quê hương – Lịch sử', 'tac_gia': 'Tri Thức biên soạn', 'anh_bia': A['sach1'], 'nguon': f'Tri Thức biên soạn từ: {N_NLD}; {N_WIKI}; {N_DANTRI}',
   'tieu_de': 'Ngã Sáu – nơi sáu dòng kênh gặp nhau (sách ảnh)',
   'tom_tat': 'Sách điện tử lật trang giới thiệu lịch sử tên đất, dòng kênh, chợ quê và con người ấp Ngã Sáu.',
   'trang': [
     trang('Ngã Sáu', 'Nơi sáu dòng kênh gặp nhau\n\nSách ảnh giới thiệu ấp Ngã Sáu, xã Châu Thành, thành phố Cần Thơ', A['bia_nga_sau'], 'Ảnh minh họa'),
     trang('Lời mở đầu', 'Mỗi miền quê đều có một câu chuyện về tên đất. Với Ngã Sáu, câu chuyện ấy bắt đầu từ những dòng kênh. Cuốn sách nhỏ này giúp các em thiếu nhi, bà con trong ấp và khách phương xa hiểu thêm về quê hương mình.'),
     trang('Sáu dòng kênh', 'Cái Dầu, Xẻo Chồi, Cái Muồng Nhỏ, Cái Muồng Lớn, Kinh Xáng và Long Thạnh: sáu dòng kênh gặp nhau tại một điểm, tạo nên tên gọi Ngã Sáu.', A['bia_nga_sau'], 'Sơ đồ minh họa sáu ngả kênh'),
     trang('Chợ quê', 'Theo các ngả kênh, ghe xuồng chở trái cây, lúa gạo về chợ. Chợ Ngã Sáu từ lâu là nơi giao thương sầm uất của vùng.', A['cho'], 'Ảnh minh họa'),
     trang('Từ thị trấn đến ấp', 'Ngày 10/7/2001, thị trấn Ngã Sáu được thành lập trên cơ sở một phần xã Đông Phước và trở thành trung tâm hành chính của huyện Châu Thành.'),
     trang('Xã Châu Thành hôm nay', 'Từ ngày 01/7/2025, thị trấn Ngã Sáu, thị trấn Mái Dầm và xã Đông Phú hợp thành xã Châu Thành, thành phố Cần Thơ. Xã có 9 ấp với hơn 40 nghìn nhân khẩu.'),
     trang('Miệt vườn trái ngọt', 'Vùng đất phù sa ven sông Hậu nổi tiếng với bưởi Năm Roi, chanh không hạt, mít Thái. Nhiều nhà vườn đã chuyển sang canh tác sinh học, đưa trái cây đi xa.', A['vuon'], 'Ảnh minh họa'),
     trang('Nghĩa tình xóm ấp', 'Ấp Ngã Sáu là một trong bốn ấp của xã không còn hộ nghèo. Đó là kết quả của sự chung sức giữa chính quyền và bà con.', A['giadinh'], 'Ảnh minh họa'),
     trang('Nhà văn hóa ấp', 'Nhà văn hóa ấp là nơi họp ấp, sinh hoạt câu lạc bộ, đọc sách và tra cứu thông tin trên màn hình cảm ứng.', A['nvh'], 'Ảnh minh họa'),
     trang('Lời kết', 'Mời bà con và các em tiếp tục góp ảnh, câu chuyện về quê hương để cuốn sách ngày càng đầy đặn.\n\nNguồn tư liệu: báo Người Lao Động, Dân trí và các văn bản của Nhà nước.'),
   ]},
  {'loai': 'sach', 'ap': None, 'trang_thai': 'da_duyet', 'ke': 'Kỹ năng số', 'tac_gia': 'Tri Thức biên soạn', 'anh_bia': A['sach2'], 'nguon': 'Tri Thức biên soạn, nội dung hướng dẫn chung',
   'tieu_de': 'Sổ tay người dân số', 'tom_tat': 'Hướng dẫn ngắn gọn để dùng điện thoại an toàn, tra cứu thông tin và làm thủ tục trực tuyến.',
   'trang': [
     trang('Sổ tay người dân số', 'Những việc nên biết để dùng điện thoại an toàn và tiện lợi', A['sach2']),
     trang('1. Định danh điện tử', 'Tài khoản định danh điện tử giúp đăng nhập các dịch vụ công trực tuyến. Hãy đến công an xã để được hướng dẫn kích hoạt.'),
     trang('2. Dịch vụ công trực tuyến', 'Nhiều thủ tục có thể nộp hồ sơ trực tuyến, theo dõi kết quả trên điện thoại, không phải đi lại nhiều lần.'),
     trang('3. Nhận biết lừa đảo', 'Không cung cấp mã OTP, mật khẩu cho bất kỳ ai. Cơ quan nhà nước không yêu cầu chuyển tiền qua điện thoại.'),
     trang('4. Hỏi ở đâu?', 'Liên hệ Trung tâm Phục vụ hành chính công xã hoặc tổ công nghệ số cộng đồng tại ấp để được hỗ trợ.', A['hcc']),
   ]},
  {'loai': 'sach', 'ap': None, 'trang_thai': 'cho_duyet', 'nguoi': 'bien-tap', 'ke': 'Nông nghiệp – OCOP', 'tac_gia': 'Tri Thức biên soạn', 'anh_bia': A['sach3'], 'nguon': f'{N_HTX}; một phần {GL.lower()}',
   'tieu_de': 'Sản phẩm đặc trưng xã Châu Thành', 'tom_tat': 'Giới thiệu trái cây và sản phẩm đặc trưng của xã.',
   'trang': [
     trang('Sản phẩm đặc trưng', 'Xã Châu Thành, thành phố Cần Thơ', A['sach3']),
     trang('Bưởi Năm Roi', 'Trồng theo hướng sinh học, ngọt thanh, mọng nước.', A['buoi']),
     trang('Chanh không hạt', 'Vỏ mỏng, nhiều nước, được thị trường ưa chuộng.', A['chanh']),
     trang('Mít Thái', 'Múi dày, giòn, ngọt.', A['mit']),
   ]},
]

DIEM = [
  {'loai': 'nha_van_hoa', 'ap': 'nga-sau', 'ten': 'Nhà văn hóa ấp Ngã Sáu', 'vi_do': VI + 0.0012, 'kinh_do': KINH - 0.0010, 'anh_bia': A['nvh'],
   'mo_ta': 'Nơi họp ấp, sinh hoạt câu lạc bộ, đọc sách và tra cứu thông tin trên màn hình cảm ứng.', 'gio_mo_cua': 'Thứ Hai - thứ Bảy: 7:00 - 11:00, 13:30 - 17:00',
   'gio_theo_ngay': {str(t): '07:00-11:00, 13:30-17:00' for t in range(1, 7)} | {'7': 'Nghỉ'},
   'noi_bat': 'Màn hình cảm ứng tra cứu tin tức, bản đồ, sản phẩm của ấp\nTủ sách và góc đọc cho thiếu nhi\nNơi họp ấp, sinh hoạt câu lạc bộ',
   'gui_xe': 'Sân trước nhà văn hóa', 'loi_xe_lan': 'co', 'phi_tham_quan': 'Miễn phí', 'nguon': GL},
  {'loai': 'diem_van_hoa', 'ap': 'nga-sau', 'ten': 'Ngã sáu dòng kênh', 'vi_do': VI, 'kinh_do': KINH, 'anh_bia': A['bia_nga_sau'],
   'mo_ta': 'Nơi sáu dòng kênh Cái Dầu, Xẻo Chồi, Cái Muồng Nhỏ, Cái Muồng Lớn, Kinh Xáng và Long Thạnh gặp nhau, gốc của tên gọi Ngã Sáu.', 'nguon': f'{N_NLD}. Tọa độ ước lượng, cần đo lại'},
  {'loai': 'cho_dich_vu', 'ap': 'nga-sau', 'ten': 'Chợ Ngã Sáu', 'vi_do': VI - 0.0008, 'kinh_do': KINH + 0.0012, 'anh_bia': A['cho'],
   'mo_ta': 'Chợ truyền thống của vùng Ngã Sáu, nơi bà con trao đổi nông sản, trái cây miệt vườn.', 'gio_mo_cua': 'Sáng sớm đến trưa hằng ngày', 'nguon': f'Có thật; mô tả và tọa độ {GL.lower()}'},
  {'loai': 'co_quan', 'ap': None, 'ten': 'Trung tâm Phục vụ hành chính công xã Châu Thành', 'vi_do': VI + 0.0020, 'kinh_do': KINH + 0.0025, 'anh_bia': A['hcc'],
   'mo_ta': 'Tiếp nhận, trả kết quả thủ tục hành chính; có ki-ốt tự động nộp, nhận hồ sơ 24/7.', 'dia_chi': 'Trụ sở UBND xã Châu Thành (địa chỉ cần xác minh)',
   'gio_mo_cua': 'Giờ hành chính; ki-ốt tự động 24/7', 'nguon': f'{N_DCS}. Tọa độ giả lập'},
  {'loai': 'co_so_ocop', 'ap': 'nga-sau', 'ten': 'Vườn trái cây sinh học ven kênh Cái Muồng', 'vi_do': VI - 0.0030, 'kinh_do': KINH - 0.0035, 'anh_bia': A['vuon'],
   'mo_ta': 'Vườn bưởi, chanh, mít canh tác theo hướng sinh học; nhận khách tham quan theo hẹn.', 'gio_mo_cua': 'Theo hẹn',
   'ds_anh': [{'anh': A['buoi'], 'chu_thich': 'Bưởi Năm Roi', 'tac_gia': 'Ảnh minh họa'},
              {'anh': A['chanh'], 'chu_thich': 'Chanh không hạt', 'tac_gia': 'Ảnh minh họa'},
              {'anh': A['mit'], 'chu_thich': 'Mít Thái', 'tac_gia': 'Ảnh minh họa'}],
   'noi_bat': 'Bưởi Năm Roi, chanh không hạt, mít Thái trồng theo hướng sinh học\nĂn trái cây tại vườn, mua mang về làm quà\nGần điểm dừng chân miệt vườn, có thể đi xuồng ngắm kênh',
   'duong_vao': '[Mô tả đoạn đường cuối do ấp ghi, ví dụ: qua cầu, rẽ trái đi thêm 100 m theo đường đất, cổng vườn có bảng xanh]',
   'gui_xe': 'Có chỗ gửi xe máy trong vườn', 'loi_xe_lan': 'mot_phan',
   'lien_he': '[Số điện thoại chủ vườn]', 'cong_khai_lien_he': False, 'nguon': GL},
  {'loai': 'du_lich', 'ap': 'nga-sau', 'ten': 'Điểm dừng chân miệt vườn Cái Muồng', 'vi_do': VI - 0.0045, 'kinh_do': KINH - 0.0010, 'anh_bia': A['vuon'],
   'mo_ta': 'Điểm dừng chân ven kênh, thưởng thức trái cây tại vườn, đi xuồng ngắm kênh rạch.', 'trang_thai': 'cho_duyet', 'nguoi': 'can-bo', 'nguon': GL},
  {'loai': 'nha_van_hoa', 'ap': 'tan-hung', 'ten': 'Nhà văn hóa ấp Tân Hưng', 'vi_do': VI + 0.012, 'kinh_do': KINH + 0.010, 'anh_bia': A['nvh'], 'mo_ta': 'Nhà văn hóa ấp.', 'nguon': GL},
  {'loai': 'nha_van_hoa', 'ap': 'thuan-hung', 'ten': 'Nhà văn hóa ấp Thuận Hưng', 'vi_do': VI - 0.010, 'kinh_do': KINH + 0.014, 'anh_bia': A['nvh'], 'mo_ta': 'Nhà văn hóa ấp.', 'nguon': GL},
  {'loai': 'nha_van_hoa', 'ap': 'dong-phu', 'ten': 'Nhà văn hóa ấp Đông Phú', 'vi_do': VI + 0.018, 'kinh_do': KINH + 0.030, 'anh_bia': A['nvh'], 'mo_ta': 'Nhà văn hóa ấp.', 'nguon': GL},
]

SAN_PHAM = [
  {'ten': 'Bưởi Năm Roi sinh học', 'chu_the': 'HTX Trái cây sinh học OCOP', 'ap': 'nga-sau', 'diem': 'Vườn trái cây sinh học ven kênh Cái Muồng', 'anh_bia': A['buoi'],
   'mua_vu': 'Quanh năm, rộ tháng 8 - 12', 'mo_ta': 'Bưởi canh tác bằng phân hữu cơ và chế phẩm sinh học, có kho lạnh bảo quản sau thu hoạch; đã xuất khẩu sang một số nước châu Âu.', 'nguon': N_HTX},
  {'ten': 'Chanh không hạt', 'chu_the': 'HTX Trái cây sinh học OCOP', 'ap': 'nga-sau', 'diem': 'Vườn trái cây sinh học ven kênh Cái Muồng', 'anh_bia': A['chanh'],
   'mua_vu': 'Quanh năm', 'mo_ta': 'Chanh không hạt canh tác sinh học, vỏ mỏng, nhiều nước.', 'nguon': N_HTX},
  {'ten': 'Mít Thái', 'chu_the': 'HTX Trái cây sinh học OCOP', 'ap': 'nga-sau', 'anh_bia': A['mit'],
   'mua_vu': 'Quanh năm', 'mo_ta': 'Mít Thái múi dày, giòn, ngọt.', 'nguon': N_HTX},
  {'ten': 'Trà mãng cầu xiêm sấy lạnh', 'chu_the': '[Tên chủ thể giả lập]', 'ap': 'nga-sau', 'anh_bia': A['tra'], 'hang_sao': 3, 'nam_cong_nhan': 2026,
   'mua_vu': 'Quanh năm', 'gia_tham_khao': '[Giá tham khảo]', 'mo_ta': 'Sản phẩm giả lập để minh họa cách hiển thị sản phẩm OCOP có hạng sao.', 'nguon': GL},
  {'ten': 'Mứt chanh dây (đề nghị đăng)', 'chu_the': '[Tên hộ sản xuất giả lập]', 'ap': 'nga-sau', 'trang_thai': 'cho_duyet', 'nguoi': 'can-bo',
   'mo_ta': 'Đề nghị của ấp đưa sản phẩm của hộ sản xuất lên bản đồ.', 'nguon': GL},
]

du = {
  'phien_ban': 1,
  'mo_ta': 'Bộ dữ liệu mẫu cho bản trình diễn: ấp Ngã Sáu và 8 ấp còn lại của xã Châu Thành. Do Công ty CP Tin học Tri Thức biên soạn.',
  'nguoi_mau': {
    'he-thong': {'id': 'du-lieu-mau:he-thong', 'ho_ten': 'Dữ liệu mẫu (Tri Thức)', 'vai_tro': ['duyet_noi_dung']},
    'can-bo': {'id': 'du-lieu-mau:can-bo-nga-sau', 'ho_ten': 'Cán bộ ấp Ngã Sáu (mẫu)', 'vai_tro': ['can_bo_ap'], 'ap': 'nga-sau'},
    'bien-tap': {'id': 'du-lieu-mau:bien-tap-xa', 'ho_ten': 'Biên tập viên xã (mẫu)', 'vai_tro': ['duyet_noi_dung']},
  },
  'ap': AP, 'noi_dung': NOI_DUNG, 'diem': DIEM, 'san_pham': SAN_PHAM,
}
(GOC / 'du-lieu-mau.json').write_text(json.dumps(du, ensure_ascii=False, indent=1), encoding='utf-8')
print(len(AP), 'ấp,', len(NOI_DUNG), 'nội dung,', len(DIEM), 'điểm,', len(SAN_PHAM), 'sản phẩm,', len(list(ANH.glob('*.svg'))), 'ảnh')
