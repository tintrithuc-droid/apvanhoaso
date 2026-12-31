package vn.trithuc.apvhs.radar

/**
 * Đọc cảm biến radar nhận biết người đến (mmWave 24 GHz) qua cổng nối tiếp USB–UART.
 *
 * Thư viện thuần Kotlin, không phụ thuộc Android, để kiểm thử được trên máy tính.
 * Hỗ trợ hai kiểu module phổ biến:
 *  - [BoDocLd2410]: họ HLK-LD2410 / LD2410B / LD2410C (khung nhị phân F4 F3 F2 F1 … F8 F7 F6 F5, 256 000 baud).
 *  - [BoDocDongChu]: module xuất từng dòng chữ (ví dụ "ON"/"OFF", "1"/"0", "occupied"/"vacant"), 9 600–115 200 baud.
 * Mã module thật chưa chốt (chờ cáp thử tại văn phòng); khi có, chỉ cần chọn đúng bộ đọc trong cấu hình.
 */
data class KetQuaRadar(
    /** Có người trong vùng quan sát. */
    val coNguoi: Boolean,
    /** Khoảng cách người gần nhất (mét), null nếu module không báo. */
    val khoangCachM: Double? = null,
    /** Năng lượng phản xạ 0–100 (độ chắc chắn), null nếu không có. */
    val nangLuong: Int? = null,
)

interface BoDocRadar {
    /** Nạp thêm byte nhận từ cổng nối tiếp; trả các kết quả đọc được trọn vẹn (có thể rỗng). */
    fun nap(du: ByteArray, soByte: Int = du.size): List<KetQuaRadar>
}

/** Bộ đọc khung báo cáo của LD2410 (chế độ cơ bản 0x02 và chế độ kỹ thuật 0x01). */
class BoDocLd2410 : BoDocRadar {
    private val dem = ArrayList<Byte>(256)

    override fun nap(du: ByteArray, soByte: Int): List<KetQuaRadar> {
        for (i in 0 until soByte) dem.add(du[i])
        val kq = mutableListOf<KetQuaRadar>()
        while (true) {
            val dau = timDau()
            if (dau < 0) {
                // Giữ lại 3 byte cuối phòng đầu khung bị cắt đôi.
                if (dem.size > 3) repeat(dem.size - 3) { dem.removeAt(0) }
                break
            }
            if (dau > 0) repeat(dau) { dem.removeAt(0) }
            if (dem.size < 6) break
            val dai = (dem[4].toInt() and 0xFF) or ((dem[5].toInt() and 0xFF) shl 8)
            if (dai > 64) { dem.removeAt(0); continue }          // độ dài vô lý: bỏ byte, tìm đầu khung tiếp
            val tong = 4 + 2 + dai + 4
            if (dem.size < tong) break
            val khung = ByteArray(tong) { dem[it] }
            val duoiDung = khung[tong - 4] == 0xF8.toByte() && khung[tong - 3] == 0xF7.toByte() &&
                khung[tong - 2] == 0xF6.toByte() && khung[tong - 1] == 0xF5.toByte()
            if (!duoiDung) { dem.removeAt(0); continue }
            repeat(tong) { dem.removeAt(0) }
            docKhung(khung.copyOfRange(6, 6 + dai))?.let { kq.add(it) }
        }
        return kq
    }

    private fun timDau(): Int {
        for (i in 0..dem.size - 4) {
            if (dem[i] == 0xF4.toByte() && dem[i + 1] == 0xF3.toByte() && dem[i + 2] == 0xF2.toByte() && dem[i + 3] == 0xF1.toByte()) return i
        }
        return -1
    }

    /** Dữ liệu: [kiểu 0x01|0x02][0xAA][trạng thái][cm động 2B][năng lượng động][cm tĩnh 2B][năng lượng tĩnh][cm phát hiện 2B]…[0x55][0x00]. */
    private fun docKhung(d: ByteArray): KetQuaRadar? {
        if (d.size < 13 || (d[0] != 0x01.toByte() && d[0] != 0x02.toByte()) || d[1] != 0xAA.toByte()) return null
        val u = { i: Int -> d[i].toInt() and 0xFF }
        val trangThai = u(2)
        val cmDong = u(3) or (u(4) shl 8)
        val nlDong = u(5)
        val cmTinh = u(6) or (u(7) shl 8)
        val nlTinh = u(8)
        if (trangThai == 0) return KetQuaRadar(false)
        val dong = trangThai and 0x01 != 0
        val tinh = trangThai and 0x02 != 0
        val cm = when {
            dong && tinh -> minOf(cmDong, cmTinh)
            dong -> cmDong
            else -> cmTinh
        }
        val nl = maxOf(if (dong) nlDong else 0, if (tinh) nlTinh else 0)
        return KetQuaRadar(true, cm / 100.0, nl.coerceIn(0, 100))
    }
}

/**
 * Bộ đọc dòng chữ: mỗi dòng một trạng thái; có thể kèm khoảng cách "ON 1.2" (mét) hoặc "ON 120cm".
 * Nhận cả dạng của module gắn bo màn hình 55" (đo thật 23/12/2026, /dev/ttyS1, 115200 baud):
 * "2,R:228cm,P:35" (số đầu là trạng thái, 0 = không có người; R = khoảng cách; P = mức tín hiệu) và "have alarm" / "no alarm".
 * [chiDangManh] = true khi đang tự dò cổng chưa chỉ định: chỉ nhận hai dạng có dấu hiệu rõ đó, bỏ "0"/"1"/"on" dễ nhầm thiết bị khác.
 */
class BoDocDongChu(private val chiDangManh: Boolean = false) : BoDocRadar {
    private val sb = StringBuilder()
    private val co = setOf("on", "1", "occupied", "presence", "present", "true", "co")
    private val khong = setOf("off", "0", "vacant", "absent", "none", "false", "khong")

    override fun nap(du: ByteArray, soByte: Int): List<KetQuaRadar> {
        val kq = mutableListOf<KetQuaRadar>()
        for (i in 0 until soByte) {
            val c = (du[i].toInt() and 0xFF).toChar()
            if (c == '\n' || c == '\r') {
                docDong(sb.toString())?.let { kq.add(it) }
                sb.setLength(0)
            } else if (sb.length < 120) sb.append(c)
        }
        return kq
    }

    private val dangR = Regex("""^(?:(\d+)\s*,\s*)?r\s*:\s*(\d+(?:\.\d+)?)\s*cm(?:\s*,\s*p\s*:\s*(\d+))?$""")
    private val dangBao = Regex("""^(have|no|not|none)\s+alarm$""")

    private fun docDong(dong: String): KetQuaRadar? {
        val t = dong.trim().lowercase()
        dangR.find(t)?.let { m ->
            val trangThai = m.groupValues[1].toIntOrNull()
            if (trangThai == 0) return KetQuaRadar(false)
            return KetQuaRadar(true, m.groupValues[2].toDouble() / 100, m.groupValues[3].toIntOrNull()?.coerceIn(0, 100))
        }
        dangBao.find(t)?.let { m -> return KetQuaRadar(m.groupValues[1] == "have") }
        if (chiDangManh) return null
        val phan = t.split(Regex("[\\s,;:=]+")).filter { it.isNotEmpty() }
        if (phan.isEmpty()) return null
        val coNguoi = when (phan[0]) { in co -> true; in khong -> false; else -> return null }
        val kc = phan.getOrNull(1)?.let { s ->
            when {
                s.endsWith("cm") -> s.removeSuffix("cm").toDoubleOrNull()?.div(100)
                s.endsWith("m") -> s.removeSuffix("m").toDoubleOrNull()
                else -> s.toDoubleOrNull()
            }
        }
        return KetQuaRadar(coNguoi, if (coNguoi) kc else null)
    }
}

/**
 * Lọc tín hiệu thành sự kiện "có người đến" / "người đã đi" để màn hình không bật tắt liên tục:
 *  - Chỉ tính người trong [khoangCachM] mét (người đứng trước màn hình, không phải người đi ngang xa).
 *  - [doNhay] 1–9: số lần đọc liên tiếp cần có người mới báo (9 nhạy nhất = 1 lần, 1 = 9 lần).
 *  - Người đi khỏi phải vắng liên tục [giuGiay] giây mới báo "đã đi".
 * Không lưu hình ảnh hay định danh nào; chỉ có/không và khoảng cách.
 */
class BoLocCoNguoi(
    var khoangCachM: Double = 1.5,
    var giuGiay: Int = 45,
    var doNhay: Int = 5,
    private val baoThayDoi: (coNguoi: Boolean) -> Unit,
) {
    var coNguoi = false
        private set
    private var demCo = 0
    private var lanCoCuoiMs = 0L

    fun nhan(kq: KetQuaRadar, bayGioMs: Long) {
        val trongVung = kq.coNguoi && (kq.khoangCachM == null || kq.khoangCachM <= khoangCachM)
        if (trongVung) {
            lanCoCuoiMs = bayGioMs
            demCo++
            val can = (10 - doNhay.coerceIn(1, 9))
            if (!coNguoi && demCo >= can) { coNguoi = true; baoThayDoi(true) }
        } else {
            demCo = 0
            kiemHet(bayGioMs)
        }
    }

    /** Gọi định kỳ (mỗi giây) để báo "đã đi" cả khi module ngừng gửi dữ liệu. */
    fun kiemHet(bayGioMs: Long) {
        if (coNguoi && bayGioMs - lanCoCuoiMs >= giuGiay * 1000L) { coNguoi = false; demCo = 0; baoThayDoi(false) }
    }
}

/**
 * Nhịp gửi khoảng cách liên tục (ứng dụng 1.3.0, thang tương tác 5 tầng): khi đang có người, báo khoảng cách cho giao diện
 * tối đa [toiDaLanGiay] lần mỗi giây; đổi đáng kể (≥ [nguongM]) thì báo ngay, không cần chờ hết nhịp.
 */
class NhipLuong(private val toiDaLanGiay: Int = 2, private val nguongM: Double = 0.3) {
    private var lanCuoiMs = Long.MIN_VALUE / 2
    private var kcCuoi: Double? = null

    /** true nếu nên báo số đo này. */
    fun nenBao(kc: Double, bayGioMs: Long): Boolean {
        val khoang = 1000L / toiDaLanGiay.coerceIn(1, 10)
        val doiNhieu = kcCuoi?.let { kotlin.math.abs(it - kc) >= nguongM } ?: true
        if (bayGioMs - lanCuoiMs < khoang && !(doiNhieu && bayGioMs - lanCuoiMs >= khoang / 2)) return false
        lanCuoiMs = bayGioMs; kcCuoi = kc
        return true
    }

    fun datLai() { lanCuoiMs = Long.MIN_VALUE / 2; kcCuoi = null }
}

/** Chuyển đổi chuỗi hex ("F0", "fd fc 01", "0xF0,0x01") ⇄ mảng byte, dùng cho lệnh thử và mẫu trả lời. */
object Hex {
    /** Trả null nếu chuỗi không phải hex hợp lệ (số chữ số lẻ, ký tự lạ). Chuỗi rỗng ⇒ mảng rỗng. */
    fun doc(s: String): ByteArray? {
        val t = s.replace(Regex("\\b0[xX]"), "").replace(Regex("[\\s,;:-]"), "")
        if (t.length % 2 != 0 || !t.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }) return null
        return ByteArray(t.length / 2) { t.substring(it * 2, it * 2 + 2).toInt(16).toByte() }
    }

    fun viet(b: ByteArray, soByte: Int = b.size): String =
        (0 until soByte).joinToString(" ") { "%02X".format(b[it].toInt() and 0xFF) }

    /** Nhiều mẫu cách nhau dấu "|" hoặc xuống dòng, ví dụ "01 01 | AA 01". Bỏ mẫu sai hoặc rỗng. */
    fun docNhieu(s: String): List<ByteArray> =
        s.split('|', '\n').mapNotNull { doc(it.trim()) }.filter { it.isNotEmpty() }
}

/**
 * Bộ đọc theo mẫu byte do kỹ thuật viên khai báo, cho module có giao thức riêng (ví dụ hỏi bằng lệnh F0 ở 9600 baud,
 * module trả về một chuỗi byte cố định khi có / không có người). Gặp mẫu "có người" ⇒ có người, mẫu "không" ⇒ không.
 */
class BoDocMauHex(private val mauCo: List<ByteArray>, private val mauKhong: List<ByteArray>) : BoDocRadar {
    private val dem = ArrayList<Byte>(256)
    private val daiNhat = (mauCo + mauKhong).maxOfOrNull { it.size } ?: 0

    val coMau: Boolean get() = daiNhat > 0

    override fun nap(du: ByteArray, soByte: Int): List<KetQuaRadar> {
        if (!coMau) return emptyList()
        val kq = mutableListOf<KetQuaRadar>()
        for (i in 0 until soByte) {
            dem.add(du[i])
            // Mẫu dài hơn được ưu tiên, để mẫu này là tiền tố của mẫu kia vẫn phân biệt đúng.
            val khop = (mauCo.map { it to true } + mauKhong.map { it to false })
                .filter { cuoiKhop(it.first) }.maxByOrNull { it.first.size }?.second
            if (khop != null) { kq.add(KetQuaRadar(khop)); dem.clear() }
            else if (dem.size > daiNhat) dem.removeAt(0)
        }
        return kq
    }

    private fun cuoiKhop(m: ByteArray): Boolean {
        if (dem.size < m.size) return false
        val lech = dem.size - m.size
        return m.indices.all { dem[lech + it] == m[it] }
    }
}

/**
 * Tự dò giao thức: nạp cùng dữ liệu cho mọi bộ đọc ứng viên (mẫu hex nếu có khai báo, LD2410, dòng chữ);
 * bộ nào ra kết quả trước thì chốt dùng bộ đó. [giaoThuc] khác "tu_dong" thì chỉ dùng đúng bộ đó.
 */
class BoDocTuDo(
    giaoThuc: String = "tu_dong", mauCo: String = "", mauKhong: String = "",
    /** false khi đang quét cổng chưa chỉ định: dòng chữ "0"/"1" dễ nhận nhầm thiết bị khác. */
    choDongChu: Boolean = true,
) : BoDocRadar {
    private val mau = BoDocMauHex(Hex.docNhieu(mauCo), Hex.docNhieu(mauKhong))
    private val ungVien: List<Pair<String, BoDocRadar>> = when (giaoThuc) {
        "ld2410" -> listOf("ld2410" to BoDocLd2410())
        "dong_chu" -> listOf("dong_chu" to BoDocDongChu())
        "mau_hex" -> listOf("mau_hex" to mau)
        else -> buildList {
            if (mau.coMau) add("mau_hex" to mau)
            add("ld2410" to BoDocLd2410())
            add("dong_chu" to BoDocDongChu(chiDangManh = !choDongChu))
        }
    }

    /** Tên giao thức đã chốt, null khi chưa nhận dạng được. */
    var daChot: String? = if (giaoThuc in listOf("ld2410", "dong_chu", "mau_hex")) ungVien[0].first else null
        private set

    override fun nap(du: ByteArray, soByte: Int): List<KetQuaRadar> {
        daChot?.let { ten -> return ungVien.first { it.first == ten }.second.nap(du, soByte) }
        for ((ten, bo) in ungVien) {
            val kq = bo.nap(du, soByte)
            if (kq.isNotEmpty()) { daChot = ten; return kq }
        }
        return emptyList()
    }
}
