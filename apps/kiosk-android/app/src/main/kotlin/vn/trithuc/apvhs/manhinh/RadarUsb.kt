package vn.trithuc.apvhs.manhinh

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbManager
import androidx.core.content.ContextCompat
import com.hoho.android.usbserial.driver.UsbSerialPort
import com.hoho.android.usbserial.driver.UsbSerialProber
import vn.trithuc.apvhs.radar.BoDocDongChu
import vn.trithuc.apvhs.radar.BoDocLd2410
import vn.trithuc.apvhs.radar.BoDocRadar
import vn.trithuc.apvhs.radar.KetQuaRadar
import kotlin.concurrent.thread

/**
 * Đọc module radar qua bộ chuyển USB–UART. Tự dò giao thức: thử khung nhị phân LD2410 (256000 baud),
 * rồi dòng chữ (115200, 9600 baud) – phù hợp phần lớn module radar 24 GHz bán trên thị trường.
 * Khi chưa có quyền USB sẽ hỏi một lần; chọn "Luôn dùng" để không hỏi lại.
 */
class RadarUsb(
    private val ctx: Context,
    private val nhan: (KetQuaRadar) -> Unit,
    private val trangThai: (ketNoi: Boolean, loi: String?) -> Unit,
) {
    @Volatile private var chay = false
    private var luong: Thread? = null
    private val usb = ctx.getSystemService(Context.USB_SERVICE) as UsbManager

    private val nhanQuyen = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) { if (chay) moLuong() }
    }

    fun batDau() {
        chay = true
        ContextCompat.registerReceiver(ctx, nhanQuyen, IntentFilter(HANH_DONG_QUYEN), ContextCompat.RECEIVER_NOT_EXPORTED)
        moLuong()
    }

    fun dung() {
        chay = false
        runCatching { ctx.unregisterReceiver(nhanQuyen) }
        luong?.interrupt(); luong = null
    }

    private fun moLuong() {
        if (luong?.isAlive == true) return
        luong = thread(name = "radar-usb", isDaemon = true) { vongDoc() }
    }

    private fun vongDoc() {
        while (chay) {
            val driver = UsbSerialProber.getDefaultProber().findAllDrivers(usb).firstOrNull()
            if (driver == null) { trangThai(false, "khong_thay_thiet_bi"); ngu(5000); continue }
            if (!usb.hasPermission(driver.device)) {
                trangThai(false, "chua_cap_quyen_usb")
                val pi = PendingIntent.getBroadcast(ctx, 0, Intent(HANH_DONG_QUYEN).setPackage(ctx.packageName), PendingIntent.FLAG_IMMUTABLE)
                usb.requestPermission(driver.device, pi)
                return // chờ người dùng cấp quyền, nhanQuyen sẽ mở lại luồng
            }
            val ketNoi = usb.openDevice(driver.device)
            if (ketNoi == null) { trangThai(false, "khong_mo_duoc_cong"); ngu(5000); continue }
            val cong = driver.ports.first()
            try {
                cong.open(ketNoi)
                for ((baud, boDoc) in CACH_DOC) {
                    if (!chay) break
                    cong.setParameters(baud, 8, UsbSerialPort.STOPBITS_1, UsbSerialPort.PARITY_NONE)
                    if (docVoi(cong, boDoc())) break // đọc đến khi rút cáp hoặc dừng
                }
                if (chay) trangThai(false, "khong_nhan_dang_duoc_du_lieu")
            } catch (e: Exception) {
                trangThai(false, "loi_doc: ${e.javaClass.simpleName}")
            } finally {
                runCatching { cong.close() }
            }
            ngu(3000)
        }
    }

    /** Trả true nếu giao thức này đọc được dữ liệu (rồi đọc tiếp đến khi lỗi); false nếu 6 giây không ra kết quả nào. */
    private fun docVoi(cong: UsbSerialPort, boDoc: BoDocRadar): Boolean {
        val dem = ByteArray(1024)
        val batDau = System.currentTimeMillis()
        var daNhan = false
        while (chay) {
            val n = cong.read(dem, 500)
            if (n > 0) {
                val kq = boDoc.nap(dem, n)
                if (kq.isNotEmpty() && !daNhan) { daNhan = true; trangThai(true, null) }
                kq.forEach(nhan)
            }
            if (!daNhan && System.currentTimeMillis() - batDau > 6000) return false
        }
        return true
    }

    private fun ngu(ms: Long) = try { Thread.sleep(ms) } catch (_: InterruptedException) { }

    companion object {
        const val HANH_DONG_QUYEN = "vn.trithuc.apvhs.manhinh.QUYEN_USB"
        private val CACH_DOC: List<Pair<Int, () -> BoDocRadar>> = listOf(
            256000 to { BoDocLd2410() },
            115200 to { BoDocDongChu() },
            9600 to { BoDocDongChu() },
        )
    }
}
