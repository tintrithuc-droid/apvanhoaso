package vn.trithuc.apvhs.manhinh

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.util.Log
import org.json.JSONObject
import java.io.File
import java.net.URL
import java.security.MessageDigest
import javax.net.ssl.HttpsURLConnection
import kotlin.concurrent.thread

/**
 * Cập nhật ứng dụng từ máy chủ của xã: đọc https://<tên miền>/ung-dung/phien-ban.json
 *   {"version_code": 2, "version_name": "1.0.1", "duong_dan": "/ung-dung/ap-van-hoa-so-1.0.1.apk", "sha256": "<64 hex>"}
 * tải tệp APK, kiểm tra SHA-256, cài bằng PackageInstaller. Android chỉ chấp nhận bản cùng chữ ký số với bản đang chạy.
 * Máy đã đặt ứng dụng làm chủ thiết bị (Device Owner) thì cài im lặng; nếu không, Android hỏi xác nhận trên màn hình.
 */
object CapNhat {
    @Volatile private var dangChay = false

    /** [choRanh]: tải xong thì chờ tới khi màn hình rảnh mới cài (tự cập nhật); lệnh từ quản trị, kỹ thuật viên thì cài ngay. */
    fun batDau(ctx: Context, tenMien: String, choRanh: Boolean = false): String {
        if (dangChay) return "dang_cap_nhat"
        dangChay = true
        thread(name = "cap-nhat", isDaemon = true) {
            var loi = false
            try { chay(ctx.applicationContext, tenMien, choRanh) } catch (e: Exception) { loi = true; Log.w("CapNhat", "Lỗi cập nhật", e) } finally { dangChay = false; TuCapNhat.ketQua(loi) }
        }
        return "dang_cap_nhat"
    }

    private fun chay(ctx: Context, tenMien: String, choRanh: Boolean) {
        val j = JSONObject(docChu("https://$tenMien/ung-dung/phien-ban.json"))
        val ma = j.getLong("version_code")
        val hienTai = ctx.packageManager.getPackageInfo(ctx.packageName, 0).longVersionCode
        if (ma <= hienTai) { Log.i("CapNhat", "Không có bản mới ($hienTai)"); return }
        val duongDan = j.getString("duong_dan")
        require(duongDan.startsWith("/") && !duongDan.startsWith("//")) { "Đường dẫn phải cùng máy chủ" }
        val sha = j.getString("sha256").lowercase()
        require(Regex("^[a-f0-9]{64}$").matches(sha)) { "Thiếu SHA-256" }

        val tep = File(ctx.cacheDir, "cap-nhat.apk")
        val md = MessageDigest.getInstance("SHA-256")
        moKetNoi("https://$tenMien$duongDan").inputStream.use { vao ->
            tep.outputStream().use { ra ->
                val b = ByteArray(64 * 1024)
                var tong = 0L
                while (true) {
                    val n = vao.read(b); if (n < 0) break
                    tong += n; require(tong < 200L * 1024 * 1024) { "Tệp quá lớn" }
                    md.update(b, 0, n); ra.write(b, 0, n)
                }
            }
        }
        val thuc = md.digest().joinToString("") { "%02x".format(it) }
        if (thuc != sha) { tep.delete(); error("Sai SHA-256") }
        // Cài xong ứng dụng khởi động lại: chờ không có ai chạm màn hình 3 phút (tối đa 6 giờ, quá thì cài luôn).
        if (choRanh) {
            val het = android.os.SystemClock.elapsedRealtime() + 6 * 3600_000L
            while (!TuCapNhat.ranh() && android.os.SystemClock.elapsedRealtime() < het) Thread.sleep(30_000)
        }

        val pi = ctx.packageManager.packageInstaller
        val tham = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
            setAppPackageName(ctx.packageName)
            if (android.os.Build.VERSION.SDK_INT >= 31) setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        }
        val id = pi.createSession(tham)
        try {
            pi.openSession(id).use { phien ->
                tep.inputStream().use { vao -> phien.openWrite("apk", 0, tep.length()).use { ra -> vao.copyTo(ra); phien.fsync(ra) } }
                val bao = PendingIntent.getBroadcast(
                    ctx, id, Intent(ctx, KetQuaCaiDatReceiver::class.java),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE,
                )
                phien.commit(bao.intentSender)
            }
        } catch (e: Exception) {
            // Ghi dở (hết bộ nhớ, tệp hỏng…): hủy phiên cài để không để lại phiên treo chiếm dung lượng.
            runCatching { pi.abandonSession(id) }
            throw e
        } finally {
            tep.delete()
        }
    }

    private fun moKetNoi(url: String) = (URL(url).openConnection() as HttpsURLConnection).apply {
        connectTimeout = 15_000; readTimeout = 60_000; instanceFollowRedirects = false
        if (responseCode != 200) error("HTTP $responseCode")
    }

    private fun docChu(url: String) = moKetNoi(url).inputStream.bufferedReader().use { it.readText().take(10_000) }
}

/** Nhận kết quả cài đặt; khi Android cần người xác nhận (máy chưa là Device Owner) thì mở hộp thoại xác nhận. */
class KetQuaCaiDatReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, i: Intent) {
        when (i.getIntExtra(PackageInstaller.EXTRA_STATUS, -999)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                @Suppress("DEPRECATION")
                (i.getParcelableExtra<Intent>(Intent.EXTRA_INTENT))?.let { ctx.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
            }
            PackageInstaller.STATUS_SUCCESS -> Log.i("CapNhat", "Đã cài bản mới")
            else -> Log.w("CapNhat", "Cài không thành công: ${i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)}")
        }
    }
}
