package vn.trithuc.apvhs.manhinh

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.lifecycle.LifecycleOwner
import org.json.JSONObject
import vn.trithuc.apvhs.radar.BoLocCoNguoi
import vn.trithuc.apvhs.radar.KetQuaRadar

/**
 * Điều phối nguồn nhận biết người đến (radar USB mặc định, camera tùy chọn) theo cấu hình từ trang quản trị
 * (nguon, khoang_cach_m, giu_giay, do_nhay), lọc nhiễu bằng BoLocCoNguoi và báo thay đổi cho giao diện web.
 * Không lưu hình ảnh, không nhận dạng ai: chỉ có/không có người và khoảng cách.
 */
class CamBienQuanLy(private val ctx: Context) {
    data class TrangThai(val nguon: String, val ketNoi: Boolean, val loi: String?)

    private val chinh = Handler(Looper.getMainLooper())
    @Volatile var trangThai = TrangThai("tat", false, null); private set
    private var nguon = "tat"
    private var radar: RadarUsb? = null
    private var camera: CameraChuyenDong? = null
    private var chuSoHuu: LifecycleOwner? = null
    private var khoangCachCuoi: Double? = null
    var baoThayDoi: ((coNguoi: Boolean, khoangCachM: Double?) -> Unit)? = null

    private val loc = BoLocCoNguoi { co -> chinh.post { baoThayDoi?.invoke(co, khoangCachCuoi) } }

    private val nhip = object : Runnable {
        override fun run() { loc.kiemHet(SystemClock.elapsedRealtime()); chinh.postDelayed(this, 1000) }
    }

    /** Gọi khi màn hình chính sẵn sàng (camera cần vòng đời của Activity). */
    fun ganVao(owner: LifecycleOwner) {
        chuSoHuu = owner
        chinh.removeCallbacks(nhip); chinh.post(nhip)
        (ctx.applicationContext as UngDung).caiDat.cauHinhCamBien?.let { apDung(it) } ?: batNguon("radar")
    }

    fun thao() { chinh.removeCallbacks(nhip); dungTatCa(); chuSoHuu = null }

    /** Cấu hình JSON từ web: {nguon:'radar'|'camera'|'tat', khoang_cach_m, giu_giay, do_nhay}. */
    fun apDung(cauHinhJson: String) {
        val j = runCatching { JSONObject(cauHinhJson) }.getOrNull() ?: return
        (ctx.applicationContext as UngDung).caiDat.cauHinhCamBien = cauHinhJson
        loc.khoangCachM = j.optDouble("khoang_cach_m", 1.5).coerceIn(0.3, 6.0)
        loc.giuGiay = j.optInt("giu_giay", 45).coerceIn(5, 600)
        loc.doNhay = j.optInt("do_nhay", 5).coerceIn(1, 9)
        camera?.doNhay = loc.doNhay
        val n = j.optString("nguon", "radar")
        if (n != nguon || (n == "radar" && radar == null) || (n == "camera" && camera == null)) batNguon(n)
    }

    private fun batNguon(n: String) {
        dungTatCa()
        nguon = n
        when (n) {
            "radar" -> radar = RadarUsb(ctx, ::nhan, ::capNhatTrangThai).also { it.batDau() }
            "camera" -> {
                val o = chuSoHuu
                if (o == null) capNhatTrangThai(false, "chua_san_sang")
                else camera = CameraChuyenDong(ctx, o, loc.doNhay, ::nhan, ::capNhatTrangThai).also { it.batDau() }
            }
            else -> trangThai = TrangThai("tat", false, null)
        }
    }

    private fun dungTatCa() {
        radar?.dung(); radar = null
        camera?.dung(); camera = null
    }

    private fun nhan(kq: KetQuaRadar) {
        if (kq.coNguoi && kq.khoangCachM != null) khoangCachCuoi = kq.khoangCachM
        chinh.post { loc.nhan(kq, SystemClock.elapsedRealtime()) }
    }

    private fun capNhatTrangThai(ketNoi: Boolean, loi: String?) { trangThai = TrangThai(nguon, ketNoi, loi) }

    fun trangThaiJson(): String = JSONObject().apply {
        put("nguon", trangThai.nguon); put("ket_noi", trangThai.ketNoi)
        trangThai.loi?.let { put("loi", it) }
    }.toString()

    /** Thử lại khi vừa cắm bộ chuyển USB. */
    fun khiCamUsb() { if (nguon == "radar") batNguon("radar") }
}
