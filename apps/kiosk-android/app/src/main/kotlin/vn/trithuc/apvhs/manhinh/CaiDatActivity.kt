package vn.trithuc.apvhs.manhinh

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.view.View
import android.webkit.WebStorage
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import org.json.JSONObject
import java.net.URL
import javax.net.ssl.HttpsURLConnection
import kotlin.concurrent.thread

/**
 * Cài đặt dành cho kỹ thuật viên: tên miền của xã/phường, mã PIN, kiểm tra kết nối và cảm biến,
 * kiểm tra cập nhật, tạm mở khóa 15 phút để vào cài đặt Android, xóa kích hoạt.
 */
class CaiDatActivity : Activity() {
    private val ud get() = application as UngDung
    private lateinit var oTenMien: EditText
    private lateinit var oPin: EditText
    private lateinit var oPin2: EditText
    private lateinit var trangThai: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val dp = resources.displayMetrics.density
        val cot = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding((32 * dp).toInt(), (32 * dp).toInt(), (32 * dp).toInt(), (32 * dp).toInt()) }
        fun nhan(s: String, co: Float = 18f, dam: Boolean = false) = TextView(this).apply {
            text = s; textSize = co; setTextColor(Color.parseColor("#13343B")); if (dam) setTypeface(typeface, Typeface.BOLD)
            setPadding(0, (12 * dp).toInt(), 0, (4 * dp).toInt())
        }.also { cot.addView(it) }
        fun nut(s: String, f: () -> Unit) = Button(this).apply { text = s; textSize = 18f; isAllCaps = false; setOnClickListener { f() } }.also { cot.addView(it) }

        nhan("Cài đặt màn hình Ấp văn hóa số", 26f, true)
        nhan("Tên miền của xã/phường (do Tri Thức cung cấp)")
        oTenMien = EditText(this).apply {
            hint = "vd: chau-thanh.apvanhoaso.trithucsoft.vn"; inputType = InputType.TYPE_TEXT_VARIATION_URI; textSize = 20f
            setText(ud.caiDat.tenMien ?: "")
        }.also { cot.addView(it) }
        nhan(if (ud.caiDat.coPin) "Đổi mã PIN kỹ thuật viên (để trống nếu giữ nguyên)" else "Đặt mã PIN kỹ thuật viên (6–8 chữ số)")
        oPin = EditText(this).apply { hint = "Mã PIN mới"; inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD; textSize = 20f }.also { cot.addView(it) }
        oPin2 = EditText(this).apply { hint = "Nhập lại mã PIN"; inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD; textSize = 20f }.also { cot.addView(it) }

        nut("Kiểm tra kết nối với máy chủ của xã") { kiemTraKetNoi() }
        nut("Lưu và mở màn hình") { luu() }

        nhan("Tình trạng", 20f, true)
        trangThai = nhan("", 16f)
        nut("Làm mới tình trạng") { capNhatTrangThai() }
        nut("Kiểm tra và cài bản cập nhật ứng dụng") {
            val tm = ud.caiDat.tenMien
            trangThai.text = if (tm == null) "Chưa có tên miền." else "Đang kiểm tra bản cập nhật (${CapNhat.batDau(this, tm)})…"
        }
        nut("Thử cổng radar (serial trên bo mạch hoặc USB)") { startActivity(Intent(this, ThuCongActivity::class.java)) }
        nut("Mở hỗ trợ từ xa (AnyDesk)") { moHoTroTuXa() }
        nut("Tạm mở khóa 15 phút và mở Cài đặt Android") {
            ud.caiDat.tamMoKhoaDen = System.currentTimeMillis() + 15 * 60_000
            QuanTriThietBi.apDungChinhSach(this) // mở tạm gỡ lỗi USB trong 15 phút; hết hạn màn hình chính tự khóa lại
            runCatching { stopLockTask() }
            startActivity(Intent(Settings.ACTION_SETTINGS))
        }
        nut("Xóa kích hoạt màn hình (để kích hoạt lại bằng mã mới)") {
            AlertDialog.Builder(this).setMessage("Màn hình sẽ ngừng hiển thị cho đến khi nhập mã kích hoạt mới từ trang quản trị. Tiếp tục?")
                .setPositiveButton("Xóa") { _, _ ->
                    ud.caiDat.luuKhoa(""); WebStorage.getInstance().deleteAllData()
                    trangThai.text = "Đã xóa kích hoạt."
                }.setNegativeButton("Hủy", null).show()
        }
        nut("Thu hồi quyền chủ thiết bị (trước khi gỡ ứng dụng)") {
            AlertDialog.Builder(this)
                .setMessage("Màn hình sẽ thoát chế độ một ứng dụng và gỡ mọi hạn chế (khôi phục gốc, gỡ lỗi…). Chỉ làm khi cần gỡ ứng dụng để cài bản ký khóa khác hoặc thu hồi thiết bị. Tiếp tục?")
                .setPositiveButton("Thu hồi") { _, _ ->
                    runCatching { stopLockTask() }
                    trangThai.text = if (QuanTriThietBi.thuHoiChuThietBi(this)) "Đã thu hồi quyền chủ thiết bị. Có thể gỡ ứng dụng trong Cài đặt Android."
                    else "Không thu hồi được (máy chưa đặt ứng dụng làm chủ thiết bị?)."
                }.setNegativeButton("Hủy", null).show()
        }
        if (ud.caiDat.diaChiManHinh != null && ud.caiDat.coPin) nut("Quay lại màn hình") { ud.caiDat.tamMoKhoaDen = 0; QuanTriThietBi.apDungChinhSach(this); ManHinhActivity.moLai(this); finish() }

        setContentView(ScrollView(this).apply { setBackgroundColor(Color.parseColor("#EAF7F7")); addView(cot) })
        capNhatTrangThai()
    }

    /** Mở ứng dụng hỗ trợ từ xa đã cài; ứng dụng này nằm trong danh sách được phép của chế độ một ứng dụng. */
    private fun moHoTroTuXa() {
        QuanTriThietBi.apDungChinhSach(this) // nạp lại danh sách được phép (nếu cấu hình từ xa vừa đổi)
        val goi = ud.caiDat.goiHoTro.firstOrNull { packageManager.getLaunchIntentForPackage(it) != null }
        if (goi == null) {
            trangThai.text = "Chưa cài ứng dụng hỗ trợ từ xa (${ud.caiDat.goiHoTro.joinToString()}). Xem mục Hỗ trợ từ xa trong hướng dẫn lắp đặt."
            return
        }
        // Không có Device Owner thì màn hình chính không giữ khóa, chỉ cần mở ứng dụng; có thì ứng dụng chạy trong chế độ khóa.
        if (!QuanTriThietBi.laChuThietBi(this)) ud.caiDat.tamMoKhoaDen = System.currentTimeMillis() + 15 * 60_000
        startActivity(packageManager.getLaunchIntentForPackage(goi)!!.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    private fun capNhatTrangThai() {
        val ch = JSONObject(ud.camBien.trangThaiJson())
        trangThai.text = buildString {
            appendLine("Phiên bản ứng dụng: ${BuildConfig.VERSION_NAME}")
            appendLine("Chế độ một ứng dụng (Device Owner): ${if (QuanTriThietBi.laChuThietBi(this@CaiDatActivity)) "đã bật" else "CHƯA bật – xem hướng dẫn lắp đặt"}")
            QuanTriThietBi.loiChinhSach.takeIf { it.isNotEmpty() }?.let { appendLine("Chính sách thiết bị chưa áp dụng được: ${it.joinToString()}") }
            appendLine("Trình duyệt hệ thống (WebView): ${phienBanWebView()}")
            appendLine("Tên miền: ${ud.caiDat.tenMien ?: "chưa đặt"}")
            val hoTro = ud.caiDat.goiHoTro.firstOrNull { packageManager.getLaunchIntentForPackage(it) != null }
            appendLine("Hỗ trợ từ xa: ${hoTro ?: "chưa cài (${ud.caiDat.goiHoTro.joinToString()})"}")
            appendLine("Kích hoạt: ${if (ud.caiDat.docKhoa().isNotEmpty()) "đã kích hoạt" else "chưa kích hoạt"}")
            append("Cảm biến: nguồn ${ch.optString("nguon")}, ${if (ch.optBoolean("ket_noi")) "đang nhận dữ liệu" else "chưa nhận dữ liệu"}")
            ch.optString("mo_ta").takeIf { it.isNotEmpty() }?.let { append(" – $it") }
            ch.optString("loi").takeIf { it.isNotEmpty() }?.let { append(" ($it)") }
        }
    }

    private fun kiemTraKetNoi() {
        val tm = CaiDat.chuanHoaTenMien(oTenMien.text.toString())
        if (tm == null) { trangThai.text = "Tên miền không hợp lệ."; return }
        trangThai.text = "Đang kiểm tra https://$tm …"
        thread(isDaemon = true) {
            val kq = runCatching {
                val c = (URL("https://$tm/api/v1/cau-hinh").openConnection() as HttpsURLConnection).apply { connectTimeout = 10_000; readTimeout = 10_000 }
                if (c.responseCode != 200) error("máy chủ trả mã ${c.responseCode}")
                val j = JSONObject(c.inputStream.bufferedReader().use { it.readText() })
                val dv = j.optJSONObject("don_vi") ?: error("tên miền này không phải của một xã/phường")
                "Kết nối tốt: ${dv.optString("ten")}, ${dv.optString("tinh")}."
            }.getOrElse { "Không kết nối được: ${it.message ?: it.javaClass.simpleName}" }
            runOnUiThread { trangThai.text = kq }
        }
    }

    private fun luu() {
        val tm = CaiDat.chuanHoaTenMien(oTenMien.text.toString())
        if (tm == null) { trangThai.text = "Tên miền không hợp lệ."; return }
        val p = oPin.text.toString()
        if (p.isNotEmpty() || !ud.caiDat.coPin) {
            if (!Regex("^\\d{6,8}$").matches(p)) { trangThai.text = "Mã PIN phải gồm 6–8 chữ số."; return }
            if (Regex("^(\\d)\\1+$").matches(p) || "0123456789".contains(p) || "9876543210".contains(p)) {
                trangThai.text = "Mã PIN quá dễ đoán (toàn số giống nhau hoặc dãy liên tiếp)."; return
            }
            if (p != oPin2.text.toString()) { trangThai.text = "Hai lần nhập mã PIN không khớp."; return }
            ud.caiDat.datPin(p)
        }
        val doiTenMien = tm != ud.caiDat.tenMien
        ud.caiDat.tenMien = tm
        if (doiTenMien) { ud.caiDat.luuKhoa(""); WebStorage.getInstance().deleteAllData() } // khóa cũ thuộc xã khác
        ud.caiDat.tamMoKhoaDen = 0
        QuanTriThietBi.apDungChinhSach(this)
        ManHinhActivity.moLai(this)
        finish()
    }

    override fun onResume() { super.onResume(); if (::trangThai.isInitialized) capNhatTrangThai(); window.decorView.visibility = View.VISIBLE }
}
