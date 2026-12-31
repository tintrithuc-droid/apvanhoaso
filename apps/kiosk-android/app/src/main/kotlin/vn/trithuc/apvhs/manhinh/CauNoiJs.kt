package vn.trithuc.apvhs.manhinh

import android.content.Context
import android.media.AudioManager
import android.os.Build
import android.os.StatFs
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject

/**
 * Đối tượng window.ApvhsAndroid cho giao diện web màn hình (apps/web/src/man-hinh/cau-noi.ts).
 * Các hàm chạy trên luồng nền của WebView; thao tác giao diện chuyển sang luồng chính qua [mh].
 * WebView chỉ điều hướng trong tên miền của xã (ManHinhActivity.shouldOverrideUrlLoading); trang /man-hinh có CSP
 * default-src 'self' nên không nạp được khung (iframe) của nguồn khác, nhờ đó chỉ mã của xã gọi được cầu nối này.
 * Các thao tác nhạy cảm (khóa thiết bị, khởi động lại, cập nhật) chỉ phục vụ khi trang chính đang là /man-hinh:
 * trang khác cùng tên miền (ví dụ /thu-radar nhúng màn hình giả lập) không đọc được khóa.
 */
class CauNoiJs(private val mh: ManHinhActivity) {
    private val ud = mh.application as UngDung

    @JavascriptInterface fun thongTinMay(): String = JSONObject().apply {
        put("model", "${Build.MANUFACTURER} ${Build.MODEL}".take(100))
        put("android", Build.VERSION.RELEASE)
        put("phien_ban_ung_dung", "android-${BuildConfig.VERSION_NAME}")
        put("ma_may", Settings.Secure.getString(mh.contentResolver, Settings.Secure.ANDROID_ID) ?: "")
        put("chu_thiet_bi", QuanTriThietBi.laChuThietBi(mh))
        put("webview", phienBanWebView())
        // Từ 1.3.0: báo khoảng cách liên tục khi có người (thang tương tác 5 tầng) và giảm sáng theo tầng.
        put("luong_khoang_cach", true)
        // Từ 1.4.0: đọc thành tiếng bằng giọng tiếng Việt của Android (docTo, dungDoc, trangThaiDoc).
        put("doc_thanh_tieng", true)
        QuanTriThietBi.loiChinhSach.takeIf { it.isNotEmpty() }?.let { put("loi_chinh_sach", it.joinToString("; ").take(300)) }
    }.toString()

    private fun laManHinh() = mh.duongDanChinh.let { it == "/man-hinh" || it.startsWith("/man-hinh/") }

    @JavascriptInterface fun datManHinh(bat: Boolean) = mh.runOnUiThread { mh.datManHinh(bat) }

    @JavascriptInterface fun datDoSang(phanTram: Int) = mh.runOnUiThread { mh.datDoSang(phanTram) }

    @JavascriptInterface fun khoiDongLai() { if (laManHinh()) mh.runOnUiThread { mh.khoiDongLaiUngDung() } }

    @JavascriptInterface fun capNhatUngDung(): String {
        if (!laManHinh()) return "loi: khong_phai_man_hinh"
        val tm = ud.caiDat.tenMien ?: return "loi: chua_cai_ten_mien"
        return CapNhat.batDau(mh, tm)
    }

    @JavascriptInterface fun datCamBien(cauHinhJson: String) = mh.runOnUiThread { ud.camBien.apDung(cauHinhJson) }

    @JavascriptInterface fun trangThaiCamBien(): String = ud.camBien.trangThaiJson()

    @JavascriptInterface fun dungLuongTrongMb(): Double = StatFs(mh.filesDir.path).availableBytes / 1_048_576.0

    @JavascriptInterface fun datAmLuong(phanTram: Int) {
        val am = mh.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        am.setStreamVolume(AudioManager.STREAM_MUSIC, (max * phanTram.coerceIn(0, 100) + 50) / 100, 0)
    }

    /** Đọc thành tiếng: [luot] là mã lượt do trang đặt, báo lại qua sự kiện apvhs:doc-xong khi đọc hết. */
    @JavascriptInterface fun docTo(vanBan: String, luot: String, amLuong: Int): Boolean =
        mh.docTieng?.doc(vanBan, luot.take(40), amLuong) ?: false

    @JavascriptInterface fun dungDoc() { mh.docTieng?.dung() }

    /** JSON {trang_thai: dang_khoi_dong | san_sang | khong_co_giong_viet | khong_co_bo_doc, bo_may} */
    @JavascriptInterface fun trangThaiDoc(): String = mh.docTieng?.trangThaiJson() ?: "{\"trang_thai\":\"khong_co_bo_doc\"}"

    @JavascriptInterface fun luuKhoa(khoa: String) { if (laManHinh()) ud.caiDat.luuKhoa(khoa.take(200)) }

    @JavascriptInterface fun docKhoa(): String = if (laManHinh()) ud.caiDat.docKhoa() else ""
}

/** Phiên bản WebView hệ thống (máy không có cửa hàng ứng dụng thường giữ bản cũ, cần theo dõi để cập nhật). */
fun phienBanWebView(): String =
    runCatching { WebView.getCurrentWebViewPackage()?.let { "${it.packageName} ${it.versionName}" } }.getOrNull() ?: "không rõ"
