package vn.trithuc.apvhs.manhinh

import android.content.Context
import android.content.RestrictionsManager
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec

/**
 * Cài đặt của màn hình. Tên miền và mã PIN có thể đặt tại chỗ (màn hình Cài đặt) hoặc đẩy từ xa bằng
 * cấu hình quản lý thiết bị (managed configuration); giá trị đẩy từ xa được ưu tiên.
 * Khóa thiết bị do máy chủ cấp khi kích hoạt được mã hóa bằng khóa AES trong Android Keystore.
 */
class CaiDat(private val ctx: Context) {
    private val sp = ctx.getSharedPreferences("cai_dat", Context.MODE_PRIVATE)

    private fun tuXa(khoa: String): String? = runCatching {
        val rm = ctx.getSystemService(Context.RESTRICTIONS_SERVICE) as RestrictionsManager
        rm.applicationRestrictions.getString(khoa)?.trim()?.takeIf { it.isNotEmpty() }
    }.getOrNull()

    /** Tên miền xã/phường, ví dụ chau-thanh.apvanhoaso.trithucsoft.vn (không có https://). */
    var tenMien: String?
        get() = tuXa("ten_mien")?.let { chuanHoaTenMien(it) } ?: sp.getString("ten_mien", null)
        set(v) { sp.edit().putString("ten_mien", v).apply() }

    val diaChiManHinh: String? get() = tenMien?.let { "https://$it/man-hinh" }

    /**
     * Ứng dụng hỗ trợ từ xa được phép chạy song song với chế độ một ứng dụng (mặc định AnyDesk).
     * Đổi từ xa qua cấu hình được quản lý `goi_ho_tro` (tên gói Android, cách nhau dấu phẩy).
     */
    val goiHoTro: List<String> get() = (tuXa("goi_ho_tro") ?: GOI_HO_TRO_MAC_DINH)
        .split(',').map { it.trim() }.filter { MAU_TEN_GOI.matches(it) }.ifEmpty { listOf(GOI_HO_TRO_MAC_DINH) }

    /** Bộ đếm sai PIN và mốc khóa lưu bền, để khởi động lại ứng dụng không xóa được lượt khóa. */
    var soLanSaiPin: Int
        get() = sp.getInt("pin_sai", 0)
        set(v) { sp.edit().putInt("pin_sai", v).apply() }
    /** Số lượt đã bị khóa vì sai PIN liên tiếp (tăng thời gian khóa); về 0 khi nhập đúng. */
    var soLanKhoaPin: Int
        get() = sp.getInt("pin_so_lan_khoa", 0)
        set(v) { sp.edit().putInt("pin_so_lan_khoa", v).apply() }
    var khoaPinDen: Long
        get() = sp.getLong("pin_khoa_den", 0L)
        set(v) { sp.edit().putLong("pin_khoa_den", v).apply() }

    val coPin: Boolean get() = tuXa("ma_pin") != null || sp.contains("pin_bam")

    fun datPin(pin: String) {
        val muoi = ByteArray(16).also { SecureRandom().nextBytes(it) }
        sp.edit().putString("pin_muoi", b64(muoi)).putString("pin_bam", b64(bamPin(pin, muoi))).apply()
    }

    fun dungPin(pin: String): Boolean {
        tuXa("ma_pin")?.let { return MessageDigest.isEqual(it.toByteArray(), pin.toByteArray()) }
        val muoi = sp.getString("pin_muoi", null)?.let(::tuB64) ?: return false
        val bam = sp.getString("pin_bam", null)?.let(::tuB64) ?: return false
        return MessageDigest.isEqual(bam, bamPin(pin, muoi))
    }

    /** Tạm dừng chế độ khóa (kỹ thuật viên) đến thời điểm này. */
    var tamMoKhoaDen: Long
        get() = sp.getLong("tam_mo_khoa_den", 0)
        set(v) { sp.edit().putLong("tam_mo_khoa_den", v).apply() }

    var cauHinhCamBien: String?
        get() = sp.getString("cau_hinh_cam_bien", null)
        set(v) { sp.edit().putString("cau_hinh_cam_bien", v).apply() }

    /** Cấu hình cổng radar kỹ thuật viên lưu tại máy (JSON của [CauHinhCong]); khóa nào quản trị đặt thì quản trị thắng. */
    var cauHinhCongTaiMay: String?
        get() = sp.getString("cau_hinh_cong_tai_may", null)
        set(v) { sp.edit().putString("cau_hinh_cong_tai_may", v).apply() }

    // ---- Khóa thiết bị (mã hóa) ----
    fun luuKhoa(khoa: String) {
        if (khoa.isEmpty()) { sp.edit().remove("khoa_mh").remove("khoa_iv").apply(); return }
        val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, khoaAes()) }
        val mh = c.doFinal(khoa.toByteArray())
        sp.edit().putString("khoa_mh", b64(mh)).putString("khoa_iv", b64(c.iv)).apply()
    }

    fun docKhoa(): String = runCatching {
        val mh = tuB64(sp.getString("khoa_mh", null) ?: return "")
        val iv = tuB64(sp.getString("khoa_iv", null) ?: return "")
        val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, khoaAes(), GCMParameterSpec(128, iv)) }
        String(c.doFinal(mh))
    }.getOrDefault("")

    private fun khoaAes(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(BI_DANH, null) as? SecretKey)?.let { return it }
        val kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        kg.init(
            KeyGenParameterSpec.Builder(BI_DANH, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        )
        return kg.generateKey()
    }

    companion object {
        private const val BI_DANH = "apvhs_khoa_thiet_bi"
        const val GOI_HO_TRO_MAC_DINH = "com.anydesk.anydeskandroid"
        private val MAU_TEN_GOI = Regex("^[a-zA-Z][a-zA-Z0-9_]*(\\.[a-zA-Z][a-zA-Z0-9_]*)+$")
        private val MAU_TEN_MIEN = Regex("^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,63}$")

        /** Bỏ https://, dấu / cuối, chữ hoa; trả null nếu không phải tên miền hợp lệ. */
        fun chuanHoaTenMien(s: String): String? {
            val t = s.trim().lowercase().removePrefix("https://").removePrefix("http://").substringBefore('/')
            return t.takeIf { MAU_TEN_MIEN.matches(it) }
        }

        private fun bamPin(pin: String, muoi: ByteArray): ByteArray =
            SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
                .generateSecret(PBEKeySpec(pin.toCharArray(), muoi, 120_000, 256)).encoded

        private fun b64(b: ByteArray) = Base64.encodeToString(b, Base64.NO_WRAP)
        private fun tuB64(s: String) = Base64.decode(s, Base64.NO_WRAP)
    }
}
