import type { Cuon, Khoi, LoaiLuuY, MaCuon, Muc, TenGoiHd } from './kieu.js';

// Hàm dựng khối cho gọn.
const P = (chu: string): Khoi => ({ loai: 'doan', chu });
const BUOC = (...ds: string[]): Khoi => ({ loai: 'buoc', ds });
const DS = (...ds: string[]): Khoi => ({ loai: 'ds', ds });
const LY = (muc: LoaiLuuY, ...ds: string[]): Khoi => ({ loai: 'luu-y', muc, ds });
const BANG = (cot: string[], dong: string[][]): Khoi => ({ loai: 'bang', cot, dong });
const M = (id: string, tieuDe: string, ...khoi: Khoi[]): Muc => ({ id, tieuDe, khoi });

function cuonBatDau(tg: TenGoiHd, diaChi: string): Cuon {
  const { capTren: x, coSo: a } = tg;
  const qt = `${diaChi}/quan-tri/`;
  return {
    ma: 'bat-dau', ten: 'Bắt đầu', danhCho: 'Mọi cán bộ có tài khoản',
    tomTat: `Đăng nhập, bố cục trang quản trị và quy trình đưa một nội dung lên màn hình ${a}.`,
    muc: [
      M('he-thong', 'Hệ thống gồm những gì',
        DS(
          `**Màn hình tại ${a}:** màn hình cảm ứng 55 inch đặt dọc ở nhà văn hóa ${a}. Khi có người đến gần, cảm biến radar nhận biết và màn hình chào, mời chạm để xem. Màn hình tự cập nhật nội dung mới và vẫn chạy bằng nội dung đã lưu khi mất mạng.`,
          `**Trang trên điện thoại:** người dân mở bằng cách quét mã QR hoặc gõ địa chỉ **${diaChi}**. Không cần cài đặt, không cần tài khoản.`,
          `**Trang quản trị:** dành cho cán bộ, địa chỉ **${qt}**. Cán bộ ${a} soạn và đề xuất nội dung; cán bộ ${x} duyệt, quản lý màn hình, xem thống kê.`,
        ),
        BANG(['Vai trò', 'Là ai', 'Công việc chính'], [
          ['**Người dân**', 'Người dân, học sinh, du khách', `Xem tin tức, lịch sử ${a}, sách, bản đồ, chỉ đường, sản phẩm OCOP trên màn hình và điện thoại`],
          [`**Cán bộ ${a}**`, `Trưởng ${a}, cán bộ văn hóa ${a}`, `Viết bài, soạn sách, đề xuất điểm bản đồ và sản phẩm của ${a}; theo dõi màn hình ${a} mình`],
          ['**Cán bộ duyệt nội dung**', `Công chức Văn hóa – Xã hội ${x}`, `Duyệt, trả lại, gỡ nội dung; đề nghị của chủ thể OCOP; mã QR, tuyến tham quan, lịch phát, hồ sơ ${a}, thống kê, nhật ký`],
          [`**Quản trị ${x}**`, `Người được UBND ${x} giao quản trị hệ thống`, 'Mọi việc của cán bộ duyệt, thêm chọn giao diện, giao tài khoản chủ thể OCOP, đề nghị cấp, khóa tài khoản cán bộ'],
          ['**Kỹ thuật viên**', `Cán bộ CNTT của ${x}, đơn vị hỗ trợ`, 'Thêm, kích hoạt, cấu hình màn hình; kết nối và thử radar; gửi lệnh từ xa; xử lý sự cố'],
          ['**Chủ thể OCOP**', 'Chủ cơ sở sản xuất, hợp tác xã', 'Đề nghị cập nhật giá, mùa vụ, liên hệ, ảnh của sản phẩm, cơ sở'],
        ]),
      ),
      M('dang-nhap', 'Đăng nhập',
        BUOC(
          `Mở trình duyệt (Chrome, Edge, Firefox hoặc Safari bản mới) trên máy tính hoặc điện thoại, vào địa chỉ **${qt}** và bấm **Đăng nhập**.`,
          'Hệ thống chuyển sang trang đăng nhập tập trung. Nhập **tên đăng nhập** và **mật khẩu** được cấp.',
          'Lần đầu đăng nhập: đổi mật khẩu theo yêu cầu. Mật khẩu mới dài ít nhất 12 ký tự, có chữ hoa, chữ thường và chữ số, không trùng tên đăng nhập, thư điện tử hay 5 mật khẩu gần nhất; hệ thống báo nếu chưa đạt.',
          'Nếu hệ thống yêu cầu cài **xác thực hai lớp**: mở ứng dụng Google Authenticator hoặc Microsoft Authenticator trên điện thoại, quét mã hiện trên màn hình, nhập mã 6 số. Các lần sau chỉ cần nhập mã 6 số đang hiện trên ứng dụng.',
        ),
        P('Hệ thống mở trang làm việc đúng với vai trò của tài khoản.'),
        LY('luu-y', 'Trong thời gian chạy thử, bước xác thực hai lớp có thể chưa bật. Khi đơn vị bật lại, hệ thống yêu cầu cài ở lần đăng nhập kế tiếp.'),
        LY('quan-trong',
          'Không cho người khác dùng tài khoản của mình; mọi thao tác đều được ghi vào **Nhật ký thao tác** theo tên người thực hiện.',
          'Phiên đăng nhập tự kết thúc khi đóng trình duyệt. Dùng máy chung thì bấm nút **Đăng xuất** (biểu tượng mũi tên, góc trên bên phải) khi xong việc.',
          `Quên mật khẩu hoặc mất điện thoại cài ứng dụng xác thực: báo quản trị ${x} để đề nghị đơn vị hỗ trợ cấp lại.`,
        ),
      ),
      M('bo-cuc', 'Bố cục trang quản trị',
        DS(
          `**Phạm vi làm việc** (góc trên): *Cấp ${x}* hoặc *Cấp ${a} · tên ${a}*. Cán bộ ${a} chỉ thấy và soạn nội dung của ${a} mình.`,
          `**Menu bên trái:** các mục được phép dùng; menu khác nhau theo vai trò. Số cạnh một mục (ví dụ **Hàng chờ duyệt**) là số việc đang chờ. Trên điện thoại, bấm nút ba gạch để mở menu.`,
          '**Góc trên bên phải:** họ tên, vai trò của người đang đăng nhập, nút **Hướng dẫn** (mở đúng phần hướng dẫn của trang đang xem) và nút **Đăng xuất**.',
          'Danh sách bài viết, sách, điểm, sản phẩm có ô **Trạng thái** và ô **Tìm theo tên** để lọc; hàng chờ duyệt lọc theo loại.',
        ),
        LY('meo', 'Mục **Hướng dẫn** ở cuối menu luôn có sẵn. Mỗi người thấy hướng dẫn của vai trò mình; ô **Tìm trong hướng dẫn** giúp tra nhanh một thao tác.'),
      ),
      M('quy-trinh', `Quy trình đưa một nội dung lên màn hình ${a}`,
        P(`Mọi bài viết, sách, điểm bản đồ, sản phẩm đều qua bước duyệt của ${x} trước khi người dân nhìn thấy:`),
        BUOC(
          `**Soạn:** cán bộ ${a} (hoặc cán bộ ${x}) soạn và bấm **Lưu bản nháp**. Bản nháp chỉ người soạn và cán bộ ${x} thấy.`,
          '**Gửi duyệt:** soạn xong, bấm **Gửi duyệt**. Nội dung chuyển sang trạng thái *Chờ duyệt*.',
          '**Duyệt:** cán bộ duyệt xem và bấm **Duyệt** (nội dung *Đã đăng*) hoặc **Trả lại** kèm lý do (nội dung *Bị trả lại*, người soạn sửa rồi gửi lại).',
          `**Hiển thị:** nội dung đã đăng hiện ngay trên điện thoại; màn hình tại ${a} nhận ở lần đồng bộ tiếp theo (tối đa khoảng 5 phút).`,
        ),
        LY('quan-trong', 'Người soạn, hoặc người đã sửa nội dung kể từ lần duyệt trước, **không tự duyệt** được nội dung đó (kể cả người duyệt tự sửa bài). Mọi nội dung đều có người thứ hai kiểm tra.'),
        BANG(['Trạng thái', 'Ý nghĩa'], [
          ['*Bản nháp*', 'Đang soạn, chưa gửi. Người soạn sửa, xóa được.'],
          ['*Chờ duyệt*', `Đã gửi, đang chờ cán bộ ${x} xem xét. Không sửa được trong lúc chờ.`],
          ['*Đã đăng*', 'Đang hiển thị cho người dân.'],
          ['*Bị trả lại*', 'Cán bộ duyệt yêu cầu sửa; lý do hiện ngay dưới tiêu đề.'],
          ['*Đã gỡ*', `Không còn hiển thị, vẫn lưu lại để tra cứu. Cán bộ ${a} không sửa được bài đã gỡ, chỉ gửi duyệt lại nguyên bài; người duyệt hoặc quản trị ${x} sửa nếu cần.`],
        ]),
      ),
      M('thuat-ngu', 'Thuật ngữ',
        BANG(['Thuật ngữ', 'Giải thích'], [
          ['**OCOP**', 'Chương trình Mỗi xã một sản phẩm; sản phẩm được xếp hạng từ 3 đến 5 sao.'],
          ['**Mã QR**', 'Ô vuông mã vạch; quét bằng camera điện thoại để mở đúng trang thông tin.'],
          ['**Radar**', 'Cảm biến sóng nhỏ gắn ở màn hình, chỉ nhận biết có người đứng trước màn hình và khoảng cách; không ghi hình, không nhận dạng ai.'],
          ['**Đồng bộ**', `Màn hình tại ${a} tự tải nội dung mới từ hệ thống (5 phút một lần).`],
          ['**Mã kích hoạt**', `Mã 8 ký tự (dạng XXXX-XXXX) do trang quản trị cấp, nhập một lần trên màn hình mới để gắn màn hình vào ${a}.`],
          ['**Chủ thể**', 'Tài khoản của chủ cơ sở, chủ sản phẩm được giao để tự đề nghị cập nhật thông tin.'],
          ['**Đường vào**', 'Lời chỉ dẫn đoạn cuối mà bản đồ không có (rẽ hẻm nào, mốc dễ thấy, chỗ gửi xe), do cán bộ ghi cho từng điểm.'],
        ]),
      ),
      M('ho-tro', 'Liên hệ hỗ trợ',
        P('**Công ty Cổ phần Tin học Tri Thức** (đơn vị hỗ trợ kỹ thuật)'),
        DS('Điện thoại: **088 679 2809**', 'Thư điện tử: **trithuc@trithucsoft.vn**', 'Trang thông tin: **www.trithucsoft.vn**'),
        P(`Khi báo sự cố, cho biết: tên ${a}, tên màn hình (hoặc tài khoản), thời điểm xảy ra, ảnh chụp màn hình lỗi nếu có.`),
      ),
    ],
  };
}

function cuonNguoiDan(tg: TenGoiHd, diaChi: string): Cuon {
  const { capTren: x, coSo: a, CoSo: A } = tg;
  return {
    ma: 'nguoi-dan', ten: 'Người dân', danhCho: 'Người dân, học sinh, du khách',
    tomTat: `Xem tin tức, sách, bản đồ, chỉ đường, sản phẩm OCOP trên màn hình tại ${a} và trên điện thoại. Không cần tài khoản.`,
    muc: [
      M('man-hinh-cho', `Màn hình tại nhà văn hóa ${a}: bắt đầu`,
        P(`Khi không có ai, màn hình dịu sáng và lần lượt trình chiếu lịch sắp tới của ${a}, tin nổi bật. Khi bà con đi tới, màn hình sáng lên, chữ to dễ đọc từ xa; đến gần và đứng lại vài giây thì màn hình chào và mời **Chạm để xem**.`),
        DS('**Chạm** vào bất kỳ chỗ nào trên màn hình để bắt đầu.', '**Mã QR** ở góc màn hình: quét bằng điện thoại để xem tiếp trên máy của mình.'),
        P(`Trang chính có tên ${a}, giờ, tin nổi bật, sáu ô chuyên mục (**Tin chính sách**, **Lịch sử ấp**, **Thư viện sách**, **Ảnh và video**, **Bản đồ ấp**, **Sản phẩm OCOP**) và khung **Tuần này ở ${a}** (lịch họp, tiêm chủng, chi trả, thu gom rác… trong 7 ngày tới; chạm **Xem cả lịch** để xem 30 ngày). Chạm vào ô để mở.`),
        P('Nút **Chữ to** phóng to chữ cho dễ đọc; màn hình tự trở về cỡ chữ thường khi bà con rời đi.'),
      ),
      M('man-hinh-xem', `Màn hình tại ${a}: xem một nội dung`,
        DS(
          '**Mã QR**: mở đúng trang đang xem trên điện thoại (lưu lại, chia sẻ, chỉ đường).',
          '**Nghe đọc**: màn hình đọc to nội dung bằng giọng tiếng Việt. Chạm lần nữa để dừng.',
          '**Quay lại** về trang trước; **Trang chính** về sáu ô chuyên mục.',
          '**Thư viện sách**: sách xếp trên từng kệ (Sách mới, Quê hương – Lịch sử…). Chạm ô tìm để hiện bàn phím, gõ không dấu cũng được. Chạm một cuốn để mở; kéo góc trang hoặc chạm mũi tên để lật như sách giấy. **Xem 1 trang** để xem trang to; **Đọc tiếp trên điện thoại** hiện mã QR mở đúng trang đang đọc. Sách tự gấp lại sau 90 giây không chạm.',
          '**Lưu mang về**: lưu bài, sự kiện, điểm, sản phẩm đang xem (tối đa 12 mục). Chạm nút **Mang về** ở dưới cùng để hiện **một mã QR** cho tất cả; quét một lần là mang hết về điện thoại, không cần cài ứng dụng, không cần đăng nhập.',
        ),
        LY('luu-y',
          'Bà con rời đi và không chạm nữa, màn hình nói lời cảm ơn kèm mã QR các mục đã lưu trong vài giây, rồi xóa lịch sử xem và về chế độ chờ để người đến sau dễ dùng.',
          'Ngoài giờ hoạt động (mặc định 06:00–21:30), màn hình tự tắt và bật lại vào sáng hôm sau.',
        ),
      ),
      M('mang-ve', `Trên điện thoại: các mục mang về và lịch của ${a}`,
        DS(
          'Quét mã **Mang về** trên màn hình: điện thoại mở trang **Đã mang về** với các mục vừa lưu (đánh dấu *Vừa lưu*). Danh sách được giữ trên điện thoại để xem lại; bấm **×** để bỏ một mục hoặc **Xóa cả danh sách trên điện thoại này**.',
          `Trang chủ trên điện thoại có mục **Sắp tới ở ${a}**. Mở một sự kiện, bấm **Thêm vào lịch điện thoại** để điện thoại tự nhắc trước 1 giờ.`,
        ),
      ),
      M('man-hinh-ban-do', `Màn hình tại ${a}: bản đồ và chỉ đường`,
        BUOC(
          `Chạm ô **Bản đồ ấp**. Chọn **Ấp mình** (các điểm trong ${a}) hoặc **Cả ${x}**.`,
          `Chạm tên một điểm trong danh sách. Bản đồ vẽ đường đi từ nhà văn hóa (*Bạn đang ở đây*) đến điểm đó, kèm thời gian, quãng đường ước tính và các bước rẽ.`,
          'Chọn **Xe máy** hoặc **Đi bộ** để xem thời gian theo cách đi.',
          'Quét mã QR **Quét để mang đường đi theo** để mở đúng đường đi đó trên điện thoại rồi đi theo.',
        ),
        P('Ở trang chi tiết một điểm, nút **Chỉ đường từ đây** mở ngay bản đồ với đường đi đến điểm. Mục **Đường vào** (nếu có) là lời chỉ dẫn đoạn cuối của người địa phương.'),
        LY('luu-y', 'Nếu hiện dòng *Hướng đi theo đường chim bay*, máy chủ chưa tìm được đường theo đường sá: đường vẽ thẳng chỉ để biết hướng. Quét mã để xem đường chi tiết trên điện thoại.'),
      ),
      M('dien-thoai', `Trên điện thoại: trang chủ của ${x}`,
        P(`Quét mã QR (dán tại điểm đến, quầy sản phẩm, trên màn hình) hoặc mở **${diaChi}**.`),
        DS(
          '**EN**: chuyển giao diện sang tiếng Anh cho du khách; bấm **VI** để về tiếng Việt.',
          '**Ô tìm kiếm**: gõ tên điểm, sản phẩm, bài viết; gõ không dấu vẫn tìm được (ví dụ “buoi” ra “Bưởi”).',
          '**Lối tắt**: **Tin tức**, **Lịch sử**, **Sách**, **Ảnh, video**.',
          '**Đặc sản, OCOP**: vuốt ngang để xem; **Xem tất cả** để mở danh sách.',
          `Cuối trang có danh sách **Các ${a}**; bấm tên ${a} để xem giới thiệu và nội dung riêng.`,
          'Thanh dưới cùng: **Trang chủ**, **Bản đồ**, **OCOP**, **Tin tức**.',
        ),
        P('Trang bài viết có nút **Chia sẻ** (gửi qua Zalo, Messenger…) và **Nghe đọc** (điện thoại đọc to, tiện cho người lớn tuổi).'),
      ),
      M('dien-thoai-ban-do', 'Trên điện thoại: bản đồ và chỉ đường',
        DS(
          '**Bản đồ**: lọc theo lớp (chợ, điểm văn hóa, nhà văn hóa, cơ quan, cơ sở OCOP…); bấm chấm màu để xem tên điểm; dùng hai ngón tay để phóng to.',
          '**Tuyến tham quan**: hành trình gợi ý nối nhiều điểm theo thứ tự đi.',
          '**Trang một điểm**: giới thiệu, giờ mở cửa (tự báo *Đang mở* hay *Đã đóng*), phí tham quan, chỗ gửi xe, nút **Nghe đọc**, **Xem trên bản đồ**, **Chỉ đường**.',
        ),
        P('Cách chỉ đường:'),
        BUOC(
          'Bấm **Chỉ đường** ở trang điểm hoặc trang sản phẩm.',
          `Bấm **Dùng vị trí của tôi** và cho phép trình duyệt dùng vị trí. Vị trí chỉ dùng để tìm đường, không lưu lại. Mở từ mã QR trên màn hình tại ${a} thì đường đi bắt đầu từ nhà văn hóa; bấm **Đi từ vị trí của tôi** để đổi.`,
          'Chọn **Xe máy** hoặc **Đi bộ**. Trang hiện thời gian, quãng đường, các bước rẽ và mục **Đường vào** (nếu có).',
          'Cần dẫn đường bằng giọng nói thì bấm **Mở Google Maps**. Đi lạc thì bấm **Tìm lại từ chỗ tôi đang đứng**.',
        ),
        LY('luu-y', 'Không lấy được vị trí: mở cài đặt trình duyệt, cho phép vị trí cho trang này, ra chỗ thoáng hoặc bật định vị (GPS) rồi thử lại.'),
      ),
      M('dien-thoai-san-pham', 'Trên điện thoại: sản phẩm OCOP, đặc sản',
        P('Trang sản phẩm có ảnh, hạng sao OCOP, mùa vụ, giá tham khảo. Bấm **Nơi sản xuất** để xem cơ sở, giờ mở cửa, liên hệ (nếu chủ cơ sở đồng ý công khai); bấm **Chỉ đường** để đến nơi sản xuất, điểm bán.'),
        LY('meo',
          'Trên Android (Chrome) hoặc iPhone (Safari), chọn **Thêm vào Màn hình chính** trong menu trình duyệt để có biểu tượng mở nhanh như một ứng dụng.',
          'Trang đã mở vẫn xem lại được khi mất sóng; phía trên hiện dòng *Đang ngoại tuyến – hiển thị dữ liệu đã lưu*.',
        ),
      ),
      M('hoi-dap', 'Câu hỏi thường gặp',
        BANG(['Câu hỏi', 'Trả lời'], [
          ['Màn hình có quay phim, chụp ảnh người dân không?', 'Không. Radar chỉ biết có người và khoảng cách. Nếu dùng camera, hình chỉ được so độ sáng ngay trên máy, không lưu, không gửi đi, không nhận dạng khuôn mặt.'],
          ['Mất mạng thì màn hình còn dùng được không?', 'Được. Màn hình chạy bằng nội dung đã lưu và tự cập nhật lại khi có mạng.'],
          ['Ban đêm có người đi ngang, màn hình có sáng lên không?', 'Không. Ngoài giờ hoạt động, màn hình chỉ đếm lượt người đến, không bật đèn nền, không chào.'],
          ['Có phải cài ứng dụng trên điện thoại không?', 'Không. Chỉ cần quét mã QR hoặc mở địa chỉ trang bằng trình duyệt.'],
        ]),
      ),
    ],
  };
}

function cuonCanBoAp(tg: TenGoiHd, diaChi: string): Cuon {
  const { capTren: x, coSo: a, CoSo: A } = tg;
  return {
    ma: 'can-bo-ap', ten: `Cán bộ ${a}`, danhCho: `Trưởng ${a}, cán bộ văn hóa ${a}; cán bộ ${x} khi tự soạn nội dung`,
    tomTat: `Soạn nội dung của ${a} mình và gửi lên ${x} duyệt; theo dõi màn hình ${a}.`,
    muc: [
      M('trang-cua-ap', `Trang của ${a}`,
        P(`Sau khi đăng nhập, cán bộ ${a} vào thẳng **Trang của ${a}**:`),
        DS(
          '**Việc cần làm**: nội dung bị trả lại cần sửa, bản nháp chưa gửi, nội dung đang chờ duyệt.',
          `**Mức hoàn thiện dữ liệu**: năm tiêu chí: có giới thiệu ${a}, vị trí nhà văn hóa, bài viết, điểm trên bản đồ, sản phẩm đặc trưng.`,
          '**Thêm nhanh**: lối tắt viết bài, đề xuất điểm, đề xuất sản phẩm.',
        ),
      ),
      M('viet-bai', 'Viết bài (tin tức, lịch sử, album ảnh, video, sự kiện)',
        P('**Đường dẫn:** menu **Nội dung › Bài viết**. Danh sách lọc được theo **Trạng thái** và **Loại**.'),
        BUOC(
          'Bấm **Viết bài mới**.',
          `Chọn **Loại nội dung** (Tin tức; Lịch sử, truyền thống; Album ảnh; Video; **Sự kiện, lịch sinh hoạt** cho lịch họp, tiêm chủng, chi trả, thu gom rác…) và **Phạm vi hiển thị**. Với sự kiện, nhập thêm **Bắt đầu** (bắt buộc), **Kết thúc** (để trống: tự ẩn sau 3 tiếng) và **Địa điểm**; sự kiện hiện ở khung **Tuần này ở ${a}** trong 7 ngày trước đó và tự ẩn khi đã qua. Cán bộ ${a} mặc định là ${a} mình; cán bộ ${x} có thể chọn **Toàn ${x}** để hiện ở mọi ${a}.`,
          'Nhập **Tiêu đề** (bắt buộc), **Tóm tắt** (tối đa 500 ký tự, được đọc đầu tiên khi bấm Nghe đọc) và **Thân bài** (xuống dòng hai lần để tách đoạn).',
          'Nếu cần: **Hẹn giờ đăng** (để trống là đăng ngay khi được duyệt), **Hẹn giờ gỡ** (cho thông báo có thời hạn), **Chọn ảnh** bìa, **Nguồn tư liệu**, đánh dấu **Có dùng AI hỗ trợ** nếu có dùng công cụ trí tuệ nhân tạo để biên tập.',
          'Bấm **Lưu bản nháp**.',
        ),
        LY('luu-y',
          'Hệ thống tự thu nhỏ ảnh (JPG, PNG, WebP) và xóa thông tin vị trí chụp trước khi tải lên; không cần thu nhỏ trước.',
          `Chỉ đăng ảnh do ${a}, ${x} chụp hoặc được phép sử dụng. Không đăng ảnh có thông tin cá nhân (giấy tờ, số điện thoại) của người dân khi chưa được đồng ý.`,
        ),
      ),
      M('gui-duyet', 'Gửi duyệt và sửa nội dung bị trả lại',
        BUOC(
          'Ở danh sách, bài vừa lưu có trạng thái *Bản nháp*. Bấm **Sửa** để sửa tiếp, **Xóa** để xóa hẳn bản nháp.',
          `Soạn xong, bấm **Gửi duyệt**. Trạng thái chuyển thành *Chờ duyệt*; trong lúc chờ không sửa được.`,
          'Nếu bị trả lại: lý do hiện ngay dưới tiêu đề, trạng thái *Bị trả lại*. Bấm **Sửa**, sửa theo góp ý, lưu rồi bấm **Gửi duyệt** lần nữa.',
        ),
      ),
      M('soan-sach', 'Soạn sách điện tử',
        P('**Đường dẫn:** menu **Nội dung › Sách điện tử**. Có hai cách làm sách: **soạn từng trang** (chữ và ảnh, tự chia trang vừa màn hình) hoặc **tải tệp PDF** có sẵn (mỗi trang PDF thành một trang sách).'),
        BUOC(
          'Bấm **Tạo sách mới**, nhập tên sách, **Tác giả**, chọn **Kệ** (Quê hương – Lịch sử, Kỹ năng số…), giới thiệu ngắn, ảnh bìa rồi **Lưu bản nháp**.',
          'Bấm **Soạn trang**. Cách 1: nhập **Tiêu đề trang**, **Nội dung**, **Chọn ảnh** và **Chú thích ảnh**. Cách 2: đánh dấu ô **Tôi xác nhận xã có quyền phổ biến tài liệu này** (sách có bản quyền của người khác không được đưa lên), bấm **Tải sách từ tệp PDF**, chọn tệp (tối đa 500 trang, 100 MB) và chờ thanh tiến độ chạy hết; bấm **Dừng** nếu chọn nhầm tệp.',
          'Dùng **Thêm trang** để thêm; mũi tên lên, xuống để đổi thứ tự; thùng rác để xóa trang. Bấm **Xem thử lật trang** để xem như người dân sẽ thấy.',
          'Bấm **Lưu các trang**, quay lại danh sách và bấm **Gửi duyệt**.',
        ),
      ),
      M('them-diem', 'Đề xuất điểm trên bản đồ',
        P('**Đường dẫn:** menu **Bản đồ số › Điểm trên bản đồ › Thêm điểm**.'),
        BUOC(
          `Chọn **Lớp bản đồ** (Di tích, Điểm văn hóa, Nhà văn hóa ấp, Điểm du lịch, Cơ sở sản xuất, OCOP, Chợ, dịch vụ, Cơ quan, hành chính công), nhập **Tên điểm**, **Điểm nổi bật**, **Mô tả, giới thiệu**, chọn **Ảnh đại diện**.`,
          'Nhập **Vĩ độ** và **Kinh độ**. Cách lấy: mở Google Maps tại điểm, nhấn giữ vào vị trí, chép dãy số hiện ra (số đầu là vĩ độ, số sau là kinh độ). Bấm **Kiểm tra vị trí trên bản đồ** để xem lại.',
          `Bấm **Thử chỉ đường từ nhà văn hóa** (chọn **Xe máy** hoặc **Đi bộ**) để xem đường đi người dân sẽ thấy. Đoạn cuối chưa đúng (hẻm nhỏ, cầu khỉ, cổng sau…) thì ghi rõ ở ô **Đường vào**: rẽ hẻm nào, mốc dễ thấy, chỗ gửi xe, cổng nào.`,
          'Phần **Thông tin cho khách**: **Giờ mở cửa từng ngày** (ghi như 07:00-11:00, 13:30-17:00; hoặc Nghỉ, Theo hẹn, Cả ngày; nút chép giờ Thứ Hai cho các ngày khác), **Phí tham quan**, **Gửi xe**, **Lối đi cho xe lăn**.',
          'Nhập **Liên hệ**, **Nguồn thông tin**, bấm **Lưu bản nháp** rồi **Gửi duyệt**.',
        ),
        LY('quan-trong', 'Chỉ đánh dấu **Chủ cơ sở đã đồng ý công khai thông tin liên hệ** khi có sự đồng ý của chủ cơ sở; nếu không, số liên hệ không hiện cho người dân.'),
        LY('luu-y', `Dòng báo *đường chim bay* khi thử chỉ đường nghĩa là máy chủ chưa có dữ liệu đường sá hoặc không tìm được đường; người dân sẽ được gợi ý mở Google Maps.`),
      ),
      M('them-san-pham', `Đề xuất sản phẩm của ${a}`,
        P('**Đường dẫn:** menu **Bản đồ số › Sản phẩm, OCOP › Thêm sản phẩm**. Nhập tên sản phẩm, chủ thể sản xuất, nơi sản xuất (chọn điểm đã có trên bản đồ), chứng nhận OCOP (nếu có), mùa vụ, giá tham khảo, mô tả, ảnh; lưu và gửi duyệt như bài viết.'),
      ),
      M('man-hinh-ap', `Theo dõi màn hình và thống kê của ${a}`,
        P(`Menu **Màn hình ${a} › Màn hình** cho biết màn hình của ${a} đang hoạt động hay mất kết nối; **Thống kê** cho biết số lượt người đến, lượt chạm, lượt quét QR.`),
        LY('luu-y', `Màn hình *Mất kết nối* lâu (quá 30 phút trong giờ hoạt động): kiểm tra điện, mạng tại nhà văn hóa và báo kỹ thuật viên.`),
      ),
      M('hoi-dap', 'Câu hỏi thường gặp',
        BANG(['Câu hỏi', 'Trả lời'], [
          ['Duyệt xong bao lâu thì màn hình hiện?', `Điện thoại hiện ngay; màn hình tại ${a} tối đa khoảng 5 phút.`],
          [`Có sửa được bài của ${a} khác không?`, `Không. Cán bộ ${a} chỉ thấy và soạn nội dung của ${a} mình.`],
          ['Trang báo *Không kết nối được máy chủ*?', 'Mất mạng hoặc mạng chập chờn. Kiểm tra Wi-Fi hoặc dữ liệu di động rồi bấm **Thử lại**; nội dung chưa lưu thì lưu lại sau khi có mạng.'],
          ['Ảnh chụp bằng điện thoại có cần thu nhỏ trước không?', 'Không. Hệ thống tự thu nhỏ (tối đa 1920 điểm ảnh) và xóa thông tin vị trí chụp; tệp tối đa 5 MB sau khi thu nhỏ.'],
        ]),
      ),
    ],
  };
}

function cuonDuyet(tg: TenGoiHd, diaChi: string): Cuon {
  const { capTren: x, coSo: a, CoSo: A } = tg;
  return {
    ma: 'duyet', ten: 'Duyệt nội dung', danhCho: `Công chức Văn hóa – Xã hội ${x}, người được giao duyệt; quản trị ${x}`,
    tomTat: `Kiểm tra, duyệt, trả lại, gỡ nội dung của các ${a}; xử lý đề nghị của chủ thể OCOP; mã QR, tuyến tham quan, lịch phát, hồ sơ ${a}, thống kê, nhật ký.`,
    muc: [
      M('tong-quan', `Tổng quan toàn ${x}`,
        P(`Trang mặc định sau khi đăng nhập. Ô **Chờ duyệt** cho biết số mục đang chờ và mục chờ lâu nhất (bấm để mở hàng chờ). Bảng **Tình hình dữ liệu theo ${a}** cho biết mức hoàn thiện, số bài, điểm, sản phẩm, chờ duyệt, bị trả lại của từng ${a}; bấm tên ${a} để xem hồ sơ.`),
      ),
      M('hang-cho', 'Duyệt nội dung',
        P('**Đường dẫn:** menu **Điều hành › Hàng chờ duyệt** (số cạnh mục là số việc đang chờ). Mục chờ lâu nhất hiện trước.'),
        BUOC(
          'Lọc theo **Tất cả**, **Nội dung**, **Điểm bản đồ**, **Sản phẩm**. Mỗi mục ghi loại, ' + a + ', thời điểm gửi và người gửi.',
          'Bấm **Xem** để xem toàn bộ nội dung (sách thì lật trang được) trước khi quyết định.',
          'Bấm **Duyệt** (đăng ngay, hoặc theo giờ hẹn đăng) hoặc **Trả lại**.',
          'Trả lại thì bắt buộc ghi **Lý do trả lại**: ghi cụ thể cần sửa gì để người soạn làm đúng ngay lần sau.',
        ),
        LY('luu-y',
          'Kiểm tra: đúng chủ trương, chính sách; chính xác về số liệu, tên người, địa danh; có nguồn; ảnh rõ, không lộ thông tin cá nhân; nội dung có dùng AI đã được đánh dấu.',
          'Với điểm bản đồ: vị trí đúng chỗ, giờ mở cửa và **Đường vào** đúng thực tế; thông tin liên hệ chỉ công khai khi chủ cơ sở đồng ý.',
          'Không duyệt được nội dung do chính mình soạn hoặc sửa sau cùng. Hãy nhờ cán bộ duyệt khác.',
        ),
      ),
      M('go', 'Gỡ nội dung đang hiển thị',
        P(`Mở danh sách (**Bài viết**, **Sách điện tử**, **Điểm trên bản đồ** hoặc **Sản phẩm, OCOP**), tìm mục *Đã đăng* và bấm **Gỡ**. Hộp thoại *Gỡ khỏi màn hình và điện thoại?* yêu cầu nhập **Lý do gỡ** (tối thiểu 5 ký tự). Nội dung thôi hiển thị trên điện thoại ngay, trên màn hình ${a} ở lần đồng bộ tiếp theo; nội dung vẫn được lưu với trạng thái *Đã gỡ*.`),
      ),
      M('de-nghi', 'Xử lý đề nghị của chủ thể OCOP',
        P('**Đường dẫn:** menu **Điều hành › Đề nghị của chủ thể**. Bảng so sánh thông tin **Hiện tại** và **Đề nghị** của từng mục.'),
        DS('**Áp dụng**: thông tin mới thay thế thông tin cũ và hiện ngay.', '**Từ chối**: phải ghi lý do (tối thiểu 5 ký tự); thông tin không thay đổi. Chủ thể thấy kết quả và lý do trên trang của mình.'),
      ),
      M('ma-qr', 'Mã QR để in',
        P('Ở danh sách **Sản phẩm, OCOP** và **Điểm trên bản đồ**, mục *Đã đăng* có nút **Mã QR**. Quét thử bằng điện thoại, rồi bấm **Tải tệp để in** (ảnh vector SVG, in rõ ở mọi cỡ; nên in tối thiểu 3 × 3 cm) để dán tại điểm đến, quầy sản phẩm.'),
      ),
      M('tuyen', 'Tuyến tham quan',
        P('**Đường dẫn:** menu **Bản đồ số › Tuyến tham quan**, bấm **Thêm tuyến**. Nhập **Tên tuyến**, **Thời lượng gợi ý** (ví dụ nửa ngày), chọn lần lượt các điểm ở ô **Thêm điểm đã đăng** theo thứ tự đi (đổi thứ tự bằng mũi tên; tuyến cần ít nhất 2 điểm), đánh dấu **Công khai** để tuyến hiện trên màn hình và điện thoại.'),
      ),
      M('lich-phat', 'Lịch phát',
        P(`Lịch phát ưu tiên một số nội dung theo khung giờ, ngày trong tuần (ví dụ tuyên truyền bầu cử, Tết, lễ hội). Ngoài lịch, màn hình phát nội dung mới nhất của ${a}. **Đường dẫn:** menu **Màn hình ${a} › Lịch phát**.`),
        BUOC(
          `Bấm **Thêm lịch**. Nhập **Tên lịch**, chọn **Phát ở** (**Mọi ${a}** hoặc một ${a}) và **Cách phát** (**Xen kẽ với nội dung thường** hoặc **Chỉ phát các nội dung này**).`,
          'Đặt **Từ giờ – Đến giờ**, **Từ ngày – Đến ngày** (để trống nếu không giới hạn), bỏ chọn những **Ngày trong tuần** không phát.',
          'Chọn lần lượt bài, sách sẽ phát ở ô **Thêm nội dung đã đăng**; đặt **Mức ưu tiên** 0–100 (lịch cao hơn phát trước khi trùng giờ).',
          'Đánh dấu **Bật lịch này** (bỏ đánh dấu để tạm dừng mà không xóa), bấm **Lưu lịch**.',
        ),
        P(`Lịch cho buổi họp dân ở nhà văn hóa: đánh dấu **Đây là khung giờ họp**. Trong khung giờ đó màn hình không chào, không phát âm thanh, không hiện mã QR nhỏ, chỉ trình chiếu nội dung của lịch (ví dụ chương trình họp). Cán bộ tại ${a} cũng có thể nhấn giữ góc dưới bên trái màn hình 5 giây để bật hoặc tắt chế độ họp.`),
      ),
      M('ho-so-ap', `Hồ sơ các ${a}`,
        P(`**Đường dẫn:** menu **Danh mục › Hồ sơ các ${a}**. Bấm **Sửa hồ sơ** để cập nhật giới thiệu, ảnh, số hộ, số nhân khẩu, vị trí nhà văn hóa. Thông tin này hiện trên trang chủ màn hình của ${a}.`),
        LY('quan-trong', `Tọa độ nhà văn hóa trong hồ sơ là chỗ *Bạn đang ở đây* và điểm xuất phát chỉ đường trên màn hình ${a}. Nếu trang báo tọa độ hồ sơ lệch so với điểm Nhà văn hóa trên bản đồ, kiểm tra vị trí thật rồi sửa chỗ sai để hai chỗ trùng nhau.`),
      ),
      M('thong-ke', 'Thống kê và xuất dữ liệu',
        P(`**Đường dẫn:** menu **Màn hình ${a} › Thống kê**. Chọn **Từ ngày – Đến ngày** hoặc chọn nhanh **7 ngày**, **30 ngày**, **90 ngày**, chọn một ${a} hoặc tất cả. Chỉ số gồm lượt có người đến màn hình, lượt chạm, lượt quét QR, lượt mở trên điện thoại; bên dưới có biểu đồ theo ngày, bảng theo ${a} và danh sách được xem nhiều.`),
        P('Trang có mục xuất dữ liệu đã đăng ra tệp **CSV** (mở bằng Excel) và **GeoJSON** (mở bằng phần mềm bản đồ như QGIS) để báo cáo, lưu trữ.'),
        LY('luu-y', 'Số liệu chỉ là số đếm gộp theo ngày; hệ thống không ghi hình ảnh, không lưu thông tin cá nhân của người xem.'),
      ),
      M('nhat-ky', 'Nhật ký thao tác',
        P('**Đường dẫn:** menu **Danh mục › Nhật ký thao tác**. Nhật ký ghi 100 thao tác gần nhất: thời điểm, người thực hiện, thao tác, đối tượng. Nhật ký chỉ được ghi thêm, không ai sửa hay xóa được.'),
      ),
      M('soan', 'Tự soạn nội dung',
        P(`Cán bộ ${x} cũng soạn được bài viết, sách, điểm, sản phẩm (chọn phạm vi **Toàn ${x}** hoặc một ${a}). Cách soạn giống hướng dẫn **Cán bộ ${a}**. Nội dung mình soạn phải do một cán bộ duyệt khác duyệt.`),
      ),
    ],
  };
}

function cuonQuanTri(tg: TenGoiHd, diaChi: string): Cuon {
  const { capTren: x, coSo: a, CoSo: A } = tg;
  return {
    ma: 'quan-tri', ten: `Quản trị ${x}`, danhCho: `Người được UBND ${x} giao quản trị hệ thống`,
    tomTat: `Có mọi chức năng của cán bộ duyệt (xem hướng dẫn Duyệt nội dung), thêm chọn giao diện, giao tài khoản chủ thể OCOP và đề nghị cấp, khóa tài khoản cán bộ.`,
    muc: [
      M('giao-dien', 'Chọn giao diện',
        P(`**Đường dẫn:** menu **Màn hình ${a} › Giao diện**.`),
        BUOC(
          `**Cả ${x}**: chọn một trong bốn bộ màu **Sông nước** (mặc định), **Vườn trái**, **Đêm hội**, **Trang nhã**.`,
          `**Riêng từng ${a}**: chọn giao diện khác cho ${a} có sự kiện (ví dụ lễ hội); để **Theo ${x}** nếu dùng chung.`,
          `Bấm **Lưu giao diện**. Màn hình và trang điện thoại đổi màu ở lần đồng bộ tiếp theo.`,
        ),
      ),
      M('ke-sach', 'Sắp xếp kệ sách',
        P('**Đường dẫn:** menu **Nội dung › Sách điện tử › Quản lý kệ sách**. Kệ là các ngăn bà con thấy trong **Thư viện sách** trên màn hình và điện thoại.'),
        BUOC(
          'Gõ tên kệ (2–60 ký tự, không trùng kệ đã có, tối đa 30 kệ) rồi bấm **Thêm kệ**.',
          'Bấm biểu tượng bút để đổi tên; mũi tên lên, xuống để đổi thứ tự kệ trên tủ sách.',
          'Bấm thùng rác để bỏ kệ: các sách trên kệ đó chuyển về **Sách khác**, không mất sách.',
        ),
        LY('luu-y', 'Kệ **Sách mới** do hệ thống tự xếp (sách duyệt trong 30 ngày), không cần tạo. Mỗi sách chọn kệ ở ô **Kệ** khi tạo hoặc sửa sách.'),
      ),
      M('chu-the', 'Giao tài khoản chủ thể OCOP',
        P(`Ở danh sách **Sản phẩm, OCOP** và **Điểm trên bản đồ**, quản trị ${x} có thêm nút **Chủ thể** ở từng mục.`),
        BUOC(
          'Bấm **Chủ thể**, chọn trong ô **Tài khoản chủ thể** người có vai trò Chủ thể OCOP, bấm **Lưu**.',
          'Từ đây chủ thể thấy mục này trên trang **Cơ sở, sản phẩm của tôi** và tự gửi đề nghị cập nhật; mọi đề nghị vẫn qua cán bộ duyệt.',
        ),
        LY('luu-y', 'Tài khoản chủ thể phải được tạo với vai trò Chủ thể OCOP và người đó đăng nhập ít nhất một lần thì mới hiện trong danh sách để giao.'),
      ),
      M('tai-khoan', 'Tài khoản cán bộ',
        P(`Tài khoản cán bộ do **đơn vị hỗ trợ (Công ty Cổ phần Tin học Tri Thức)** tạo trên hệ thống đăng nhập tập trung của ${x}. Khi cần thêm cán bộ, đổi vai trò, gắn cán bộ với ${a}, đặt lại mật khẩu hoặc khóa tài khoản người nghỉ việc, quản trị ${x} gửi yêu cầu kèm danh sách:`),
        BANG(['Thông tin', 'Ghi chú'], [
          ['Họ tên, chức vụ', 'Hiện trong nhật ký thao tác.'],
          ['Vai trò', `Quản trị ${x}, Duyệt nội dung, Cán bộ ${a}, Chủ thể OCOP, Kỹ thuật viên; một người có thể giữ nhiều vai trò.`],
          [`${A} phụ trách`, `Bắt buộc với cán bộ ${a}.`],
          ['Thư điện tử (nếu có)', 'Dùng để nhận thư khi hệ thống gửi thư được bật.'],
        ]),
        BUOC(
          'Đơn vị hỗ trợ tạo tài khoản và giao **tên đăng nhập** cùng **mật khẩu tạm** trực tiếp cho đúng người.',
          'Cán bộ đăng nhập lần đầu theo hướng dẫn **Bắt đầu › Đăng nhập**: đổi mật khẩu tạm, cài xác thực hai lớp nếu được yêu cầu.',
          `Người nghỉ việc, chuyển công tác: quản trị ${x} báo ngay để **khóa** tài khoản. Tài khoản bị khóa bị đăng xuất khỏi mọi máy ngay; tên người vẫn giữ trong nhật ký.`,
        ),
      ),
      M('duyet', 'Các việc dùng chung với cán bộ duyệt',
        P(`Duyệt, trả lại, gỡ nội dung, đề nghị của chủ thể, mã QR, tuyến tham quan, lịch phát, hồ sơ các ${a}, thống kê và nhật ký thao tác: xem hướng dẫn **Duyệt nội dung**.`),
      ),
    ],
  };
}

function cuonKyThuat(tg: TenGoiHd, diaChi: string): Cuon {
  const { capTren: x, coSo: a, CoSo: A } = tg;
  return {
    ma: 'ky-thuat', ten: 'Kỹ thuật viên', danhCho: `Cán bộ CNTT của ${x}, đơn vị hỗ trợ`,
    tomTat: `Quản lý màn hình tại các ${a} từ xa: thêm, kích hoạt, cấu hình, kết nối radar, gửi lệnh, xử lý sự cố.`,
    muc: [
      M('ds-man-hinh', 'Danh sách màn hình',
        P('**Đường dẫn:** menu **Kỹ thuật › Màn hình**. Việc lắp đặt màn hình mới tại chỗ xem tài liệu **Hướng dẫn lắp đặt màn hình tại ấp**.'),
        DS(
          'Số liệu tình trạng: **Đang hoạt động**, **Mất kết nối** (không báo về quá 3 phút), **Chờ kích hoạt**.',
          `Danh sách ghi tên, ${a}, tình trạng, cảm biến, phiên bản ứng dụng, lần báo gần nhất. Trang tự làm mới mỗi 30 giây.`,
          'Bấm **Chi tiết** để cấu hình và gửi lệnh từ xa cho từng màn hình.',
        ),
      ),
      M('them-man-hinh', 'Thêm màn hình và lấy mã kích hoạt',
        BUOC(
          'Bấm **Thêm màn hình**.',
          `Nhập **Tên màn hình** (ví dụ: Màn hình Nhà văn hóa ${a} Ngã Sáu) và chọn **Đặt tại ${a}** (quyết định nội dung riêng màn hình sẽ phát).`,
          'Bấm **Thêm và lấy mã kích hoạt**. Ghi lại mã và nhập trên màn hình tại chỗ.',
        ),
        LY('luu-y', 'Mã kích hoạt dùng một lần, hết hạn sau 7 ngày và chỉ hiện lúc này. Nếu quên, mở **Chi tiết** và bấm **Cấp lại mã kích hoạt**.'),
      ),
      M('cau-hinh', 'Cấu hình màn hình',
        DS(
          '**Nhận biết người đến**: **Radar** (mặc định); **Camera** (chỉ xử lý trên máy, không lưu hình); **Tắt, chạm để bật**.',
          '**Khoảng cách nhận biết**: 0,5–5 m (mặc định 1,5 m); chỉ tính người đứng trong khoảng này để bỏ qua người đi ngang xa.',
          '**Độ nhạy**: 1–9; cao thì phản ứng nhanh hơn nhưng dễ bắt nhầm.',
          '**Giờ bật**, **Giờ tắt** mỗi ngày; **Giữ nội dung khi người rời đi (giây)**; **Về chế độ chờ sau (giây không có ai)**; **Âm lượng đọc**; **Tự đọc lời chào khi có người đến**; **Giao diện riêng cho màn hình này**.',
        ),
        P('Bấm **Lưu cấu hình**; màn hình nhận cấu hình mới trong khoảng 1 phút.'),
      ),
      M('nam-tang', 'Tương tác 5 tầng và bảng khoảng cách radar',
        P('Khung **Tương tác 5 tầng** (khi nguồn là Radar) điều khiển cách màn hình phản ứng theo khoảng cách người đến. Cần ứng dụng màn hình 1.3.0 trở lên; bản cũ hơn chạy theo cách cũ.'),
        BANG(['Tầng', 'Khi nào', 'Màn hình làm gì'], [
          ['0 · Nghỉ', 'Không có ai', 'Dịu sáng (nếu bật **Giảm sáng**), trình chiếu chậm.'],
          ['1 · Thu hút', 'Có người trong **Vùng xa** (mặc định 4 m)', 'Sáng lên, nội dung chữ to đọc được từ xa; không chào.'],
          ['2 · Mời', 'Vào **Vùng gần** (mặc định 1,2 m) và đứng yên vài giây', 'Chào (mỗi lượt cách nhau ít nhất **Không chào lặp trong** số phút), nút **Chạm để xem**.'],
          ['3 · Đang dùng', 'Bà con chạm', 'Giữ nội dung khi người tạm rời đi.'],
          ['4 · Tạm biệt', 'Không chạm và đã rời đi', 'Cảm ơn kèm mã QR mang về vài giây, xóa lịch sử xem, về chờ.'],
        ]),
        DS(
          '**Chế độ đông người**: có người liên tục quá số phút đặt (hoặc trong khung giờ họp của lịch phát, hoặc cán bộ giữ góc 5 giây) thì không chào, không âm thanh.',
          '**Luân phiên nội dung chờ theo ngày**: A (lịch và tin), B (OCOP, điểm đến), C (dịch vụ, giờ mở cửa) để so sánh lượt dừng lại ở trang **Thống kê**.',
          '**Ghi nhật ký thử nghiệm**: lưu thời điểm, tầng, khoảng cách (không có hình ảnh, tự xóa sau 30 ngày). Khi bật và đã lưu, phần **Chi tiết** màn hình có **Khoảng cách radar trực tiếp**: biểu đồ 10 phút gần nhất, vùng xa, vùng gần, tầng đang hiện, cập nhật 2 giây một lần. Dùng khi căn chỉnh tại chỗ, xong thì tắt.',
        ),
      ),
      M('radar', 'Kết nối radar',
        P('Khi nguồn nhận biết là **Radar**, trong khung **Nhận biết người đến** có mục **Kết nối radar (kỹ thuật viên)**; bấm tiêu đề để mở. Thông thường để **Tự dò**: màn hình lần lượt thử các cổng serial trên bo mạch (gửi kèm lệnh hỏi F0), rồi bộ chuyển USB, ở các tốc độ 9600, 115200, 256000.'),
        DS(
          '**Cổng**: **Tự dò**, **Cổng serial trên bo mạch** (điền thêm **Đường dẫn cổng**, ví dụ /dev/ttyS1) hoặc **Bộ chuyển USB–UART**.',
          '**Tốc độ (baud)**: tốc độ truyền của module, ví dụ 115200.',
          '**Giao thức**: **HLK-LD2410 (khung nhị phân)**, **Dòng chữ (ON/OFF, 1/0…)** (cả dạng “1,R:228cm”), hoặc **Theo mẫu hex bên dưới**.',
          '**Lệnh hỏi định kỳ (hex)** và **Chu kỳ hỏi (ms)**: cho module chỉ trả lời khi được hỏi.',
          '**Mẫu trả lời khi CÓ người (hex)** và **Mẫu trả lời khi KHÔNG có người (hex)** (nhiều mẫu cách nhau dấu |): dùng với giao thức Theo mẫu hex.',
        ),
        LY('luu-y',
          'Ô điền ở đây được ưu tiên hơn giá trị đã lưu trên màn hình; ô để trống hoặc **Tự dò** thì màn hình dùng giá trị đã lưu tại máy.',
          'Sau khi lưu, xem cột **Cảm biến** trong danh sách màn hình: hiện cổng, tốc độ, giao thức đang dùng nếu radar đã nhận. Báo *co_tra_loi_chua_nhan_dang: <cổng>* nghĩa là cổng có trả lời nhưng chưa nhận dạng được: chọn đúng cổng đó và điền thông số đã thử bằng màn hình **Thử cổng radar** trên máy.',
        ),
      ),
      M('lenh-tu-xa', 'Lệnh từ xa',
        P('Trong **Chi tiết** màn hình có thông tin thiết bị (tình trạng, máy, **Trình duyệt hệ thống**, dung lượng trống, lần đồng bộ gần nhất) và các lệnh; màn hình thực hiện trong khoảng 1 phút.'),
        BANG(['Lệnh', 'Tác dụng'], [
          ['**Tắt màn hình**', 'Tắt hiển thị đến khi có lệnh bật (bỏ qua giờ bật tự động).'],
          ['**Bật màn hình**', 'Bật lại và trở về chạy theo giờ bật, giờ tắt.'],
          ['**Khởi động lại**', 'Khởi động lại ứng dụng trên màn hình.'],
          ['**Đồng bộ ngay**', 'Tải ngay nội dung mới, không chờ chu kỳ 5 phút.'],
          ['**Cập nhật ứng dụng**', 'Tải và cài phiên bản ứng dụng mới nhất do đơn vị hỗ trợ phát hành.'],
          ['**Tải lại giao diện**', 'Tải lại trang hiển thị (khi giao diện hiển thị bất thường).'],
        ]),
        LY('quan-trong', '**Vô hiệu màn hình** (khi mất máy, thanh lý) và **Cấp lại mã kích hoạt** làm màn hình đang chạy ngừng nhận nội dung ngay; phải đến tận nơi nhập mã mới thì màn hình mới chạy lại được.'),
      ),
      M('thu-radar', 'Môi trường thử radar',
        P(`Trang giả lập người đến trước màn hình để xem màn hình phản ứng thế nào (lời chào, bật tắt, đếm lượt) trước khi chỉnh cho màn hình thật. Địa chỉ **${diaChi}/thu-radar** (không cần đăng nhập), hoặc bấm **Mở môi trường thử radar** ngay dưới lựa chọn Radar trong cấu hình màn hình (các ô thông số được điền sẵn). Trang không ghi thống kê, không gửi gì đến màn hình đang chạy; không thay cho việc thử với radar thật.`),
        BUOC(
          `Chọn **Ấp** (${a} có màn hình cần thử), nhập **Khoảng cách kích hoạt (m)**, **Độ nhạy (1–9)**, **Giữ sau khi người đi (giây)**, **Về trình chiếu sau (giây)**.`,
          'Bấm **Rút ngắn thời gian để thử nhanh** nếu không muốn chờ đủ thời gian thật.',
          'Bấm một **Kịch bản mẫu** (bà con đến xem rồi đi; người đi ngang ở xa; lướt qua sát màn hình; nhiều người đến liên tục). Dòng *Mong đợi* cho biết kết quả đúng.',
          'Theo dõi màn hình giả lập và **Nhật ký phản ứng**; thử thêm **Giả lập ngoài giờ mở cửa** (màn hình giữ tắt, chỉ đếm lượt).',
          'Bấm **Làm lại từ đầu** trước khi thử bộ thông số khác. Thông số phù hợp thì nhập vào cấu hình màn hình thật và **Lưu cấu hình**.',
        ),
      ),
      M('lich-thong-ke', 'Lịch phát và thống kê',
        P(`Menu **Kỹ thuật** có **Lịch phát** để xem các lịch đang áp dụng cho từng ${a} (khi màn hình phát nội dung khác thường, kiểm tra lịch trước) và **Thống kê** để xem lượt người đến, lượt chạm theo ngày, theo ${a}. Số lượt người đến bằng 0 nhiều ngày ở một màn hình đang hoạt động thường là dấu hiệu radar chưa nhận người.`),
      ),
      M('su-co', 'Xử lý sự cố thường gặp',
        BANG(['Hiện tượng', 'Nguyên nhân thường gặp', 'Cách xử lý'], [
          ['Màn hình *Mất kết nối*', 'Mất điện, mất mạng tại nhà văn hóa; modem treo', `Nhờ cán bộ ${a} kiểm tra điện, khởi động lại modem. Màn hình vẫn chạy nội dung đã lưu.`],
          ['Nội dung mới chưa hiện', 'Chưa đến lần đồng bộ; nội dung chưa được duyệt', 'Kiểm tra trạng thái *Đã đăng*; gửi lệnh **Đồng bộ ngay**.'],
          ['Không tự chào khi có người', 'Radar chưa kết nối, sai cổng hoặc tốc độ; khoảng cách đặt quá ngắn', 'Xem cột **Cảm biến** (*khong_co_quyen_doc_ghi*: cổng chưa cho phép đọc ghi, báo đơn vị hỗ trợ; *mat_du_lieu_30_giay*: radar im quá 30 giây, kiểm tra dây nối). Kiểm tra lại **Kết nối radar**; tăng khoảng cách hoặc độ nhạy.'],
          ['Màn hình bật nhầm khi không có ai', 'Độ nhạy cao; radar hướng ra cửa, quạt', 'Giảm độ nhạy, giảm khoảng cách; chỉnh hướng radar.'],
          ['Hiển thị bất thường, đứng hình', 'Ứng dụng chạy lâu ngày', 'Gửi **Tải lại giao diện**, chưa được thì **Khởi động lại**.'],
          ['Bản đồ trên màn hình không có nền', 'Mạng tại nhà văn hóa chặn máy chủ bản đồ', 'Báo đơn vị hỗ trợ kiểm tra đường ô bản đồ /o-ban-do/ của hệ thống.'],
        ]),
      ),
    ],
  };
}

function cuonOcop(tg: TenGoiHd, diaChi: string): Cuon {
  const { capTren: x, coSo: a, CoSo: A } = tg;
  return {
    ma: 'ocop', ten: 'Chủ thể OCOP', danhCho: 'Chủ cơ sở sản xuất, hợp tác xã',
    tomTat: `Tự đề nghị cập nhật thông tin sản phẩm, cơ sở của mình; cán bộ ${x} xem trước khi hiện cho người dân.`,
    muc: [
      M('cua-toi', 'Cơ sở, sản phẩm của tôi',
        P(`Sau khi đăng nhập, trang **Cơ sở, sản phẩm của tôi** liệt kê các sản phẩm, cơ sở ${x} đã giao cho tài khoản. Chưa thấy mục nào thì báo quản trị ${x} giao.`),
      ),
      M('de-nghi', 'Đề nghị cập nhật',
        BUOC(
          'Bấm **Đề nghị cập nhật** ở sản phẩm hoặc cơ sở cần sửa.',
          'Sửa giá tham khảo, mùa vụ, liên hệ, mô tả; bấm **Đổi ảnh** để thay ảnh đại diện. Đánh dấu **Đồng ý công khai số liên hệ** nếu muốn khách gọi trực tiếp.',
          `Ghi thêm **Ghi chú cho cán bộ** nếu cần, bấm **Gửi đề nghị**.`,
        ),
        P('Kết quả (đã áp dụng hoặc từ chối) hiện ngay trên trang này. Trong lúc đề nghị đang chờ, nút **Đề nghị cập nhật** tạm khóa để tránh gửi trùng.'),
      ),
    ],
  };
}

/**
 * Nội dung bảy cuốn hướng dẫn, viết theo phần mềm đang chạy và tên gọi của đơn vị đang mở.
 * Nguồn: tài liệu Hướng dẫn sử dụng theo vai trò V3 ngày 22/12/2026 (tài liệu 2.1), cập nhật phần chỉ đường theo phần mềm.
 * @param tg tên gọi của đơn vị (xã/phường, ấp/khu vực…)
 * @param diaChi địa chỉ gốc của đơn vị, ví dụ https://chau-thanh.apvanhoaso.trithucsoft.vn
 */
export function cacCuon(tg: TenGoiHd, diaChi: string): Cuon[] {
  return [cuonBatDau(tg, diaChi), cuonNguoiDan(tg, diaChi), cuonCanBoAp(tg, diaChi), cuonDuyet(tg, diaChi), cuonQuanTri(tg, diaChi), cuonKyThuat(tg, diaChi), cuonOcop(tg, diaChi)];
}

/** Riêng cuốn Người dân, cho trang công khai: gói trang công khai không chứa chữ các cuốn của cán bộ. */
export { cuonNguoiDan };

/**
 * Các cuốn tài khoản được xem, theo thứ tự hiển thị.
 * Quản trị xã xem được mọi cuốn để hướng dẫn lại cán bộ; người duyệt cũng tự soạn nội dung nên xem cả cuốn cán bộ ấp.
 */
export function cuonChoVaiTro(vaiTro: readonly string[]): MaCuon[] {
  const co = (v: string) => vaiTro.includes(v);
  if (co('quan_tri_xa')) return ['bat-dau', 'quan-tri', 'duyet', 'can-bo-ap', 'ky-thuat', 'ocop', 'nguoi-dan'];
  const ds: MaCuon[] = ['bat-dau'];
  if (co('duyet_noi_dung')) ds.push('duyet', 'can-bo-ap');
  if (co('can_bo_ap') && !ds.includes('can-bo-ap')) ds.push('can-bo-ap');
  if (co('ky_thuat')) ds.push('ky-thuat');
  if (co('chu_the_ocop')) ds.push('ocop');
  // Chủ thể OCOP chỉ cần cuốn của mình; các vai trò khác hay phải chỉ lại cho bà con cách dùng màn hình, điện thoại.
  if (ds.some((c) => c !== 'bat-dau' && c !== 'ocop')) ds.push('nguoi-dan');
  return ds;
}

/**
 * Phần hướng dẫn ứng với từng trang quản trị (theo đường dẫn #/<trang>), để nút Hướng dẫn mở đúng chỗ.
 * Trang dùng chung nhiều vai trò có nhiều lựa chọn; lấy lựa chọn đầu tiên mà tài khoản được xem.
 */
const THEO_TRANG: Record<string, [MaCuon, string][]> = {
  'tong-quan': [['duyet', 'tong-quan']],
  'hang-cho': [['duyet', 'hang-cho']],
  'de-nghi': [['duyet', 'de-nghi']],
  'ap-cua-toi': [['can-bo-ap', 'trang-cua-ap']],
  'noi-dung': [['can-bo-ap', 'viet-bai']],
  sach: [['can-bo-ap', 'soan-sach']],
  diem: [['can-bo-ap', 'them-diem']],
  'san-pham': [['quan-tri', 'chu-the'], ['duyet', 'ma-qr'], ['can-bo-ap', 'them-san-pham']],
  tuyen: [['duyet', 'tuyen']],
  'man-hinh': [['ky-thuat', 'ds-man-hinh'], ['can-bo-ap', 'man-hinh-ap']],
  'lich-phat': [['duyet', 'lich-phat'], ['ky-thuat', 'lich-thong-ke']],
  'giao-dien': [['quan-tri', 'giao-dien']],
  'thong-ke': [['duyet', 'thong-ke'], ['ky-thuat', 'lich-thong-ke'], ['can-bo-ap', 'man-hinh-ap']],
  ap: [['duyet', 'ho-so-ap']],
  'nhat-ky': [['duyet', 'nhat-ky']],
  'cua-toi': [['ocop', 'cua-toi']],
};

export function mucChoTrang(trang: string, vaiTro: readonly string[]): { cuon: MaCuon; muc: string } {
  const duocXem = cuonChoVaiTro(vaiTro);
  const kq = (THEO_TRANG[trang] ?? []).find(([c]) => duocXem.includes(c));
  if (kq) return { cuon: kq[0], muc: kq[1] };
  return { cuon: duocXem[1] ?? 'bat-dau', muc: '' };
}

/** Bỏ dấu, chữ thường để tìm không dấu ("duyet" ra "Duyệt"). */
export function boDau(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}

/** Toàn bộ chữ của một mục (để tìm kiếm). */
export function chuCuaMuc(m: Muc): string {
  const ds = [m.tieuDe];
  for (const k of m.khoi) {
    if (k.loai === 'doan') ds.push(k.chu);
    else if (k.loai === 'bang') ds.push(...k.cot, ...k.dong.flat());
    else ds.push(...k.ds);
  }
  return ds.join(' ').replace(/\*/g, '');
}

/**
 * Tìm trong các cuốn được xem, không dấu. Có mục chứa nguyên cụm từ thì chỉ trả các mục đó
 * (mục có cụm từ ở tiêu đề lên trước); không có thì trả các mục chứa đủ mọi từ.
 */
export function timTrongHuongDan(cuon: Cuon[], q: string): { cuon: Cuon; muc: Muc }[] {
  const cum = boDau(q).trim().replace(/\s+/g, ' ');
  if (!cum) return [];
  const tu = cum.split(' ');
  const nguyenCum: { cuon: Cuon; muc: Muc; tieuDe: boolean }[] = [];
  const duTu: { cuon: Cuon; muc: Muc }[] = [];
  for (const c of cuon) for (const m of c.muc) {
    const chu = boDau(chuCuaMuc(m)).replace(/\s+/g, ' ');
    if (chu.includes(cum)) nguyenCum.push({ cuon: c, muc: m, tieuDe: boDau(m.tieuDe).includes(cum) });
    else if (tu.every((t) => chu.includes(t))) duTu.push({ cuon: c, muc: m });
  }
  if (nguyenCum.length) return nguyenCum.sort((x, y) => Number(y.tieuDe) - Number(x.tieuDe)).map(({ cuon: c, muc: m }) => ({ cuon: c, muc: m }));
  return duTu;
}
