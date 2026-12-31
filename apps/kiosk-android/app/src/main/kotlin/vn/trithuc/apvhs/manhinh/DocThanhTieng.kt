package vn.trithuc.apvhs.manhinh

import android.content.Context
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import org.json.JSONObject
import java.util.Locale

/**
 * Đọc thành tiếng bằng bộ chuyển văn bản thành giọng nói của Android (từ 1.4.0).
 * WebView của Android KHÔNG có window.speechSynthesis, nên nút "Nghe đọc" trên màn hình ấp cần cầu nối này.
 * Chọn bộ máy (engine) có giọng tiếng Việt: thử bộ mặc định trước, không có thì lần lượt thử các bộ khác đã cài
 * (thường là "Dịch vụ lời nói của Google"). Máy không có giọng tiếng Việt thì báo trạng thái để kỹ thuật viên cài thêm.
 *
 * [xong] được gọi (trên luồng nền của bộ đọc) khi đọc hết một lượt hoặc gặp lỗi, kèm mã lượt do trang web đặt.
 */
class DocThanhTieng(private val ctx: Context, private val xong: (luot: String, loi: Boolean) -> Unit) {
    private val VI = Locale("vi", "VN")
    private var tts: TextToSpeech? = null
    private var conThu: MutableList<String>? = null   // các bộ máy còn lại chưa thử
    @Volatile private var trangThai = "dang_khoi_dong"   // dang_khoi_dong | san_sang | khong_co_giong_viet | khong_co_bo_doc
    @Volatile private var boMay = ""

    init { thu(null) }

    private fun thu(engine: String?) {
        tts?.shutdown()
        var t: TextToSpeech? = null
        val nghe = TextToSpeech.OnInitListener { kq ->
            // Không có bộ máy nào: Android báo lỗi ngay trong hàm tạo, lúc [t] chưa được gán.
            val may = t ?: run { if (kq != TextToSpeech.SUCCESS) trangThai = "khong_co_bo_doc"; return@OnInitListener }
            if (conThu == null) conThu = may.engines.map { it.name }.toMutableList()
            val dung = kq == TextToSpeech.SUCCESS && may.setLanguage(VI).let { it != TextToSpeech.LANG_MISSING_DATA && it != TextToSpeech.LANG_NOT_SUPPORTED }
            if (dung) {
                boMay = engine ?: may.defaultEngine.orEmpty()
                may.setSpeechRate(0.95f)
                may.setOnUtteranceProgressListener(theoDoi)
                trangThai = "san_sang"
                return@OnInitListener
            }
            conThu!!.remove(engine ?: may.defaultEngine)
            val tiep = conThu!!.removeFirstOrNull()
            if (tiep != null) thu(tiep)
            else { trangThai = if (may.engines.isEmpty()) "khong_co_bo_doc" else "khong_co_giong_viet"; may.shutdown(); tts = null }
        }
        t = if (engine == null) TextToSpeech(ctx, nghe) else TextToSpeech(ctx, nghe, engine)
        tts = t
    }

    private val theoDoi = object : UtteranceProgressListener() {
        override fun onStart(id: String) {}
        override fun onDone(id: String) { cuoi(id)?.let { xong(it, false) } }
        @Deprecated("Deprecated in Java") override fun onError(id: String) { cuoi(id)?.let { xong(it, true) } }
        override fun onError(id: String, errorCode: Int) { cuoi(id)?.let { xong(it, true) } }
        override fun onStop(id: String, interrupted: Boolean) {}   // dừng chủ động: trang web tự biết
    }
    /** Mã câu cuối của lượt có dạng "<lượt>#cuoi"; các câu giữa là "<lượt>#<số>". */
    private fun cuoi(id: String) = id.takeIf { it.endsWith("#cuoi") }?.removeSuffix("#cuoi")

    fun trangThaiJson(): String = JSONObject().apply { put("trang_thai", trangThai); put("bo_may", boMay) }.toString()

    /** Đọc [vanBan] (thay lượt đang đọc). Trả false nếu chưa sẵn sàng hoặc không có giọng tiếng Việt. */
    fun doc(vanBan: String, luot: String, amLuong: Int): Boolean {
        val t = tts ?: return false
        if (trangThai != "san_sang") return false
        val doan = chia(vanBan.take(20_000), TextToSpeech.getMaxSpeechInputLength().coerceAtMost(3000))
        if (doan.isEmpty()) return false
        val ts = Bundle().apply { putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, amLuong.coerceIn(0, 100) / 100f) }
        t.stop()
        doan.forEachIndexed { i, d ->
            val id = if (i == doan.lastIndex) "$luot#cuoi" else "$luot#$i"
            if (t.speak(d, if (i == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD, ts, id) != TextToSpeech.SUCCESS) return false
        }
        return true
    }

    fun dung() { tts?.stop() }

    fun dong() { tts?.shutdown(); tts = null }

    companion object {
        /** Chia văn bản theo câu, mỗi đoạn không quá [toiDa] ký tự (bộ đọc giới hạn độ dài một lần đọc). */
        fun chia(vanBan: String, toiDa: Int): List<String> {
            val kq = mutableListOf<String>()
            val sb = StringBuilder()
            Regex("[^.!?\\n]+[.!?]?").findAll(vanBan).map { it.value.trim() }.filter { it.isNotEmpty() }.forEach { cau ->
                cau.chunked(toiDa).forEach { c ->
                    if (sb.length + c.length + 1 > toiDa && sb.isNotEmpty()) { kq += sb.toString(); sb.clear() }
                    if (sb.isNotEmpty()) sb.append(' ')
                    sb.append(c)
                }
            }
            if (sb.isNotEmpty()) kq += sb.toString()
            return kq
        }
    }
}
