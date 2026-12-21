package vn.trithuc.apvhs.manhinh

import android.app.Activity
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.text.InputType
import android.view.View
import android.view.ViewGroup
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import vn.trithuc.apvhs.radar.BoDocTuDo
import vn.trithuc.apvhs.radar.Hex
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.concurrent.thread

/**
 * Thử cổng radar dành cho kỹ thuật viên (giống công cụ gỡ lỗi cổng serial của hãng màn hình):
 * chọn cổng (/dev/ttyS*… hoặc USB), tốc độ baud, gửi lệnh dạng hex (ví dụ "F0"), xem byte nhận về,
 * tự dò giao thức và lưu làm cấu hình radar của màn hình này. Radar tạm dừng trong lúc thử để không tranh cổng.
 */
class ThuCongActivity : Activity() {
    private val ud get() = application as UngDung
    private lateinit var chonCong: Spinner
    private lateinit var chonBaud: Spinner
    private lateinit var oLenh: EditText
    private lateinit var oChuKy: EditText
    private lateinit var oMauCo: EditText
    private lateinit var oMauKhong: EditText
    private lateinit var nhatKy: TextView
    private lateinit var cuon: ScrollView
    private lateinit var nutMo: Button
    private lateinit var nutLap: Button
    private lateinit var hoiDinhKy: CheckBox
    private var dsCong: List<String> = emptyList()
    @Volatile private var cong: CongNoiTiep? = null
    @Volatile private var lapLai = false
    @Volatile private var dangMo = false
    @Volatile private var chuKyMs = 1000L
    @Volatile private var boDoc = BoDocTuDo()
    @Volatile private var luongDoc: Thread? = null
    private val dong = ArrayDeque<String>()
    private val gio = SimpleDateFormat("HH:mm:ss.SSS", Locale.ROOT)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        ud.camBien.tamDungRadar()
        val dp = resources.displayMetrics.density
        val pad = (24 * dp).toInt()
        val cot = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(pad, pad, pad, pad) }
        fun nhan(s: String, co: Float = 18f, dam: Boolean = false) = TextView(this).apply {
            text = s; textSize = co; setTextColor(Color.parseColor("#13343B")); if (dam) setTypeface(typeface, Typeface.BOLD)
            setPadding(0, (10 * dp).toInt(), 0, (4 * dp).toInt())
        }.also { cot.addView(it) }
        fun nut(s: String, cha: ViewGroup = cot, f: () -> Unit) = Button(this).apply { text = s; textSize = 18f; isAllCaps = false; setOnClickListener { f() } }.also { cha.addView(it) }
        fun hang() = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }.also { cot.addView(it) }
        fun o(goiY: String, giaTri: String) = EditText(this).apply {
            hint = goiY; setText(giaTri); textSize = 18f; inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
            typeface = Typeface.MONOSPACE
        }.also { cot.addView(it) }

        val ch = ud.camBien.cauHinhCongHienTai
        nhan("Thử cổng radar", 26f, true)
        nhan("Radar tạm dừng trong lúc thử. Chọn cổng theo vị trí cáp cắm trên bo mạch (COMA–COMD tương ứng ttyS…), tốc độ theo tài liệu module.", 15f)

        nhan("Cổng")
        dsCong = CongBoMach.danhSach().filter { !it.contains("ttyFIQ") } + "usb"
        chonCong = Spinner(this).also { cot.addView(it) }
        chonCong.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, dsCong.map { if (it == "usb") "Bộ chuyển USB–UART" else it })
        dsCong.indexOf(ch.cong).takeIf { it >= 0 }?.let { chonCong.setSelection(it) }

        nhan("Tốc độ (baud)")
        chonBaud = Spinner(this).also { cot.addView(it) }
        chonBaud.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, CauHinhCong.BAUD_CHON.map { it.toString() })
        chonBaud.setSelection(CauHinhCong.BAUD_CHON.indexOf(if (ch.baud > 0) ch.baud else 9600).coerceAtLeast(0))
        val doiCong = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(p: AdapterView<*>?, v: View?, i: Int, id: Long) { if (dangMo) dongCong() }
            override fun onNothingSelected(p: AdapterView<*>?) {}
        }
        chonCong.onItemSelectedListener = doiCong; chonBaud.onItemSelectedListener = doiCong

        val h1 = hang()
        nutMo = nut("Mở cổng", h1) { if (dangMo) dongCong() else moCong() }
        nut("Xóa nhật ký", h1) { synchronized(dong) { dong.clear() }; nhatKy.text = "" }

        nhan("Lệnh gửi (hex), ví dụ F0")
        oLenh = o("F0", ch.lenhHoiHex.ifEmpty { "F0" })
        val h2 = hang()
        nut("Gửi", h2) { gui() }
        nutLap = nut("Gửi lặp lại", h2) {
            lapLai = !lapLai; nutLap.text = if (lapLai) "Dừng gửi lặp" else "Gửi lặp lại"
            if (lapLai) hoiDinhKy.isChecked = true
        }
        hoiDinhKy = CheckBox(this).apply {
            text = "Khi chạy, hỏi module định kỳ bằng lệnh này (bỏ chọn nếu module tự gửi dữ liệu)"; textSize = 16f
            isChecked = ch.lenhHoiHex.isNotEmpty()
        }.also { cot.addView(it) }
        nhan("Chu kỳ gửi lặp / hỏi định kỳ (ms)", 15f)
        oChuKy = o("1000", ch.chuKyHoiMs.toString()).apply { inputType = InputType.TYPE_CLASS_NUMBER }

        nhan("Mẫu trả lời khi CÓ người (hex, nhiều mẫu cách nhau |), để trống nếu module dùng LD2410 hoặc dòng chữ", 15f)
        oMauCo = o("ví dụ: F0 01", ch.mauCoHex)
        nhan("Mẫu trả lời khi KHÔNG có người", 15f)
        oMauKhong = o("ví dụ: F0 00", ch.mauKhongHex)
        nut("Áp dụng mẫu để dò lại") { boDoc = boDocMoi(); ghiDong("· Dò lại giao thức với mẫu mới") }

        nhan("Dữ liệu (→ gửi, ← nhận)", 18f, true)
        nhatKy = TextView(this).apply { textSize = 14f; typeface = Typeface.MONOSPACE; setTextColor(Color.parseColor("#0B3F48")); setBackgroundColor(Color.WHITE); setPadding(pad / 2, pad / 2, pad / 2, pad / 2); minLines = 12 }
        cot.addView(nhatKy)

        val h3 = hang()
        nut("Lưu làm cấu hình radar của màn hình này", h3) { luu() }
        nut("Quay lại", h3) { finish() }

        cuon = ScrollView(this).apply { setBackgroundColor(Color.parseColor("#EAF7F7")); addView(cot) }
        setContentView(cuon)

        thread(name = "thu-cong-lap", isDaemon = true) {
            while (!isFinishing && !isDestroyed) {
                if (lapLai && dangMo) runOnUiThread { gui() }
                Thread.sleep(chuKyMs)
            }
        }
    }

    private fun congChon(): String = dsCong.getOrElse(chonCong.selectedItemPosition) { "usb" }
    /** Đọc ô mẫu trên luồng giao diện rồi mới giao cho luồng đọc. */
    private fun boDocMoi() = BoDocTuDo("tu_dong", oMauCo.text.toString(), oMauKhong.text.toString())
    private fun baudChon(): Int = CauHinhCong.BAUD_CHON.getOrElse(chonBaud.selectedItemPosition) { 9600 }

    private fun moCong() {
        if (luongDoc?.isAlive == true) { ghiDong("· Đang đóng cổng trước, bấm lại sau giây lát"); return }
        val ten = congChon(); val baud = baudChon()
        boDoc = boDocMoi()
        dangMo = true
        runOnUiThread { nutMo.text = "Đóng cổng" }
        ghiDong("· Mở $ten ở $baud baud…")
        luongDoc = thread(name = "thu-cong-doc", isDaemon = true) {
            val c: CongNoiTiep = try {
                if (ten == "usb") when (val kq = CongUsb.mo(this, baud)) {
                    is CongUsb.Companion.KetQua.Mo -> kq.cong
                    is CongUsb.Companion.KetQua.Loi -> { thatBai("✗ ${kq.ma}"); return@thread }
                } else CongBoMach(ten, baud)
            } catch (e: Exception) { thatBai("✗ Không mở được: ${e.message ?: e.javaClass.simpleName}"); return@thread }
            if (!dangMo) { c.dong(); return@thread }
            cong = c
            ghiDong("✓ Đã mở ${c.moTa}. Bấm Gửi để thử, hoặc chờ module tự gửi.")
            val dem = ByteArray(512)
            while (dangMo && cong === c) {
                val n = try { c.doc(dem, 200) } catch (e: Exception) { ghiDong("✗ Lỗi đọc: ${e.javaClass.simpleName}"); break }
                if (n > 0) {
                    ghiDong("← ${Hex.viet(dem, n)}${chuDocDuoc(dem, n)}")
                    val kq = boDoc.nap(dem, n)
                    kq.lastOrNull()?.let { ghiDong("  ⇒ ${boDoc.daChot}: ${if (it.coNguoi) "CÓ người" else "không có người"}${it.khoangCachM?.let { m -> " · %.2f m".format(m) } ?: ""}") }
                }
            }
            // Chỉ luồng đọc đóng cổng, tránh đóng hai lần hoặc đóng khi đang đọc.
            cong = null
            c.dong()
            ghiDong("· Đã đóng cổng")
            if (dangMo) thatBai("· Cổng đóng do lỗi đọc, bấm Mở cổng để thử lại")
        }
    }

    private fun thatBai(s: String) {
        ghiDong(s); dangMo = false
        runOnUiThread { nutMo.text = "Mở cổng" }
    }

    /** Nếu dữ liệu là chữ in được thì hiện kèm để dễ đọc ("ON", "OFF"…). */
    private fun chuDocDuoc(b: ByteArray, n: Int): String {
        val s = String(b, 0, n, Charsets.US_ASCII).trim()
        return if (s.isNotEmpty() && s.all { it in ' '..'~' }) "   \"$s\"" else ""
    }

    private fun dongCong() {
        dangMo = false; lapLai = false
        nutMo.text = "Mở cổng"; nutLap.text = "Gửi lặp lại"
    }

    private fun gui() {
        chuKyMs = (oChuKy.text.toString().toIntOrNull() ?: 1000).coerceIn(200, 10_000).toLong()
        val c = cong ?: run { ghiDong("✗ Chưa mở cổng"); return }
        val b = Hex.doc(oLenh.text.toString()) ?: run { ghiDong("✗ Lệnh không phải hex hợp lệ"); return }
        if (b.isEmpty()) return
        thread(isDaemon = true) {
            try { c.ghi(b); ghiDong("→ ${Hex.viet(b)}") } catch (e: Exception) { ghiDong("✗ Lỗi gửi: ${e.javaClass.simpleName}") }
        }
    }

    private fun luu() {
        val lenh = oLenh.text.toString().trim()
        if (hoiDinhKy.isChecked && Hex.doc(lenh).let { it == null || it.isEmpty() }) { ghiDong("✗ Lệnh hỏi không phải hex hợp lệ"); return }
        val ch = CauHinhCong(
            cong = congChon(), baud = baudChon(),
            giaoThuc = boDoc.daChot ?: "tu_dong",
            lenhHoiHex = if (hoiDinhKy.isChecked) lenh else "",
            chuKyHoiMs = (oChuKy.text.toString().toIntOrNull() ?: 1000).coerceIn(200, 10_000),
            mauCoHex = oMauCo.text.toString().trim(), mauKhongHex = oMauKhong.text.toString().trim(),
        )
        ud.caiDat.cauHinhCongTaiMay = ch.json().toString()
        ghiDong("✓ Đã lưu: ${ch.json()}. Ô nào đã đặt trên trang quản trị thì ô đó được ưu tiên.")
    }

    private fun ghiDong(s: String) {
        val text = synchronized(dong) {
            dong.addLast("${gio.format(Date())} $s")
            while (dong.size > 300) dong.removeFirst()
            dong.joinToString("\n")
        }
        runOnUiThread { nhatKy.text = text }
    }

    override fun onDestroy() {
        dangMo = false; lapLai = false
        // Chờ luồng đọc đóng cổng (tối đa 1 giây) rồi mới trả cổng cho radar.
        try { luongDoc?.join(1000) } catch (_: InterruptedException) {}
        ud.camBien.tiepTucRadar()
        super.onDestroy()
    }
}
