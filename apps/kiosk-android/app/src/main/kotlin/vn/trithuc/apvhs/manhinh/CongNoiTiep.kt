package vn.trithuc.apvhs.manhinh

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.hardware.usb.UsbManager
import android.serialport.SerialPort
import android.serialport.SerialPortFinder
import com.hoho.android.usbserial.driver.UsbSerialPort
import com.hoho.android.usbserial.driver.UsbSerialProber
import java.io.File
import java.io.IOException
import java.util.concurrent.atomic.AtomicBoolean

/** Một cổng nối tiếp đã mở: cổng serial gắn trên bo mạch (/dev/ttyS*) hoặc bộ chuyển USB–UART. */
interface CongNoiTiep {
    /** Mô tả ngắn để hiện trên màn hình cài đặt và báo về trang quản trị, ví dụ "ttyS3 · 9600". */
    val moTa: String
    /** Đọc tối đa [dem].size byte, chờ tối đa [choMs]; trả số byte đọc được (0 nếu hết giờ). */
    fun doc(dem: ByteArray, choMs: Int): Int
    fun ghi(du: ByteArray)
    fun dong()
}

/** Cổng serial trên bo mạch chủ (RK3576 và các bo Android công nghiệp): /dev/ttyS*, /dev/ttyACM*, /dev/ttyUSB*… */
class CongBoMach(val duongDan: String, val baud: Int) : CongNoiTiep {
    private val cong: SerialPort = try {
        // Tự kiểm tra trước: thư viện sẽ chạy su để chmod 666 nếu thiếu quyền; ứng dụng kiosk không được tự đổi quyền thiết bị.
        val f = File(duongDan)
        if (!f.exists()) throw IOException("not exists")
        if (!f.canRead() || !f.canWrite()) throw SecurityException()
        // O_NONBLOCK: không treo ở lệnh open khi cổng chờ tín hiệu modem; việc đọc đã dò available() nên không cần chặn.
        SerialPort.newBuilder(File(duongDan), baud).flags(O_NONBLOCK).build()
    } catch (e: SecurityException) {
        throw IOException("khong_co_quyen_doc_ghi $duongDan")
    } catch (e: IOException) {
        throw IOException(if (e.message?.contains("not exists") == true) "khong_thay_cong $duongDan" else "khong_mo_duoc_cong $duongDan (quyền hoặc SELinux)")
    }
    private val daDong = AtomicBoolean(false)
    private val vao = cong.inputStream
    private val ra = cong.outputStream
    override val moTa = "${duongDan.substringAfterLast('/')} · $baud"

    override fun doc(dem: ByteArray, choMs: Int): Int {
        val het = System.currentTimeMillis() + choMs
        while (true) {
            // Đọc chặn trên tty không có hết giờ: chỉ đọc khi đã có dữ liệu chờ sẵn.
            val co = vao.available()
            if (co > 0) return vao.read(dem, 0, minOf(co, dem.size))
            if (System.currentTimeMillis() >= het) return 0
            Thread.sleep(20)
        }
    }

    override fun ghi(du: ByteArray) { ra.write(du); ra.flush() }
    /** Chỉ đóng một lần: thư viện không xóa mã tệp sau khi đóng, đóng lần hai có thể đóng nhầm tệp khác vừa mở. */
    override fun dong() { if (daDong.compareAndSet(false, true)) runCatching { cong.tryClose() } }

    companion object {
        init { SerialPort.setSuPath("/khong-dung-su") } // chặn hẳn đường gọi su của thư viện
        private const val O_NONBLOCK = 0x800
        private val TIEN_TO = listOf("ttyS", "ttyACM", "ttyUSB", "ttyWCH", "ttyGS", "ttyHS", "ttyFIQ", "ttyAMA", "ttyMSM")

        /** Danh sách cổng serial có trên máy (đọc /proc/tty/drivers và quét /dev). */
        fun danhSach(): List<String> {
            val tuDriver = runCatching { SerialPortFinder().allDevicesPath.toList() }.getOrDefault(emptyList())
            val tuDev = File("/dev").listFiles { f -> TIEN_TO.any { f.name.startsWith(it) } }?.map { it.absolutePath }.orEmpty()
            return (tuDriver + tuDev).distinct().sortedWith(compareBy({ it.trimEnd { c -> c.isDigit() } }, { it.takeLastWhile { c -> c.isDigit() }.toIntOrNull() ?: 0 }))
        }

        /** Cổng mở được (có quyền đọc ghi) để tự dò; bỏ cổng gỡ lỗi hệ thống (ttyFIQ). */
        fun coTheDung(): List<String> = danhSach().filter { !it.contains("ttyFIQ") && File(it).let { f -> f.canRead() && f.canWrite() } }
    }
}

/** Bộ chuyển USB–UART (CH340, CP210x, FTDI, PL2303…). Cần quyền USB: hỏi một lần, chọn "Luôn dùng". */
class CongUsb private constructor(private val cong: UsbSerialPort, baud: Int, ten: String) : CongNoiTiep {
    override val moTa = "USB $ten · $baud"
    override fun doc(dem: ByteArray, choMs: Int): Int = cong.read(dem, choMs)
    override fun ghi(du: ByteArray) = cong.write(du, 1000)
    override fun dong() { runCatching { cong.close() } }

    companion object {
        const val HANH_DONG_QUYEN = "vn.trithuc.apvhs.manhinh.QUYEN_USB"

        sealed class KetQua {
            class Mo(val cong: CongUsb) : KetQua()
            class Loi(val ma: String) : KetQua()
        }

        fun coThietBi(ctx: Context): Boolean =
            UsbSerialProber.getDefaultProber().findAllDrivers(ctx.getSystemService(Context.USB_SERVICE) as UsbManager).isNotEmpty()

        fun mo(ctx: Context, baud: Int): KetQua {
            val usb = ctx.getSystemService(Context.USB_SERVICE) as UsbManager
            val driver = UsbSerialProber.getDefaultProber().findAllDrivers(usb).firstOrNull() ?: return KetQua.Loi("khong_thay_thiet_bi")
            if (!usb.hasPermission(driver.device)) {
                val pi = PendingIntent.getBroadcast(ctx, 0, Intent(HANH_DONG_QUYEN).setPackage(ctx.packageName), PendingIntent.FLAG_IMMUTABLE)
                usb.requestPermission(driver.device, pi)
                return KetQua.Loi("chua_cap_quyen_usb")
            }
            val ketNoi = usb.openDevice(driver.device) ?: return KetQua.Loi("khong_mo_duoc_cong")
            val cong = driver.ports.first()
            return try {
                cong.open(ketNoi)
                cong.setParameters(baud, 8, UsbSerialPort.STOPBITS_1, UsbSerialPort.PARITY_NONE)
                KetQua.Mo(CongUsb(cong, baud, driver.javaClass.simpleName.removeSuffix("SerialDriver")))
            } catch (e: Exception) {
                runCatching { cong.close() }
                KetQua.Loi("loi_mo_usb: ${e.javaClass.simpleName}")
            }
        }
    }
}
