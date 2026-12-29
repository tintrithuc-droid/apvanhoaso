package vn.trithuc.apvhs.manhinh

import android.annotation.SuppressLint
import android.app.ActivityManager
import android.app.AlertDialog
import android.app.PendingIntent
import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.hardware.usb.UsbManager
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.InputType
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONObject
import java.util.Calendar
import kotlin.system.exitProcess

/**
 * Màn hình chính: WebView toàn màn hình mở https://<tên miền xã>/man-hinh (giao diện kiosk đã có chế độ chạy khi mất mạng).
 * - Chế độ một ứng dụng (lock task) khi máy là Device Owner; giữ màn hình luôn sáng; ẩn thanh hệ thống.
 * - Chỉ mở trang thuộc tên miền của xã; liên kết ngoài bị chặn.
 * - Kỹ thuật viên: chạm 7 lần liên tiếp vào góc trên bên trái (trong 4 giây) ⇒ nhập mã PIN ⇒ màn hình Cài đặt.
 */
class ManHinhActivity : ComponentActivity() {
    private lateinit var khung: FrameLayout
    private var web: WebView? = null
    private lateinit var lopToi: View
    private lateinit var thongBao: TextView
    private val chinh = Handler(Looper.getMainLooper())
    private val ud get() = application as UngDung
    private var ngayTaiLaiDem = -1
    private var demCham = 0
    /** Đường dẫn trang chính đang mở (cập nhật khi điều hướng), để cầu nối JS chỉ phục vụ trang /man-hinh. */
    @Volatile var duongDanChinh: String = ""
        private set
    private var dangHienThi = false
    private var lanChamDau = 0L
    /** Đọc thành tiếng cho nút "Nghe đọc" (WebView không có speechSynthesis). Tạo cùng WebView. */
    var docTieng: DocThanhTieng? = null
        private set

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Nút Quay lại: chỉ lùi trang trong WebView, không bao giờ thoát ứng dụng (kiosk).
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() { web?.takeIf { it.canGoBack() }?.goBack() }
        })
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        QuanTriThietBi.apDungChinhSach(this)

        khung = FrameLayout(this).apply { setBackgroundColor(Color.parseColor("#EAF7F7")) }
        thongBao = TextView(this).apply {
            textSize = 28f; setTextColor(Color.parseColor("#0B6E79")); gravity = Gravity.CENTER; visibility = View.GONE
        }
        lopToi = View(this).apply { setBackgroundColor(Color.BLACK); visibility = View.GONE; isClickable = false }
        khung.addView(thongBao, FrameLayout.LayoutParams(-1, -1))
        setContentView(khung)
        anThanhHeThong()

        // Chưa cấu hình: onResume mở màn hình Cài đặt (một lần, không mở chồng hai màn).
        if (ud.caiDat.diaChiManHinh == null || !ud.caiDat.coPin) return
        docTieng = DocThanhTieng(this) { luot, loi -> chinh.post { baoDocXong(luot, loi) } }
        taoWebView()
        khung.addView(lopToi, FrameLayout.LayoutParams(-1, -1))
        ud.camBien.baoThayDoi = { co, kc, luong -> guiCamBien(co, kc, luong) }
        ud.camBien.ganVao(this)
        chinh.post(nhipDem)
        TuCapNhat.batDau(this)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun taoWebView() {
        web?.let { khung.removeView(it); it.destroy() }
        val tenMien = ud.caiDat.tenMien ?: return
        val w = WebView(this)
        with(w.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
            setGeolocationEnabled(false)
            setSupportMultipleWindows(false)
            cacheMode = WebSettings.LOAD_DEFAULT
            userAgentString = "$userAgentString ApvhsManHinh/${BuildConfig.VERSION_NAME}"
        }
        w.isHapticFeedbackEnabled = false
        w.overScrollMode = View.OVER_SCROLL_NEVER
        w.setOnLongClickListener { true } // không hiện menu chọn chữ khi nhấn giữ
        w.addJavascriptInterface(CauNoiJs(this), "ApvhsAndroid")
        w.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                val u = r.url
                return !(u.scheme == "https" && u.host == tenMien) // chặn mọi trang ngoài tên miền của xã
            }
            override fun onPageStarted(v: WebView, url: String, favicon: android.graphics.Bitmap?) { duongDanChinh = Uri.parse(url).path ?: "" }
            override fun doUpdateVisitedHistory(v: WebView, url: String, isReload: Boolean) { duongDanChinh = Uri.parse(url).path ?: "" }
            override fun onPageFinished(v: WebView, url: String) { thongBao.visibility = View.GONE }
            override fun onReceivedError(v: WebView, r: WebResourceRequest, e: WebResourceError) {
                if (r.isForMainFrame) {
                    thongBao.text = "Đang chờ kết nối mạng…\nMàn hình sẽ tự mở lại."
                    thongBao.visibility = View.VISIBLE
                    chinh.postDelayed({ web?.reload() }, 30_000)
                }
            }
            override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean {
                // Trình hiển thị bị dừng (thiếu bộ nhớ…): tạo lại WebView thay vì để ứng dụng tắt.
                web = null; khung.removeView(v); v.destroy()
                chinh.postDelayed({ taoWebView(); lopToi.bringToFront() }, 1000)
                return true
            }
        }
        w.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(r: PermissionRequest) = r.deny()
        }
        khung.addView(w, 0, FrameLayout.LayoutParams(-1, -1))
        web = w
        w.loadUrl(ud.caiDat.diaChiManHinh!!)
    }

    private fun guiCamBien(co: Boolean, kc: Double?, luong: Boolean) {
        val d = JSONObject().apply { put("co_nguoi", co); kc?.let { put("khoang_cach_m", it) }; if (luong) put("luong", true) }
        web?.evaluateJavascript("window.dispatchEvent(new CustomEvent('apvhs:cam-bien',{detail:$d}))", null)
    }

    private fun baoDocXong(luot: String, loi: Boolean) {
        val d = JSONObject().apply { put("luot", luot); put("loi", loi) }
        web?.evaluateJavascript("window.dispatchEvent(new CustomEvent('apvhs:doc-xong',{detail:$d}))", null)
    }

    /** Tắt/bật màn hình: phủ nền đen và hạ độ sáng về 0 (ứng dụng vẫn chạy để tự bật lại theo lịch hoặc khi có người). */
    fun datManHinh(bat: Boolean) {
        manHinhBat = bat
        lopToi.visibility = if (bat) View.GONE else View.VISIBLE
        apDoSang()
    }

    /** Giảm sáng ở tầng Nghỉ (1–100 %), -1 = theo hệ thống. Không bật màn hình khi đang tắt. */
    fun datDoSang(phanTram: Int) {
        doSang = if (phanTram < 0) -1 else phanTram.coerceIn(1, 100)
        apDoSang()
    }

    private var manHinhBat = true
    private var doSang = -1
    private fun apDoSang() {
        window.attributes = window.attributes.apply {
            screenBrightness = when {
                !manHinhBat -> 0f
                doSang < 0 -> WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
                else -> doSang / 100f
            }
        }
    }

    fun khoiDongLaiUngDung() {
        val pi = PendingIntent.getActivity(
            this, 1, Intent(this, ManHinhActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_CANCEL_CURRENT,
        )
        (getSystemService(Context.ALARM_SERVICE) as AlarmManager).set(AlarmManager.ELAPSED_REALTIME, SystemClock.elapsedRealtime() + 1500, pi)
        finishAffinity(); exitProcess(0)
    }

    /** Mỗi phút: giữ chế độ khóa; 03:30 tải lại trang (giải phóng bộ nhớ khi chạy nhiều ngày) và kiểm tra bản cập nhật; định kỳ 6 giờ kiểm tra bản mới. */
    private val nhipDem = object : Runnable {
        override fun run() {
            val c = Calendar.getInstance()
            if (c.get(Calendar.HOUR_OF_DAY) == 3 && c.get(Calendar.MINUTE) >= 30 && ngayTaiLaiDem != c.get(Calendar.DAY_OF_YEAR)) {
                ngayTaiLaiDem = c.get(Calendar.DAY_OF_YEAR); web?.reload()
                TuCapNhat.thu(this@ManHinhActivity, "03:30", batBuoc = true)
            }
            TuCapNhat.nhip(this@ManHinhActivity)
            vaoCheDoKhoa()
            chinh.postDelayed(this, 60_000)
        }
    }

    private fun vaoCheDoKhoa() {
        val am = getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val dangKhoa = am.lockTaskModeState != ActivityManager.LOCK_TASK_MODE_NONE
        val tamMo = System.currentTimeMillis() < ud.caiDat.tamMoKhoaDen
        if (dangKhoa || tamMo || !QuanTriThietBi.laChuThietBi(this)) return
        // Hết thời gian tạm mở: khóa gỡ lỗi lại; nếu kỹ thuật viên bỏ dở ở Cài đặt Android thì đưa màn hình chính lên trước rồi khóa.
        if (ud.caiDat.tamMoKhoaDen != 0L) { ud.caiDat.tamMoKhoaDen = 0; QuanTriThietBi.apDungChinhSach(this) }
        if (dangHienThi) runCatching { startLockTask() } else moLai(this)
    }

    override fun onResume() {
        super.onResume()
        dangHienThi = true
        // Chưa cấu hình xong (kỹ thuật viên bấm Quay lại ở màn hình Cài đặt lần đầu): mở lại Cài đặt, không để màn hình trống bị khóa.
        if (ud.caiDat.diaChiManHinh == null || !ud.caiDat.coPin) { startActivity(Intent(this, CaiDatActivity::class.java)); return }
        anThanhHeThong()
        vaoCheDoKhoa()
        web?.onResume()
    }

    override fun onPause() { dangHienThi = false; web?.onPause(); super.onPause() }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (intent.action == UsbManager.ACTION_USB_DEVICE_ATTACHED) ud.camBien.khiCamUsb()
        if (web == null && ud.caiDat.diaChiManHinh != null && ud.caiDat.coPin) recreate()
    }

    override fun onDestroy() {
        chinh.removeCallbacksAndMessages(null)
        ud.camBien.thao(); ud.camBien.baoThayDoi = null
        docTieng?.dong(); docTieng = null
        TuCapNhat.dung(this)
        web?.destroy(); web = null
        super.onDestroy()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) { super.onWindowFocusChanged(hasFocus); if (hasFocus) anThanhHeThong() }

    private fun anThanhHeThong() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
    }

    /** Lối vào ẩn cho kỹ thuật viên: 7 chạm vào góc trên trái trong 4 giây. Không chặn thao tác của trang web. */
    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        if (ev.actionMasked == MotionEvent.ACTION_DOWN) {
            TuCapNhat.lanChamCuoi = SystemClock.elapsedRealtime()
            val goc = resources.displayMetrics.density * 80
            if (ev.x < goc && ev.y < goc) {
                val bayGio = SystemClock.elapsedRealtime()
                if (bayGio - lanChamDau > 4000) { lanChamDau = bayGio; demCham = 0 }
                if (++demCham >= 7) { demCham = 0; hoiPin() }
            }
        }
        return super.dispatchTouchEvent(ev)
    }

    private fun hoiPin() {
        val conKhoa = ud.caiDat.khoaPinDen - System.currentTimeMillis()
        if (conKhoa > 0) {
            val phut = (conKhoa + 59_999) / 60_000
            AlertDialog.Builder(this).setMessage("Nhập sai nhiều lần. Thử lại sau $phut phút.").setPositiveButton("Đóng", null).show(); return
        }
        val o = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD; hint = "Mã PIN kỹ thuật viên"
        }
        AlertDialog.Builder(this).setTitle("Cài đặt màn hình").setView(o)
            .setPositiveButton("Mở") { _, _ ->
                if (ud.caiDat.dungPin(o.text.toString())) {
                    ud.caiDat.soLanSaiPin = 0; ud.caiDat.soLanKhoaPin = 0; startActivity(Intent(this, CaiDatActivity::class.java))
                } else {
                    val sai = ud.caiDat.soLanSaiPin + 1
                    if (sai >= 5) {
                        // Thời gian khóa tăng dần: 5 phút, 30 phút, rồi 24 giờ cho mỗi lượt 5 lần sai tiếp theo.
                        val lan = ud.caiDat.soLanKhoaPin
                        val ms = when (lan) { 0 -> 5 * 60_000L; 1 -> 30 * 60_000L; else -> 24 * 60 * 60_000L }
                        ud.caiDat.soLanSaiPin = 0; ud.caiDat.soLanKhoaPin = lan + 1; ud.caiDat.khoaPinDen = System.currentTimeMillis() + ms
                    } else ud.caiDat.soLanSaiPin = sai
                    AlertDialog.Builder(this).setMessage("Mã PIN không đúng.").setPositiveButton("Đóng", null).show()
                }
            }
            .setNegativeButton("Hủy", null).show()
    }

    companion object { fun moLai(ctx: Context) = ctx.startActivity(Intent(ctx, ManHinhActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)) }
}
