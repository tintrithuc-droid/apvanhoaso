package vn.trithuc.apvhs.manhinh

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import androidx.core.content.ContextCompat
import org.json.JSONObject
import vn.trithuc.apvhs.radar.BoDocTuDo
import vn.trithuc.apvhs.radar.Hex
import vn.trithuc.apvhs.radar.KetQuaRadar
import kotlin.concurrent.thread

/**
 * Cấu hình kết nối radar (khóa trong nhan_biet của cấu hình màn hình; để trống thì dùng cấu hình kỹ thuật viên lưu tại máy).
 *  - cong: "" tự dò (cổng trên bo trước, rồi USB) | "usb" | đường dẫn cổng trên bo, ví dụ "/dev/ttyS3".
 *  - baud: 0 tự dò (9600, 115200, 256000) hoặc giá trị cố định.
 *  - giao_thuc: tu_dong | ld2410 | dong_chu | mau_hex.
 *  - lenh_hoi_hex + chu_ky_hoi_ms: lệnh gửi định kỳ cho module chỉ trả lời khi được hỏi (ví dụ "F0").
 *  - mau_co_hex / mau_khong_hex: chuỗi byte module trả về khi có / không có người (nhiều mẫu cách nhau "|").
 */
/** Lệnh hỏi của module radar gắn trên bo RK3576 (theo hãng màn hình: gửi F0, 9600 baud); dùng khi tự dò cổng bo mạch. */
private const val LENH_HOI_MAC_DINH = "F0"

data class CauHinhCong(
    val cong: String = "",
    val baud: Int = 0,
    val giaoThuc: String = "tu_dong",
    val lenhHoiHex: String = "",
    val chuKyHoiMs: Int = 1000,
    val mauCoHex: String = "",
    val mauKhongHex: String = "",
) {
    fun json(): JSONObject = JSONObject().apply {
        put("cong", cong); put("baud", baud); put("giao_thuc", giaoThuc); put("lenh_hoi_hex", lenhHoiHex)
        put("chu_ky_hoi_ms", chuKyHoiMs); put("mau_co_hex", mauCoHex); put("mau_khong_hex", mauKhongHex)
    }

    companion object {
        val BAUD_TU_DO = listOf(9600, 115200, 256000)
        val BAUD_CHON = listOf(9600, 19200, 38400, 57600, 115200, 230400, 256000, 460800)

        /**
         * Ghép: khóa nào trang quản trị đặt cụ thể thì dùng, còn lại lấy cấu hình kỹ thuật viên lưu tại máy, cuối cùng là tự dò.
         * "tu_dong" và chuỗi rỗng/0 nghĩa là "không đặt"; chu kỳ hỏi của quản trị chỉ tính khi quản trị đặt lệnh hỏi.
         */
        fun tu(quanTri: JSONObject?, taiMay: JSONObject?): CauHinhCong {
            fun co(j: JSONObject?, k: String) = j?.optString(k)?.takeIf { it.isNotBlank() && it != "tu_dong" }
            fun s(k: String, md: String) = co(quanTri, k) ?: co(taiMay, k) ?: md
            fun i(k: String, md: Int) = quanTri?.optInt(k, 0)?.takeIf { it > 0 } ?: taiMay?.optInt(k, 0)?.takeIf { it > 0 } ?: md
            val chuKy = (if (co(quanTri, "lenh_hoi_hex") != null) quanTri?.optInt("chu_ky_hoi_ms", 0) else null)?.takeIf { it > 0 }
                ?: taiMay?.optInt("chu_ky_hoi_ms", 0)?.takeIf { it > 0 } ?: 1000
            val gt = s("giao_thuc", "tu_dong")
            return CauHinhCong(
                cong = s("cong", ""),
                baud = i("baud", 0),
                giaoThuc = gt.takeIf { it in listOf("tu_dong", "ld2410", "dong_chu", "mau_hex") } ?: "tu_dong",
                lenhHoiHex = s("lenh_hoi_hex", "").takeIf { Hex.doc(it) != null } ?: "",
                chuKyHoiMs = chuKy.coerceIn(200, 10_000),
                mauCoHex = s("mau_co_hex", ""),
                mauKhongHex = s("mau_khong_hex", ""),
            )
        }
    }
}

/**
 * Đọc module radar qua cổng nối tiếp (trên bo mạch hoặc USB–UART), tự dò cổng, tốc độ và giao thức:
 * thử lần lượt từng (cổng, baud); trong 6 giây bộ đọc nào ra kết quả thì chốt và đọc tiếp đến khi lỗi hoặc dừng.
 */
class RadarNoiTiep(
    private val ctx: Context,
    private val ch: CauHinhCong,
    private val nhan: (KetQuaRadar) -> Unit,
    private val trangThai: (ketNoi: Boolean, loi: String?, moTa: String?) -> Unit,
) {
    @Volatile private var chay = false
    private var luong: Thread? = null

    private val nhanQuyen = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) { if (chay) moLuong() }
    }

    fun batDau() {
        chay = true
        ContextCompat.registerReceiver(ctx, nhanQuyen, IntentFilter(CongUsb.HANH_DONG_QUYEN), ContextCompat.RECEIVER_NOT_EXPORTED)
        moLuong()
    }

    /** Dừng và chờ luồng đọc đóng cổng (tối đa 2 giây) để nơi khác mở lại cổng không bị tranh. */
    fun dung() {
        chay = false
        runCatching { ctx.unregisterReceiver(nhanQuyen) }
        luong?.let { it.interrupt(); runCatching { it.join(2000) } }
        luong = null
    }

    private fun moLuong() {
        if (luong?.isAlive == true) return
        luong = thread(name = "radar-noi-tiep", isDaemon = true) { vongDoc() }
    }

    private fun dsBaud() = if (ch.baud > 0) listOf(ch.baud) else CauHinhCong.BAUD_TU_DO

    private fun vongDoc() {
        while (chay) {
            val dsCong: List<String> = when {
                ch.cong == "usb" -> listOf("usb")
                ch.cong.isNotEmpty() -> listOf(ch.cong)
                else -> CongBoMach.coTheDung() + (if (CongUsb.coThietBi(ctx)) listOf("usb") else emptyList())
            }
            if (dsCong.isEmpty()) { trangThai(false, "khong_thay_thiet_bi", null); ngu(10_000); continue }
            var loiCuoi = "khong_nhan_dang_duoc_du_lieu"
            thu@ for (ten in dsCong) for (baud in dsBaud()) {
                if (!chay) return
                val cong: CongNoiTiep = if (ten == "usb") {
                    when (val kq = CongUsb.mo(ctx, baud)) {
                        is CongUsb.Companion.KetQua.Mo -> kq.cong
                        is CongUsb.Companion.KetQua.Loi -> { loiCuoi = kq.ma; if (kq.ma == "chua_cap_quyen_usb") { trangThai(false, kq.ma, null); return }; continue }
                    }
                } else {
                    try { CongBoMach(ten, baud) } catch (e: Exception) { loiCuoi = e.message ?: "khong_mo_duoc_cong"; continue }
                }
                try {
                    if (docVoi(cong, chiDinh = ch.cong.isNotEmpty() || ten == "usb", boMach = ten != "usb")) break@thu // đã đọc đến khi dừng
                    // Cổng có trả lời lệnh hỏi nhưng chưa nhận dạng được dữ liệu: báo tên cổng để kỹ thuật viên chọn và cấu hình mẫu.
                    coTraLoi?.let { loiCuoi = "co_tra_loi_chua_nhan_dang: $it"; coTraLoi = null }
                } catch (e: Exception) {
                    loiCuoi = "loi_doc: ${e.javaClass.simpleName}"
                } finally {
                    cong.dong()
                }
            }
            if (chay) trangThai(false, loiCuoi, null)
            ngu(5000)
        }
    }

    /**
     * Trả true nếu nhận dạng được dữ liệu (rồi đọc tiếp đến khi dừng); false nếu 6 giây không ra kết quả.
     * Cổng chưa chỉ định (đang quét tự dò): cổng trên bo mạch được gửi lệnh hỏi (lệnh đã cấu hình, mặc định F0 – lệnh của
     * module radar gắn bo RK3576) để nhận ra module chỉ trả lời khi được hỏi; không nhận dạng dòng chữ "0"/"1" để tránh
     * nhận nhầm thiết bị khác. Cổng có trả lời mà chưa nhận dạng được thì ghi vào [coTraLoi].
     */
    private fun docVoi(cong: CongNoiTiep, chiDinh: Boolean, boMach: Boolean = false): Boolean {
        val boDoc = BoDocTuDo(ch.giaoThuc, ch.mauCoHex, ch.mauKhongHex, choDongChu = chiDinh || ch.giaoThuc == "dong_chu")
        val lenh = when {
            chiDinh -> Hex.doc(ch.lenhHoiHex)?.takeIf { it.isNotEmpty() }
            boMach -> Hex.doc(ch.lenhHoiHex.ifEmpty { LENH_HOI_MAC_DINH })?.takeIf { it.isNotEmpty() }
            else -> null
        }
        var soByteNhan = 0
        val dem = ByteArray(1024)
        val batDau = System.currentTimeMillis()
        var lanHoi = 0L
        var daNhan = false
        var lanNhanCuoi = batDau
        var baoMat = false
        while (chay) {
            val bayGio = System.currentTimeMillis()
            if (lenh != null && bayGio - lanHoi >= ch.chuKyHoiMs) { cong.ghi(lenh); lanHoi = bayGio }
            val n = cong.doc(dem, 200)
            if (n > 0) {
                soByteNhan += n
                val kq = boDoc.nap(dem, n)
                if (kq.isNotEmpty()) {
                    lanNhanCuoi = bayGio
                    if (!daNhan || baoMat) { daNhan = true; baoMat = false; trangThai(true, null, "${cong.moTa} · ${boDoc.daChot}") }
                }
                kq.forEach(nhan)
            }
            // Module được hỏi định kỳ hoặc LD2410 (gửi liên tục): im quá 30 giây là mất dữ liệu (ttyS không báo lỗi khi rút cáp).
            if (daNhan && !baoMat && (lenh != null || boDoc.daChot == "ld2410") && bayGio - lanNhanCuoi > 30_000) {
                baoMat = true; trangThai(false, "mat_du_lieu_30_giay", cong.moTa)
            }
            if (!daNhan && bayGio - batDau > 6000) {
                if (!chiDinh && lenh != null && soByteNhan > 0) coTraLoi = cong.moTa
                return false
            }
        }
        return true
    }

    /** Cổng có trả lời lệnh hỏi trong lần quét gần nhất nhưng chưa nhận dạng được dữ liệu. */
    @Volatile private var coTraLoi: String? = null

    private fun ngu(ms: Long) = try { Thread.sleep(ms) } catch (_: InterruptedException) { }
}
