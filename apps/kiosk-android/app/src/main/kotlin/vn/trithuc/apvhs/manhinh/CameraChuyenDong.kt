package vn.trithuc.apvhs.manhinh

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.util.Size
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import vn.trithuc.apvhs.radar.KetQuaRadar
import java.util.concurrent.Executors
import kotlin.math.abs

/**
 * Nhận biết chuyển động trước màn hình bằng camera, xử lý hoàn toàn trên máy:
 * mỗi khung hình chỉ lấy độ sáng trung bình của lưới 32×24 ô rồi so với khung trước; không lưu, không gửi hình,
 * không nhận dạng khuôn mặt. Có thay đổi đủ nhiều ô ⇒ có người.
 */
class CameraChuyenDong(
    private val ctx: Context,
    private val owner: LifecycleOwner,
    @Volatile var doNhay: Int,
    private val nhan: (KetQuaRadar) -> Unit,
    private val trangThai: (ketNoi: Boolean, loi: String?) -> Unit,
) {
    private val luong = Executors.newSingleThreadExecutor()
    private var nhaCungCap: ProcessCameraProvider? = null
    private var truoc: IntArray? = null
    private var lanCuoi = 0L

    fun batDau() {
        if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            trangThai(false, "chua_cap_quyen_camera"); return
        }
        val tuongLai = ProcessCameraProvider.getInstance(ctx)
        tuongLai.addListener({
            try {
                val p = tuongLai.get(); nhaCungCap = p
                val phanTich = ImageAnalysis.Builder()
                    .setResolutionSelector(
                        ResolutionSelector.Builder().setResolutionStrategy(
                            ResolutionStrategy(Size(320, 240), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER)
                        ).build()
                    )
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                    .build()
                phanTich.setAnalyzer(luong) { anh ->
                    anh.use {
                        val bayGio = System.currentTimeMillis()
                        if (bayGio - lanCuoi < 300) return@use
                        lanCuoi = bayGio
                        val mp = it.planes[0]
                        nhan(soSanh(luoiSang(mp.buffer, mp.rowStride, it.width, it.height)))
                    }
                }
                val chon = if (p.hasCamera(CameraSelector.DEFAULT_FRONT_CAMERA)) CameraSelector.DEFAULT_FRONT_CAMERA
                else CameraSelector.DEFAULT_BACK_CAMERA
                p.unbindAll()
                p.bindToLifecycle(owner, chon, phanTich)
                trangThai(true, null)
            } catch (e: Exception) {
                trangThai(false, "loi_camera: ${e.javaClass.simpleName}")
            }
        }, ContextCompat.getMainExecutor(ctx))
    }

    fun dung() {
        runCatching { nhaCungCap?.unbindAll() }
        luong.shutdown()
    }

    private fun luoiSang(buf: java.nio.ByteBuffer, buoc: Int, r: Int, c: Int): IntArray {
        val o = IntArray(COT * HANG)
        val wO = r / COT; val hO = c / HANG
        for (gy in 0 until HANG) for (gx in 0 until COT) {
            var tong = 0; var n = 0
            var y = gy * hO
            while (y < (gy + 1) * hO) {
                var x = gx * wO
                while (x < (gx + 1) * wO) { tong += buf.get(y * buoc + x).toInt() and 0xFF; n++; x += 4 }
                y += 4
            }
            o[gy * COT + gx] = if (n > 0) tong / n else 0
        }
        return o
    }

    private fun soSanh(hienTai: IntArray): KetQuaRadar {
        val cu = truoc; truoc = hienTai
        if (cu == null) return KetQuaRadar(false)
        val nguong = 26 - doNhay * 2               // độ nhạy 9 ⇒ chênh 8 mức sáng đã tính là đổi
        val doi = hienTai.indices.count { abs(hienTai[it] - cu[it]) > nguong }
        val tiLe = doi.toDouble() / hienTai.size
        return KetQuaRadar(tiLe > 0.03 && tiLe < 0.9) // >90%: đèn bật/tắt, không phải người
    }

    companion object { private const val COT = 32; private const val HANG = 24 }
}
