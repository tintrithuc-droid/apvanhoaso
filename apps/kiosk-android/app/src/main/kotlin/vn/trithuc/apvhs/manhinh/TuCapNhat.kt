package vn.trithuc.apvhs.manhinh

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log

/**
 * Tự cập nhật khi có mạng (từ 1.4.1). Màn hình tại ấp hay mất mạng, nên ngoài lần kiểm tra 03:30 còn kiểm tra:
 * - ngay khi có mạng trở lại (chờ 20 giây cho mạng ổn định),
 * - 2 phút sau khi ứng dụng khởi động,
 * - mỗi 6 giờ khi đang có mạng.
 * Hai lần kiểm tra cách nhau ít nhất 30 phút (lần trước lỗi thì 5 phút), để mạng chập chờn không tải đi tải lại.
 * Tải xong thì chỉ cài khi màn hình rảnh (không ai chạm trong 3 phút), vì cài xong ứng dụng khởi động lại.
 */
object TuCapNhat {
    private const val CACH_DINH_KY_MS = 6 * 3600_000L
    private const val TOI_THIEU_MS = 30 * 60_000L
    private const val THU_LAI_KHI_LOI_MS = 5 * 60_000L
    const val RANH_SAU_MS = 3 * 60_000L

    @Volatile private var lanKiemTra = 0L          // elapsedRealtime của lần kiểm tra gần nhất (0 = chưa)
    @Volatile private var lanLoi = false
    /** Lần chạm màn hình gần nhất (ManHinhActivity ghi), để chỉ cài khi không có người đang dùng. */
    @Volatile var lanChamCuoi = 0L

    private val chinh = Handler(Looper.getMainLooper())
    private var nghe: ConnectivityManager.NetworkCallback? = null

    fun ranh() = SystemClock.elapsedRealtime() - lanChamCuoi >= RANH_SAU_MS

    /** Kiểm tra nếu đã đủ lâu kể từ lần trước. [lyDo] chỉ để ghi nhật ký. */
    fun thu(ctx: Context, lyDo: String, batBuoc: Boolean = false) {
        val tenMien = (ctx.applicationContext as UngDung).caiDat.tenMien ?: return
        val bay = SystemClock.elapsedRealtime()
        val cach = if (lanLoi) THU_LAI_KHI_LOI_MS else TOI_THIEU_MS
        if (!batBuoc && lanKiemTra != 0L && bay - lanKiemTra < cach) return
        lanKiemTra = bay
        Log.i("CapNhat", "Kiểm tra bản mới ($lyDo)")
        CapNhat.batDau(ctx, tenMien, choRanh = true)
    }

    /** CapNhat báo kết quả một lần kiểm tra (lỗi mạng thì cho thử lại sớm hơn). */
    fun ketQua(loi: Boolean) { lanLoi = loi }

    /** Đến hạn định kỳ 6 giờ chưa (gọi mỗi phút từ ManHinhActivity). */
    fun nhip(ctx: Context) {
        if (lanKiemTra != 0L && SystemClock.elapsedRealtime() - lanKiemTra < CACH_DINH_KY_MS) return
        if (coMang(ctx)) thu(ctx, "dinh_ky")
    }

    fun batDau(ctx: Context) {
        val app = ctx.applicationContext
        chinh.postDelayed({ thu(app, "khoi_dong") }, 2 * 60_000L)
        if (nghe != null) return
        val cm = app.getSystemService(ConnectivityManager::class.java) ?: return
        val n = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                chinh.removeCallbacks(kiemTraCoMang)
                chinh.postDelayed(kiemTraCoMang, 20_000L)
            }
            private val kiemTraCoMang = Runnable { if (coMang(app)) thu(app, "co_mang_lai") }
        }
        runCatching { cm.registerDefaultNetworkCallback(n) }.onSuccess { nghe = n }
    }

    fun dung(ctx: Context) {
        val n = nghe ?: return
        runCatching { ctx.applicationContext.getSystemService(ConnectivityManager::class.java)?.unregisterNetworkCallback(n) }
        nghe = null
    }

    private fun coMang(ctx: Context): Boolean {
        val cm = ctx.getSystemService(ConnectivityManager::class.java) ?: return false
        val cap = cm.getNetworkCapabilities(cm.activeNetwork) ?: return false
        return cap.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }
}
